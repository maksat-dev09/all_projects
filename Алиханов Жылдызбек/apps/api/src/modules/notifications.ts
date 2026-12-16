/**
 * Билдирмелер outbox үлгүсү менен иштейт: бронь менен бир транзакцияда
 * базага жазылат, анан worker жөнөтөт. Ошондуктан канал (SMS/WhatsApp)
 * убактылуу иштебей калса да билдирме жоголбойт. Канал азырынча туташтырыла элек.
 */
import { and, eq, isNotNull } from "drizzle-orm";
import type { DB, Tx } from "../db/client.js";
import { notifications, restaurantStaff, users } from "../db/schema.js";

export type NotificationKind =
  | "staff_new_booking"
  | "staff_booking_cancelled"
  | "customer_booking_created"
  | "customer_booking_confirmed"
  | "customer_booking_rejected"
  | "customer_reminder"
  | "customer_review_request";

export interface BookingPayload {
  bookingId: string;
  code: string;
  restaurantName: string;
  restaurantSlug?: string;
  date: string;
  time: string;
  partySize: number;
  guestName: string;
  guestPhone?: string;
  table?: string | null;
  occasion?: string | null;
  comment?: string | null;
  status?: string;
  reason?: string | null;
}

export async function notifyStaff(db: DB | Tx, restaurantId: string, kind: NotificationKind, payload: BookingPayload) {
  const staff = await db
    .select({ chatId: users.telegramId })
    .from(restaurantStaff)
    .innerJoin(users, eq(users.id, restaurantStaff.userId))
    .where(and(eq(restaurantStaff.restaurantId, restaurantId), isNotNull(users.telegramId)));
  const rows = staff.filter((s) => s.chatId !== null).map((s) => ({ chatId: s.chatId!, kind, payload }));
  if (rows.length) await db.insert(notifications).values(rows);
}

export async function notifyUser(
  db: DB | Tx,
  userId: string | null,
  kind: NotificationKind,
  payload: BookingPayload,
  sendAfter?: Date,
) {
  if (!userId) return;
  const [u] = await db.select({ chatId: users.telegramId }).from(users).where(eq(users.id, userId));
  if (!u?.chatId) return;
  await db.insert(notifications).values({ chatId: u.chatId, kind, payload, sendAfter: sendAfter ?? new Date() });
}

// ---------- Тексттер ----------
const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);

export interface RenderedMessage {
  text: string;
  buttons?: { text: string; data?: string; url?: string }[][];
}

export function renderNotification(kind: string, p: BookingPayload, webUrl: string): RenderedMessage {
  const head = `<b>${esc(p.restaurantName)}</b>\n📅 ${p.date}  🕒 ${p.time}  👥 ${p.partySize}\n🔖 ${p.code}`;
  switch (kind) {
    case "staff_new_booking":
      return {
        text:
          `🆕 <b>Жаңы бронь</b>\n${head}\n👤 ${esc(p.guestName)}${p.guestPhone ? ` · ${p.guestPhone}` : ""}` +
          (p.table ? `\n🪑 ${esc(p.table)}` : "") +
          (p.occasion ? `\n🎉 ${p.occasion}` : "") +
          (p.comment ? `\n💬 ${esc(p.comment)}` : "") +
          (p.status === "confirmed" ? "\n✅ Автоматтык ырасталды" : ""),
        buttons:
          p.status === "pending"
            ? [[{ text: "✅ Кабыл алуу", data: `bk:confirm:${p.bookingId}` }, { text: "❌ Четке кагуу", data: `bk:reject:${p.bookingId}` }]]
            : undefined,
      };
    case "staff_booking_cancelled":
      return { text: `🚫 <b>Бронь жокко чыгарылды</b>\n${head}\n👤 ${esc(p.guestName)}` };
    case "customer_booking_created":
      return {
        text: `🕐 <b>Бронь кабыл алынды</b>, ресторан ырастоосун күтүңүз.\n${head}`,
        buttons: [[{ text: "Брондорум", url: `${webUrl}/bookings` }]],
      };
    case "customer_booking_confirmed":
      return {
        text: `✅ <b>Бронь ырасталды!</b>\n${head}${p.table ? `\n🪑 ${esc(p.table)}` : ""}\nКүтөбүз!`,
        buttons: [[{ text: "Брондорум", url: `${webUrl}/bookings` }]],
      };
    case "customer_booking_rejected":
      return {
        text: `😔 <b>Тилекке каршы, бронь четке кагылды</b>\n${head}${p.reason ? `\nСебеби: ${esc(p.reason)}` : ""}\nБашка убакытты тандап көрүңүз.`,
        buttons: [[{ text: "Башка убакыт", url: p.restaurantSlug ? `${webUrl}/r/${p.restaurantSlug}` : webUrl }]],
      };
    case "customer_reminder":
      return {
        text: `⏰ <b>Эскертме:</b> бронуңузга 2 саат калды.\n${head}\nКелесизби?`,
        buttons: [[{ text: "✅ Келем", data: `rm:yes:${p.bookingId}` }, { text: "❌ Келе албайм", data: `rm:no:${p.bookingId}` }]],
      };
    case "customer_review_request":
      return {
        text: `🌟 <b>${esc(p.restaurantName)}</b> сизге жактыбы? Бир мүнөттө баа бериңиз — бул башкаларга тандоого жардам берет.`,
        buttons: [[{ text: "Баа берүү", url: `${webUrl}/bookings` }]],
      };
    default:
      return { text: head };
  }
}
