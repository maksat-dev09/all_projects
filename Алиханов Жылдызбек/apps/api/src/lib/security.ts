import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";

export const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");

export const generateToken = () => randomBytes(32).toString("base64url");

/** Окууга оңой бронь коду: AJ-7K3QX (0/O, 1/I сыяктуу окшош тамгаларсыз) */
const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export function generateBookingCode(): string {
  let s = "";
  for (let i = 0; i < 6; i++) s += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)];
  return `AJ-${s}`;
}

export function safeEqualHex(a: string, b: string): boolean {
  const ba = Buffer.from(a, "hex");
  const bb = Buffer.from(b, "hex");
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

// ---------- JWT ----------
export interface AccessClaims {
  sub: string;
  role: "customer" | "superadmin";
}

const enc = (secret: string) => new TextEncoder().encode(secret);

export async function signAccessToken(secret: string, claims: AccessClaims, ttl = "30m") {
  return new SignJWT({ role: claims.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(claims.sub)
    .setIssuer("ajybek")
    .setAudience("ajybek-api")
    .setIssuedAt()
    .setExpirationTime(ttl)
    .sign(enc(secret));
}

export async function verifyAccessToken(secret: string, token: string): Promise<AccessClaims> {
  const { payload } = await jwtVerify(token, enc(secret), {
    issuer: "ajybek",
    audience: "ajybek-api",
    algorithms: ["HS256"],
  });
  return { sub: String(payload.sub), role: payload.role === "superadmin" ? "superadmin" : "customer" };
}
