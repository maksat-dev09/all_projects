import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import type { DB } from "./db/client.js";
import { AppError } from "./lib/errors.js";
import { verifyAccessToken } from "./lib/security.js";
import { authRoutes, type GoogleProfile } from "./modules/auth.js";
import { restaurantRoutes } from "./modules/restaurants.js";
import { bookingRoutes } from "./modules/bookings.js";
import { reviewRoutes } from "./modules/reviews.js";
import { meRoutes } from "./modules/me.js";
import { panelRoutes } from "./modules/panel.js";
import { adminRoutes } from "./modules/admin.js";

export interface AppDeps {
  db: DB;
  jwtSecret: string;
  corsOrigins: string[];
  isProd: boolean;
  logLevel?: string;
  trustProxy?: boolean;
  /** Google ID токенин текшерүүчү функция (GOOGLE_CLIENT_ID жок болсо — undefined) */
  verifyGoogle?: (credential: string) => Promise<GoogleProfile | null>;
}

declare module "fastify" {
  interface FastifyInstance {
    deps: AppDeps;
  }
}

export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const app = Fastify({
    trustProxy: deps.trustProxy ?? false,
    bodyLimit: 64 * 1024,
    logger:
      deps.logLevel === "silent"
        ? false
        : {
            level: deps.logLevel ?? "info",
            // Жеке маалымат логго түшпөйт
            redact: {
              paths: [
                "req.headers.authorization",
                "req.headers.cookie",
                "body.phone",
                "body.password",
                "body.login",
                "body.credential",
                "body.guestPhone",
                "body.refreshToken",
              ],
              censor: "[hidden]",
            },
            ...(deps.isProd ? {} : { transport: { target: "pino-pretty", options: { colorize: true } } }),
          },
  });

  app.decorate("deps", deps);
  app.decorateRequest("auth", null);

  await app.register(helmet, {
    contentSecurityPolicy: false, // API JSON гана берет; CSP фронттун nginx'инде
    crossOriginResourcePolicy: { policy: "same-site" },
  });
  await app.register(cors, {
    origin: (origin, cb) => {
      if (!origin || deps.corsOrigins.includes(origin)) cb(null, true);
      else cb(new Error("CORS: уруксат жок"), false);
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    maxAge: 600,
  });
  await app.register(rateLimit, {
    global: true,
    max: 300,
    timeWindow: "1 minute",
    keyGenerator: (req) => req.auth?.sub ?? req.ip,
  });

  // Токенди ар бир суроодо текшеребиз (болсо). Туура эмес болсо — 401.
  app.addHook("onRequest", async (req) => {
    const h = req.headers.authorization;
    if (!h?.startsWith("Bearer ")) return;
    try {
      req.auth = await verifyAccessToken(deps.jwtSecret, h.slice(7));
    } catch {
      throw new AppError(401, "invalid_token", "Сессия бүттү, кайра кириңиз");
    }
  });

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof AppError) {
      return reply
        .status(err.statusCode)
        .send({ error: { code: err.code, message: err.message, details: err.details } });
    }
    const e = err as { statusCode?: number; code?: string; message?: string };
    if (e.statusCode === 429) {
      return reply.status(429).send({ error: { code: "too_many_requests", message: "Өтө көп суроо. Бир аздан кийин кайталаңыз." } });
    }
    if (e.statusCode && e.statusCode < 500) {
      return reply.status(e.statusCode).send({ error: { code: e.code ?? "bad_request", message: e.message ?? "" } });
    }
    req.log.error({ err }, "unhandled error");
    // Ички катанын чоо-жайы колдонуучуга көрсөтүлбөйт
    return reply.status(500).send({ error: { code: "internal", message: "Ички ката. Кийинчерээк кайталаңыз." } });
  });

  app.setNotFoundHandler((_req, reply) =>
    reply.status(404).send({ error: { code: "not_found", message: "Табылган жок" } }),
  );

  app.get("/health", async () => ({ ok: true }));

  await app.register(
    async (api) => {
      await api.register(authRoutes, { prefix: "/auth" });
      await api.register(restaurantRoutes, { prefix: "/restaurants" });
      await api.register(bookingRoutes, { prefix: "/bookings" });
      await api.register(reviewRoutes, { prefix: "/reviews" });
      await api.register(meRoutes, { prefix: "/me" });
      await api.register(panelRoutes, { prefix: "/panel" });
      await api.register(adminRoutes, { prefix: "/admin" });
    },
    { prefix: "/api/v1" },
  );

  return app;
}
