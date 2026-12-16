import { config } from "./config.js";
import type { DB } from "./db/client.js";
import { startJobs, type Sender } from "./modules/jobs.js";

const log = (msg: string, err?: unknown) => console.error(`[worker] ${msg}`, err ?? "");

/**
 * Фон иштерин иштетет: эскертмелерди пландоо, убактысы өткөн брондорду жабуу, тазалоо.
 * Билдирме каналы азырынча консол — кийин SMS же WhatsApp Business API ушул жерге туташат.
 */
export function startWorker(db: DB): () => Promise<void> {
  const send: Sender = async (to, m) => {
    console.log(`📨 [билдирме → ${to}]\n${m.text.replace(/<[^>]+>/g, "")}\n`);
  };
  const stopJobs = startJobs(db, send, config.PUBLIC_WEB_URL, log);
  return async () => stopJobs();
}
