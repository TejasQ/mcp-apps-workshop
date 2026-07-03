/**
 * Identity Provider adapters.
 *
 * The verify logic is identical for any OAuth 2.1 provider that publishes
 * JWKS-signed JWTs (issuer, audience, scopes) — so the adapter interface
 * is thin. What the adapters mostly encode is:
 *
 *   1. Which env variables to read.
 *   2. Which JWKS URI to derive when the user doesn't set one explicitly.
 *   3. What tenant-setup steps to document in the README.
 *
 * Two adapters ship in the box:
 *
 *   IDP_KIND=stytch   → Stytch Connected Apps
 *   IDP_KIND=auth0    → Auth0
 *
 * Both use the same runtime code path. The only reason they're separate
 * is so that the README can point at each provider's setup docs and so
 * we can log a friendly label at boot.
 */

export type IdpAdapter = {
  kind: "stytch" | "auth0";
  label: string;
  issuer: string;
  audience: string;
  jwksUri: string;
  /** Scope required to call the gated tool (e.g. tickets.write). */
  requiredScope: string;
  /** Public docs page for the adapter — printed at boot. */
  docsUrl: string;
};

function required(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(
      `Missing required env var ${name}. Copy .env.example → .env and fill the IDP_* section, or run without AUTH_MODE=oauth.`,
    );
  }
  return value;
}

/** Stytch Connected Apps — see https://stytch.com/docs/guides/connected-apps/mcp-server-overview. */
function stytchAdapter(): IdpAdapter {
  const issuer = required("IDP_ISSUER", process.env.IDP_ISSUER);
  return {
    kind: "stytch",
    label: "Stytch",
    issuer,
    audience: required("IDP_AUDIENCE", process.env.IDP_AUDIENCE),
    // Stytch publishes JWKS at `${issuer}/.well-known/jwks.json`.
    jwksUri: process.env.IDP_JWKS_URI ?? `${issuer.replace(/\/$/, "")}/.well-known/jwks.json`,
    requiredScope: process.env.IDP_REQUIRED_SCOPE ?? "tickets.write",
    docsUrl: "https://stytch.com/blog/guide-to-authentication-for-the-openai-apps-sdk/",
  };
}

/** Auth0 — see https://auth0.com/ai/docs/mcp/intro/overview. */
function auth0Adapter(): IdpAdapter {
  const issuer = required("IDP_ISSUER", process.env.IDP_ISSUER);
  return {
    kind: "auth0",
    label: "Auth0",
    issuer,
    audience: required("IDP_AUDIENCE", process.env.IDP_AUDIENCE),
    // Auth0 publishes JWKS at `${issuer}.well-known/jwks.json` (issuer usually has a trailing slash).
    jwksUri: process.env.IDP_JWKS_URI ?? `${issuer.replace(/\/$/, "")}/.well-known/jwks.json`,
    requiredScope: process.env.IDP_REQUIRED_SCOPE ?? "tickets.write",
    docsUrl: "https://auth0.com/ai/docs/mcp/intro/overview",
  };
}

/** Return the adapter selected by `IDP_KIND`, or throw a helpful error. */
export function selectAdapter(): IdpAdapter {
  const kind = (process.env.IDP_KIND ?? "").toLowerCase();
  if (kind === "stytch") return stytchAdapter();
  if (kind === "auth0") return auth0Adapter();
  throw new Error(
    `Unknown IDP_KIND "${kind || "(unset)"}". Set it to "stytch" or "auth0" in .env.`,
  );
}
