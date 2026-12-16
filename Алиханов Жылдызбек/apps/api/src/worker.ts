/** Өзүнчө процесс катары: фон иштери (production'до RUN_WORKER_IN_PROCESS=false болгондо) */
import { config } from "./config.js";
import { createDatabase } from "./db/client.js";
import { startWorker } from "./runtime.js";

if (!config.DATABASE_URL) {
  console.error("❌ Өзүнчө worker үчүн DATABASE_URL (PostgreSQL) керек. Dev'де RUN_WORKER_IN_PROCESS=true колдонуңуз.");
  process.exit(1);
}

const database = await createDatabase({ url: config.DATABASE_URL });
const stop = startWorker(database.db);
console.log("⚙️  Worker иштеп жатат");

for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, async () => {
    await stop();
    await database.close();
    process.exit(0);
  });
}
