/**
 * OAuth 2.0 Protected Resource Metadata — RFC 9728 / draft-ietf-oauth-resource-metadata.
 *
 * ChatGPT (and any Apps SDK host) fetches this document to learn:
 *   - Which authorization server(s) it should redirect the user to.
 *   - Which scopes are available.
 *
 * When the client hits a gated MCP tool without a token, the server
 * responds with `WWW-Authenticate: Bearer resource_metadata="…"` pointing
 * back to this endpoint, and ChatGPT walks the discovery chain.
 */

import type { IdpAdapter } from "./adapters.ts";

export function protectedResourceMetadata(adapter: IdpAdapter, resourceUrl: string) {
  return {
    resource: resourceUrl,
    authorization_servers: [adapter.issuer],
    scopes_supported: [adapter.requiredScope],
    bearer_methods_supported: ["header"],
    resource_documentation: "https://github.com/tejaskumar/mcp-apps-workshop",
  };
}

/**
 * The absolute URL that hosts `/.well-known/oauth-protected-resource`.
 * When the server is exposed via ngrok, set `MCP_RESOURCE_URL` to the
 * public origin (e.g. `https://tunnel-name.ngrok.app`).
 */
export function resourceUrl(): string {
  const explicit = process.env.MCP_RESOURCE_URL;
  if (explicit) return explicit.replace(/\/$/, "");
  const port = process.env.PORT ?? "8787";
  return `http://localhost:${port}`;
}

/**
 * Build the `WWW-Authenticate: Bearer …` challenge value that points a
 * client at protected-resource metadata for the OAuth discovery flow.
 */
export function bearerChallenge(opts: {
  resourceUrl: string;
  scope?: string;
  error?: "invalid_token" | "insufficient_scope" | "expired_token";
  errorDescription?: string;
}): string {
  const parts: string[] = [
    `resource_metadata="${opts.resourceUrl}/.well-known/oauth-protected-resource"`,
  ];
  if (opts.scope) parts.push(`scope="${opts.scope}"`);
  if (opts.error) parts.push(`error="${opts.error}"`);
  if (opts.errorDescription) parts.push(`error_description="${opts.errorDescription.replace(/"/g, "'")}"`);
  return `Bearer ${parts.join(", ")}`;
}
