/**
 * Фондогу иштер (ар мүнөт):
 *  1. Outbox'тогу билдирмелерди жөнөтүү (ката болсо — кайра аракет, экспоненциалдык кечигүү)
 *  2. Бронго 2 саат калганда эскертме түзүү
 *  3. Убактысы өткөн ырасталган брондорду "completed" кылуу (пикир калтырууга мүмкүнчүлүк)
 *  4. Эски OTP/токендерди тазалоо
 */
import { and, asc, eq, gt, inArray, isNull, lt, lte, or } from "drizzle-orm";
import type { DB } from "../db/client.js";
import { bookings, linkTokens, notifications, otpCodes, refreshTokens, restaurants } from "../db/schema.js";
import { addMinutes } from "../lib/time.js";
import { applyAction, payloadOf } from "./booking-service.js";
import { notifyUser, renderNotification, type BookingPayload, type RenderedMessage } from "./notifications.js";

export type Sender = (chatId: number, m: RenderedMessage) => Promise<void>;
const MAX_ATTEMPTS = 5;

export async function deliverNotifications(db: DB, send: Sender, webUrl: string, now = new Date()) {
  const batch = await db
    .select()
    .from(notifications)
    .where(and(eq(notifications.status, "pending"), lte(notifications.sendAfter, now)))
    .orderBy(asc(notifications.createdAt))
    .limit(50);
  let sent = 0;
  for (const n of batch) {
    try {
      await send(n.chatId, renderNotification(n.kind, n.payload as BookingPayload, webUrl));
      await db.update(notifications).set({ status: "sent", sentAt: new Date(), attempts: n.attempts + 1 }).where(eq(notifications.id, n.id));
      sent++;
    } catch (e) {
      const attempts = n.attempts + 1;
      await db
        .update(notifications)
        .set({
          attempts,
          lastError: String(e).slice(0, 500),
          status: attempts >= MAX_ATTEMPTS ? "failed" : "pending",
          sendAfter: addMinutes(now, 2 ** attempts),
        })
        .where(eq(notifications.id, n.id));
    }
  }
  return sent;
}

export async function scheduleReminders(db: DB, now = new Date()) {
  const due = await db
    .select({ b: bookings, r: restaurants })
    .from(bookings)
    .innerJoin(restaurants, eq(restaurants.id, bookings.restaurantId))
    .where(
      and(
        eq(bookings.status, "confirmed"),
        isNull(bookings.reminderSentAt),
        gt(bookings.startsAt, addMinutes(now, 30)),
        lte(bookings.startsAt, addMinutes(now, 120)),
      ),
    )
    .limit(200);
  for (const { b, r } of due) {
    await db.transaction(async (tx) => {
      const [claimed] = await tx
        .update(bookings)
        .set({ reminderSentAt: now })
        .where(and(eq(bookings.id, b.id), isNull(bookings.reminderSentAt)))
        .returning();
      if (claimed) await notifyUser(tx, b.userId, "customer_reminder", payloadOf(b, r));
    });
  }
  return due.length;
}

export async function autoComplete(db: DB, now = new Date()) {
  const stale = await db
    .select({ id: bookings.id })
    .from(bookings)
    .where(and(eq(bookings.status, "confirmed"), lt(bookings.endsAt, addMinutes(now, -60))))
    .limit(200);
  for (const s of stale) await applyAction(db, s.id, "complete", "system", null, undefined, now).catch(() => {});
  // Эч ким жооп бербеген күтүүдөгү брондор (убактысы өтүп кеткен) жабылат
  await db
    .update(bookings)
    .set({ status: "cancelled", statusReason: "Ресторан убагында жооп берген жок", updatedAt: now })
    .where(and(eq(bookings.status, "pending"), lt(bookings.startsAt, now)));
  return stale.length;
}

export async function cleanup(db: DB, now = new Date()) {
  const dayAgo = addMinutes(now, -1440);
  await db.delete(otpCodes).where(lt(otpCodes.expiresAt, dayAgo));
  await db.delete(linkTokens).where(lt(linkTokens.expiresAt, dayAgo));
  await db.delete(refreshTokens).where(or(lt(refreshTokens.expiresAt, now), lt(refreshTokens.revokedAt, dayAgo)));
  await db.delete(notifications).where(and(inArray(notifications.status, ["sent", "failed"]), lt(notifications.createdAt, addMinutes(now, -30 * 1440))));
}

export function startJobs(db: DB, send: Sender | null, webUrl: string, log: (m: string, e?: unknown) => void) {
  let running = false;
  let tick = 0;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      await scheduleReminders(db);
      await autoComplete(db);
      if (send) await deliverNotifications(db, send, webUrl);
      if (tick++ % 60 === 0) await cleanup(db);
    } catch (e) {
      log("jobs error", e);
    } finally {
      running = false;
    }
  };
  void run();
  const timer = setInterval(run, 60_000);
  return () => clearInterval(timer);
}
