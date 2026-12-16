/**
 * Кирүү — жөнөкөй, SMS кодсуз:
 *  1) Google аккаунту менен (бир баскыч)
 *  2) Телефон же email + пароль (каттоо бир кадам)
 * Сессия refresh токен менен 60 күн эсте калат.
 */
import type { FastifyPluginAsync } from "fastify";
import { eq } from "drizzle-orm";
import { googleAuthSchema, loginSchema, refreshSchema, registerSchema } from "@ajybek/shared";
import { users } from "../db/schema.js";
import { badRequest, conflict, unauthorized } from "../lib/errors.js";
import { parse } from "../lib/http.js";
import { burnPasswordCheck, hashPassword, verifyPassword } from "../lib/password.js";
import { issueTokens, revokeRefresh, rotateRefresh } from "./users.js";

export interface GoogleProfile {
  sub: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
}

const isUniqueViolation = (e: unknown) => {
  const err = e as { code?: string; cause?: { code?: string } };
  return err?.code === "23505" || err?.cause?.code === "23505";
};

export const authRoutes: FastifyPluginAsync = async (app) => {
  const { db, jwtSecret } = app.deps;

  // ---------- Каттоо ----------
  app.post("/register", { config: { rateLimit: { max: 20, timeWindow: "10 minutes" } } }, async (req, reply) => {
    const { name, login, password } = parse(registerSchema, req.body);
    const column = login.kind === "email" ? users.email : users.phone;
    const [exists] = await db.select({ id: users.id }).from(users).where(eq(column, login.value));
    if (exists) throw conflict("already_registered", "Бул логин менен аккаунт бар. «Кирүү» бөлүмүнөн кириңиз.");

    try {
      const [u] = await db
        .insert(users)
        .values({
          name,
          passwordHash: await hashPassword(password),
          ...(login.kind === "email" ? { email: login.value } : { phone: login.value }),
        })
        .returning();
      return reply.status(201).send(await issueTokens(db, jwtSecret, u!.id));
    } catch (e) {
      if (isUniqueViolation(e)) throw conflict("already_registered", "Бул логин менен аккаунт бар.");
      throw e;
    }
  });

  // ---------- Кирүү ----------
  app.post("/login", { config: { rateLimit: { max: 20, timeWindow: "10 minutes" } } }, async (req) => {
    const { login, password } = parse(loginSchema, req.body);
    const column = login.kind === "email" ? users.email : users.phone;
    const [u] = await db.select().from(users).where(eq(column, login.value));
    if (!u?.passwordHash) {
      await burnPasswordCheck(password); // убакыт боюнча логиндин бар-жогу билинбесин
      throw unauthorized("invalid_credentials");
    }
    if (!(await verifyPassword(password, u.passwordHash))) throw unauthorized("invalid_credentials");
    return issueTokens(db, jwtSecret, u.id);
  });

  // ---------- Google ----------
  app.post("/google", { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } }, async (req) => {
    const verify = app.deps.verifyGoogle;
    if (!verify) throw badRequest("google_disabled", "Google менен кирүү жөндөлгөн эмес");
    const { credential } = parse(googleAuthSchema, req.body);
    const g = await verify(credential).catch(() => null);
    if (!g) throw unauthorized("invalid_google_token");

    let [u] = await db.select().from(users).where(eq(users.googleSub, g.sub));
    if (!u && g.email && g.emailVerified) {
      // Ушул email менен мурун пароль аркылуу катталган болсо — Google'ду ага байлайбыз.
      // Google email'дин ээси экенин тастыктады, ошондуктан мурунку (текшерилбеген) пароль
      // өчүрүлөт: бирөө башкалардын email'и менен алдын ала катталып алса, кире албайт.
      const [byEmail] = await db.select().from(users).where(eq(users.email, g.email));
      if (byEmail) {
        [u] = await db
          .update(users)
          .set({ googleSub: g.sub, passwordHash: null, name: byEmail.name ?? g.name })
          .where(eq(users.id, byEmail.id))
          .returning();
      }
    }
    if (!u) {
      try {
        [u] = await db
          .insert(users)
          .values({ googleSub: g.sub, email: g.emailVerified ? g.email : null, name: g.name })
          .returning();
      } catch (e) {
        if (!isUniqueViolation(e)) throw e;
        [u] = await db.select().from(users).where(eq(users.googleSub, g.sub));
      }
    }
    return issueTokens(db, jwtSecret, u!.id);
  });

  app.post("/refresh", { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } }, async (req) => {
    const { refreshToken } = parse(refreshSchema, req.body);
    return rotateRefresh(db, jwtSecret, refreshToken);
  });

  app.post("/logout", async (req) => {
    const { refreshToken } = parse(refreshSchema, req.body);
    await revokeRefresh(db, refreshToken);
    return { ok: true };
  });
};
