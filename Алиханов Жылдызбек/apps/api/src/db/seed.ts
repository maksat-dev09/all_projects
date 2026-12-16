/** npm run db:seed — базага демо маалымат кошуу (бош болсо гана) */
import { config } from "../config.js";
import { createDatabase } from "./client.js";
import { seedIfEmpty } from "./seed-data.js";

const database = await createDatabase({ url: config.DATABASE_URL, pgliteDir: config.PGLITE_DIR });
const done = await seedIfEmpty(database.db);
if (!done) console.log("ℹ️  База бош эмес — seed өткөрүлбөдү");
await database.close();
