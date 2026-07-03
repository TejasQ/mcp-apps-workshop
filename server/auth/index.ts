/**
 * Public auth surface. Everything the HTTP entrypoint and tools need.
 *
 * The auth module is *strictly additive*: if `AUTH_MODE !== "oauth"` we
 * never touch it. In oauth mode we expose a well-known metadata endpoint
 * and, on every gated tool call, verify the Bearer JWT and inject the
 * subject into the request.
 */

export { selectAdapter, type IdpAdapter } from "./adapters.ts";
export { verifyBearer, UnauthorizedError, type VerifiedToken } from "./verify.ts";
export { protectedResourceMetadata, resourceUrl, bearerChallenge } from "./wellknown.ts";

/**
 * The tools that require a valid Bearer JWT. `list_talks` and
 * `render_schedule` stay open — the schedule is public information.
 */
export const GATED_TOOLS = new Set(["buy_ticket"]);

/**
 * True if the running config has OAuth enabled.
 */
export function isOAuthMode(): boolean {
  return process.env.AUTH_MODE === "oauth";
}
