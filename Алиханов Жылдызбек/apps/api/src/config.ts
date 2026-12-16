import path from "node:path";
import dotenv from "dotenv";
import { z } from "zod";

// .env файлы долбоордун түбүндө же apps/api ичинде болушу мүмкүн
dotenv.config({ path: [path.resolve(process.cwd(), ".env"), path.resolve(process.cwd(), "../../.env")], quiet: true });

/**
 * Бардык жөндөөлөр бир жерде жана старт учурунда текшерилет.
 * Туура эмес жөндөө менен сервер жөн эле иштебей калат (fail fast).
 */
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().default(4000),
  HOST: z.string().default("0.0.0.0"),
  // Бош болсо — PGlite (кошумча орнотпой иштейт, dev үчүн гана)
  DATABASE_URL: z.string().optional().transform((v) => v || undefined),
  PGLITE_DIR: z.string().default("./.data/pglite"),
  JWT_SECRET: z.string().min(32, "JWT_SECRET 32 символдон кем болбосун"),
  CORS_ORIGINS: z.string().default("http://localhost:5173"),
  PUBLIC_WEB_URL: z.string().url().default("http://localhost:5173"),
  // API процессинин ичинде фон иштерин (эскертмелер, тазалоо) да иштетүү (dev жана кичине серверлер үчүн)
  // Google OAuth Client ID (фронт VITE_GOOGLE_CLIENT_ID колдонот — бирөөнү жазсаңыз жетет)
  GOOGLE_CLIENT_ID: z.string().optional().transform((v) => v || undefined),
  RUN_WORKER_IN_PROCESS: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
  TRUST_PROXY: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
});

const parsed = envSchema.safeParse({
  ...process.env,
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID,
  JWT_SECRET:
    process.env.JWT_SECRET ||
    (process.env.NODE_ENV === "production" ? undefined : "dev-only-secret-change-me-0123456789abcdef"),
});

if (!parsed.success) {
  console.error("❌ Жөндөөлөр туура эмес (.env):", z.prettifyError(parsed.error));
  process.exit(1);
}

export const config = parsed.data;
export const isProd = config.NODE_ENV === "production";

if (isProd && !config.DATABASE_URL) {
  console.error("❌ Production'до DATABASE_URL (PostgreSQL) милдеттүү.");
  process.exit(1);
}
