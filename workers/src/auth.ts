import { userIdSchema } from "@repo/shared/contract";
import { createRemoteJWKSet, decodeProtectedHeader, type JWTPayload, jwtVerify } from "jose";

export interface VerifiedUser {
  id: string;
  /** False for a Supabase anonymous user. */
  linked: boolean;
}

const jwksByUrl = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

function jwksFor(supabaseUrl: string) {
  const url = new URL("/auth/v1/.well-known/jwks.json", supabaseUrl).toString();
  let jwks = jwksByUrl.get(url);
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(url));
    jwksByUrl.set(url, jwks);
  }
  return jwks;
}

/**
 * Verifies a Supabase access token: through the project's JWKS, or with `SUPABASE_JWT_SECRET`
 * when that binding is set and the token is HS256 (local Supabase). Null for anything that fails.
 */
export async function verifyAccessToken(
  token: string | null,
  env: Pick<Env, "SUPABASE_URL" | "SUPABASE_JWT_SECRET">,
): Promise<VerifiedUser | null> {
  if (!token) return null;
  const options = {
    issuer: `${env.SUPABASE_URL.replace(/\/$/, "")}/auth/v1`,
    audience: "authenticated",
  };
  let payload: JWTPayload;
  try {
    const { alg } = decodeProtectedHeader(token);
    if (alg === "HS256") {
      if (!env.SUPABASE_JWT_SECRET) return null;
      const key = new TextEncoder().encode(env.SUPABASE_JWT_SECRET);
      ({ payload } = await jwtVerify(token, key, { ...options, algorithms: ["HS256"] }));
    } else {
      ({ payload } = await jwtVerify(token, jwksFor(env.SUPABASE_URL), {
        ...options,
        algorithms: ["RS256", "ES256", "EdDSA"],
      }));
    }
  } catch {
    return null;
  }
  const id = userIdSchema.safeParse(payload.sub);
  if (!id.success) return null;
  return { id: id.data, linked: payload.is_anonymous !== true };
}
