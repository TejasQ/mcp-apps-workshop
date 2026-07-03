/**
 * JWKS-backed Bearer JWT verification.
 *
 * Uses `jose` which:
 *   - Fetches and caches JWKS from the IdP.
 *   - Rotates keys automatically when `kid` misses.
 *   - Verifies signature, issuer, audience, and expiry in one call.
 *
 * Scope enforcement is *ours* — `jwtVerify` doesn't check scopes because the
 * scope claim shape is provider-dependent. We look at both `scope` (space-
 * delimited, RFC 8693 style) and `scp` / `scopes` arrays.
 */

import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import type { IdpAdapter } from "./adapters.ts";

export class UnauthorizedError extends Error {
  constructor(
    public code: "missing_token" | "invalid_token" | "insufficient_scope" | "expired_token",
    message: string,
    public description?: string,
  ) {
    super(message);
  }
}

/** Verified token holder — subject + scopes + raw payload. */
export type VerifiedToken = {
  subject: string;
  scopes: string[];
  payload: JWTPayload;
};

// One JWKS remote set per adapter, cached at module load.
const jwksCache = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

function jwksFor(adapter: IdpAdapter) {
  const cached = jwksCache.get(adapter.jwksUri);
  if (cached) return cached;
  const jwks = createRemoteJWKSet(new URL(adapter.jwksUri));
  jwksCache.set(adapter.jwksUri, jwks);
  return jwks;
}

function extractScopes(payload: JWTPayload): string[] {
  const collected = new Set<string>();
  const scopeStr = payload["scope"];
  if (typeof scopeStr === "string") for (const s of scopeStr.split(/\s+/)) if (s) collected.add(s);
  for (const key of ["scp", "scopes", "permissions"]) {
    const v = payload[key];
    if (Array.isArray(v)) for (const s of v) if (typeof s === "string") collected.add(s);
  }
  return [...collected];
}

/**
 * Verify a Bearer JWT against the configured IdP. Throws
 * {@link UnauthorizedError} with a `code` a caller can use to shape a
 * WWW-Authenticate challenge.
 */
export async function verifyBearer(
  bearer: string | undefined,
  adapter: IdpAdapter,
): Promise<VerifiedToken> {
  if (!bearer) {
    throw new UnauthorizedError("missing_token", "No Authorization header");
  }
  const match = /^Bearer\s+(.+)$/i.exec(bearer.trim());
  if (!match) {
    throw new UnauthorizedError("invalid_token", "Authorization header is not a Bearer token");
  }
  const token = match[1]!;

  let payload: JWTPayload;
  try {
    ({ payload } = await jwtVerify(token, jwksFor(adapter), {
      issuer: adapter.issuer,
      audience: adapter.audience,
    }));
  } catch (err) {
    const msg = (err as Error).message ?? "";
    if (/expired|exp claim/i.test(msg)) {
      throw new UnauthorizedError("expired_token", "Token has expired", msg);
    }
    throw new UnauthorizedError("invalid_token", "Token verification failed", msg);
  }

  const scopes = extractScopes(payload);
  if (!scopes.includes(adapter.requiredScope)) {
    throw new UnauthorizedError(
      "insufficient_scope",
      `Missing required scope "${adapter.requiredScope}"`,
      `Token had scopes: ${scopes.join(", ") || "(none)"}`,
    );
  }

  const subject = String(payload.sub ?? "");
  if (!subject) {
    throw new UnauthorizedError("invalid_token", "Token has no sub claim");
  }

  return { subject, scopes, payload };
}
