/**
 * MCP server entry point.
 *
 * Mounts the MCP transport at POST /mcp using StreamableHTTPServerTransport
 * in stateless mode (a fresh McpServer is spun up per request). This is the
 * shape ChatGPT expects when you point a connector at this server.
 *
 * At each workshop checkpoint this file grows to register more tools; the
 * scaffolding around the transport does not change.
 */

import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { registerListTalks } from "./tools/list.ts";
import { registerRenderSchedule } from "./tools/render.ts";
import { registerBuyTicket } from "./tools/buy.ts";
import { registerScheduleWidget } from "./widget.ts";
import { json, notFound, readJsonBody, setCors } from "./http.ts";

// OAuth discovery routes the ChatGPT connector wizard probes on connect.
// In noauth mode we deliberately do NOT implement them, but we still want to
// return a fast, explicit 404 (with no-store) so the wizard sees "no auth
// configured" rather than a proxy 502 through ngrok.
const WELL_KNOWN_NOAUTH = new Set([
  "/.well-known/oauth-protected-resource",
  "/.well-known/oauth-authorization-server",
  "/.well-known/openid-configuration",
]);

const PORT = Number(process.env.PORT ?? 8787);
const MCP_PATH = "/mcp";
const MCP_METHODS = new Set(["GET", "POST", "DELETE"]);

function createConferenceServer(): McpServer {
  const server = new McpServer(
    { name: "wsc-schedule", version: "0.1.0" },
    { capabilities: { tools: {}, resources: {} } },
  );
  registerScheduleWidget(server);
  registerListTalks(server);
  registerRenderSchedule(server);
  registerBuyTicket(server);
  return server;
}

async function handleMcp(req: IncomingMessage, res: ServerResponse) {
  const server = createConferenceServer();
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // stateless per-request
    enableJsonResponse: true,
  });
  res.on("close", () => {
    transport.close().catch(() => {});
    server.close().catch(() => {});
  });
  await server.connect(transport);

  // The transport reads the body itself; for POSTs we peel it off first so
  // we can also serve a friendly error if the body is malformed.
  let body: unknown = undefined;
  if (req.method === "POST") {
    try {
      body = await readJsonBody(req);
    } catch {
      return json(res, 400, { error: "invalid_json" });
    }
  }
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

  // Health check — makes ngrok / `curl /` easy to smoke-test.
  if (url.pathname === "/" && req.method === "GET") {
    return json(res, 200, {
      ok: true,
      name: "wsc-schedule",
      mcp: MCP_PATH,
      authMode: process.env.AUTH_MODE ?? "noauth",
    });
  }

  if (url.pathname === MCP_PATH && MCP_METHODS.has(req.method ?? "")) {
    return handleMcp(req, res);
  }

  if (WELL_KNOWN_NOAUTH.has(url.pathname) && (process.env.AUTH_MODE ?? "noauth") === "noauth") {
    res.setHeader("Cache-Control", "no-store");
    return notFound(res);
  }

  return notFound(res);
});

httpServer.listen(PORT, () => {
  console.log(`WSC schedule MCP server listening on http://localhost:${PORT}${MCP_PATH}`);
});
