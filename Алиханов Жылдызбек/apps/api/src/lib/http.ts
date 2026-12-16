import type { FastifyReply, FastifyRequest } from "fastify";
import type { z } from "zod";
import { badRequest, forbidden, unauthorized } from "./errors.js";
import type { AccessClaims } from "./security.js";

declare module "fastify" {
  interface FastifyRequest {
    auth: AccessClaims | null;
  }
}

/** Киргизилген маалыматты zod менен текшерүү — ката болсо 400 */
export function parse<S extends z.ZodType>(schema: S, data: unknown): z.output<S> {
  const r = schema.safeParse(data);
  if (!r.success) {
    throw badRequest(
      "validation_error",
      "Маалымат туура эмес",
      r.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    );
  }
  return r.data;
}

export async function requireAuth(req: FastifyRequest, _reply: FastifyReply) {
  if (!req.auth) throw unauthorized();
}

export async function requireSuperadmin(req: FastifyRequest, _reply: FastifyReply) {
  if (!req.auth) throw unauthorized();
  if (req.auth.role !== "superadmin") throw forbidden();
}

export const userId = (req: FastifyRequest): string => {
  if (!req.auth) throw unauthorized();
  return req.auth.sub;
};
