import { createRemoteJWKSet, jwtVerify } from "jose";
import type { GoogleProfile } from "../modules/auth.js";

/**
 * Google Identity Services берген ID токенди (JWT) Google'дун ачык ачкычтары менен текшерет:
 * кол тамга, мөөнөтү, iss = accounts.google.com, aud = биздин Client ID.
 */
export function createGoogleVerifier(clientId: string) {
  const jwks = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
  return async (credential: string): Promise<GoogleProfile | null> => {
    const { payload } = await jwtVerify(credential, jwks, {
      issuer: ["https://accounts.google.com", "accounts.google.com"],
      audience: clientId,
    });
    if (!payload.sub) return null;
    return {
      sub: String(payload.sub),
      email: typeof payload.email === "string" ? payload.email.toLowerCase() : null,
      emailVerified: payload.email_verified === true,
      name: typeof payload.name === "string" ? payload.name : null,
    };
  };
}
