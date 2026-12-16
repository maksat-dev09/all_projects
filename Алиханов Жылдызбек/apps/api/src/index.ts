import { config, isProd } from "./config.js";
import { buildApp } from "./app.js";
import { createDatabase } from "./db/client.js";
import { seedIfEmpty } from "./db/seed-data.js";
import { startWorker } from "./runtime.js";
import { createGoogleVerifier } from "./lib/google.js";

const database = await createDatabase({ url: config.DATABASE_URL, pgliteDir: config.PGLITE_DIR });
if (!isProd) await seedIfEmpty(database.db);

const app = await buildApp({
  db: database.db,
  jwtSecret: config.JWT_SECRET,
  corsOrigins: config.CORS_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean),
  isProd,
  logLevel: config.LOG_LEVEL,
  trustProxy: config.TRUST_PROXY,
  verifyGoogle: config.GOOGLE_CLIENT_ID ? createGoogleVerifier(config.GOOGLE_CLIENT_ID) : undefined,
});

const stopWorker = config.RUN_WORKER_IN_PROCESS ? startWorker(database.db) : null;

await app.listen({ port: config.PORT, host: config.HOST });
if (!config.GOOGLE_CLIENT_ID) console.log("ℹ️  GOOGLE_CLIENT_ID жок — Google менен кирүү өчүк (пароль менен кирүү иштейт).");
console.log(`🚀 API: http://localhost:${config.PORT}/api/v1  (${config.DATABASE_URL ? "PostgreSQL" : "PGlite"})`);

// Таза токтотуу: активдүү суроолор бүтөт, анан база жабылат
for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, async () => {
    await app.close();
    await stopWorker?.();
    await database.close();
    process.exit(0);
  });
}
