import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema.js";

export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];

const here = path.dirname(fileURLToPath(import.meta.url));
/** dev'де src/db/../../drizzle, build'ден кийин dist/../drizzle */
const MIGRATIONS_DIR = [path.resolve(here, "../../drizzle"), path.resolve(here, "../drizzle")];

async function migrationsFolder() {
  const { existsSync } = await import("node:fs");
  const found = MIGRATIONS_DIR.find((d) => existsSync(path.join(d, "meta/_journal.json")));
  if (!found) throw new Error("Миграция папкасы табылган жок (apps/api/drizzle)");
  return found;
}

export interface Database {
  db: DB;
  close: () => Promise<void>;
}

/**
 * DATABASE_URL болсо — PostgreSQL (production).
 * Жок болсо — PGlite: WASM Postgres, эч нерсе орнотпой эле иштейт (dev/test).
 * pgliteDir = "memory://" тесттер үчүн.
 */
export async function createDatabase(opts: { url?: string; pgliteDir?: string }): Promise<Database> {
  const folder = await migrationsFolder();

  if (opts.url) {
    const { default: postgres } = await import("postgres");
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    const client = postgres(opts.url, { max: 10, idle_timeout: 30, prepare: false, onnotice: () => {} });
    const db = drizzle(client, { schema });
    await migrate(db, { migrationsFolder: folder });
    return { db: db as unknown as DB, close: () => client.end() };
  }

  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dir = opts.pgliteDir ?? "./.data/pglite";
  if (!dir.startsWith("memory://")) mkdirSync(dir, { recursive: true });
  const client = new PGlite(dir);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: folder });
  return { db: db as unknown as DB, close: () => client.close() };
}
