/**
 * MCP server entry point.
 *
 * Mounts the MCP transport at POST /mcp using StreamableHTTPServerTransport
 * in stateless mode (a fresh McpServer per request). Auth is strictly
 * additive: without `AUTH_MODE=oauth` this file behaves exactly like it
 * did at checkpoint/05.
 *
 * In oauth mode we do two extra things:
 *   1. Serve `/.well-known/oauth-protected-resource` so ChatGPT can
 *      discover the identity provider.
 *   2. Peek at every POST /mcp body before it reaches the transport. If
 *      it's a `tools/call` for a gated tool (currently just `buy_ticket`),
 *      we verify the Bearer JWT and either stamp the subject into the
 *      request context or reject the request with 401 + WWW-Authenticate.
 */

import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { store } from "./store.ts";
import { registerListTalks } from "./tools/list.ts";
import { registerRenderSchedule } from "./tools/render.ts";
import { registerRenderTalk } from "./tools/render_talk.ts";
import { registerRenderBuy } from "./tools/render_buy.ts";
import { registerBuyTicket } from "./tools/buy.ts";
import { registerWidgets } from "./widget.ts";
import { json, notFound, readJsonBody, setCors } from "./http.ts";
import { ANON_SUBJECT, setCurrentSubject } from "./context.ts";
import {
  bearerChallenge,
  GATED_TOOLS,
  isOAuthMode,
  protectedResourceMetadata,
  resourceUrl,
  selectAdapter,
  UnauthorizedError,
  verifyBearer,
  type IdpAdapter,
} from "./auth/index.ts";

const PORT = Number(process.env.PORT ?? 8787);
const MCP_PATH = "/mcp";
const MCP_METHODS = new Set(["GET", "POST", "DELETE"]);

// If oauth is on, resolve the adapter at boot so bad config fails loudly
// on startup rather than on the first request.
let adapter: IdpAdapter | null = null;
if (isOAuthMode()) {
  adapter = selectAdapter();
  console.log(
    `[auth] oauth enabled · idp=${adapter.label} · issuer=${adapter.issuer} · scope=${adapter.requiredScope}`,
  );
} else {
  console.log("[auth] running in noauth mode (default). Set AUTH_MODE=oauth to enable OAuth.");
}

const WELL_KNOWN_NOAUTH = new Set([
  "/.well-known/oauth-protected-resource",
  "/.well-known/oauth-authorization-server",
  "/.well-known/openid-configuration",
]);

function createConferenceServer(): McpServer {
  const server = new McpServer(
    { name: "wsc-schedule", version: "0.1.0" },
    { capabilities: { tools: {}, resources: {} } },
  );
  registerWidgets(server);
  registerListTalks(server);
  registerRenderSchedule(server);
  registerRenderTalk(server);
  registerRenderBuy(server);
  registerBuyTicket(server);
  return server;
}

// A JSON-RPC body may be a single request or a batch. We only care about
// `tools/call` for gated tools; everything else passes through unchanged.
function isGatedCall(body: unknown): { name: string } | null {
  const requests = Array.isArray(body) ? body : [body];
  for (const req of requests) {
    if (
      req &&
      typeof req === "object" &&
      (req as any).method === "tools/call" &&
      typeof (req as any).params?.name === "string" &&
      GATED_TOOLS.has((req as any).params.name)
    ) {
      return { name: (req as any).params.name };
    }
  }
  return null;
}

function send401(res: ServerResponse, url: string, err: UnauthorizedError, scope?: string) {
  res.setHeader(
    "WWW-Authenticate",
    bearerChallenge({
      resourceUrl: url,
      scope,
      error:
        err.code === "missing_token"
          ? undefined
          : err.code === "expired_token"
            ? "expired_token"
            : err.code === "insufficient_scope"
              ? "insufficient_scope"
              : "invalid_token",
      errorDescription: err.description ?? err.message,
    }),
  );
  return json(res, 401, {
    error: err.code,
    error_description: err.description ?? err.message,
  });
}

async function handleMcp(req: IncomingMessage, res: ServerResponse) {
  // Read the body first so we can (a) auth-gate on the tool name and (b)
  // return a helpful 400 for malformed JSON.
  let body: unknown = undefined;
  if (req.method === "POST") {
    try {
      body = await readJsonBody(req);
    } catch {
      return json(res, 400, { error: "invalid_json" });
    }
  }

  // Default subject — the tool handler reads this. Reset per-request.
  setCurrentSubject(ANON_SUBJECT);

  // Auth: only enforced in oauth mode, only for gated tool calls.
  if (adapter && body !== undefined) {
    const gate = isGatedCall(body);
    if (gate) {
      try {
        const token = req.headers["authorization"];
        const verified = await verifyBearer(
          Array.isArray(token) ? token[0] : token,
          adapter,
        );
        setCurrentSubject(verified.subject);
      } catch (err) {
        if (err instanceof UnauthorizedError) {
          return send401(res, resourceUrl(), err, adapter.requiredScope);
        }
        return json(res, 500, { error: "auth_error", message: (err as Error).message });
      }
    }
  }

  const server = createConferenceServer();
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  res.on("close", () => {
    transport.close().catch(() => {});
    server.close().catch(() => {});
  });
  await server.connect(transport);
  await transport.handleRequest(req, res, body);
}

const httpServer = createServer(async (req, res) => {
  setCors(res);

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);

  if (url.pathname === "/" && req.method === "GET") {
    return json(res, 200, {
      ok: true,
      name: "wsc-schedule",
      mcp: MCP_PATH,
      authMode: process.env.AUTH_MODE ?? "noauth",
      idp: adapter?.label ?? null,
    });
  }

  if (url.pathname === MCP_PATH && MCP_METHODS.has(req.method ?? "")) {
    return handleMcp(req, res);
  }

  // Debug: wipe ticket state without a server restart.
  //   curl -X POST http://localhost:8787/debug/reset
  if (url.pathname === "/debug/reset" && req.method === "POST") {
    store.reset();
    return json(res, 200, { ok: true, resetAt: new Date().toISOString() });
  }

  // OAuth discovery — served in both modes for parity, but the payload
  // shape differs:
  //   noauth: 404 with Cache-Control: no-store (so the wizard sees "off")
  //   oauth : the real Protected Resource Metadata document
  if (url.pathname === "/.well-known/oauth-protected-resource") {
    if (adapter) {
      return json(res, 200, protectedResourceMetadata(adapter, resourceUrl()));
    }
    res.setHeader("Cache-Control", "no-store");
    return notFound(res);
  }
  if (WELL_KNOWN_NOAUTH.has(url.pathname) && !adapter) {
    res.setHeader("Cache-Control", "no-store");
    return notFound(res);
  }

  return notFound(res);
});

httpServer.listen(PORT, () => {
  console.log(`WSC schedule MCP server listening on http://localhost:${PORT}${MCP_PATH}`);
});
