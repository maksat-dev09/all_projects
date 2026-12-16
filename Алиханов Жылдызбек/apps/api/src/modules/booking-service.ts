import { and, count, eq, gt, inArray, sql } from "drizzle-orm";
import {
  ACTIVE_BOOKING_STATUSES,
  type BookingDto,
  type BookingSource,
  type BookingStatus,
  type Occasion,
  type TableZone,
} from "@ajybek/shared";
import type { DB, Tx } from "../db/client.js";
import { auditLogs, bookings, diningTables, restaurantStaff, restaurants, reviews, users } from "../db/schema.js";
import { badRequest, conflict, forbidden } from "../lib/errors.js";
import { generateBookingCode } from "../lib/security.js";
import { addMinutes, utcToLocal } from "../lib/time.js";
import { notifyStaff, notifyUser, type BookingPayload } from "./notifications.js";
import { loadDayAvailability } from "./restaurants.js";

export const MAX_ACTIVE_BOOKINGS_PER_USER = 5;
export const NO_SHOW_STRICT_THRESHOLD = 3;
export const REVIEW_WINDOW_DAYS = 30;

type BookingRow = typeof bookings.$inferSelect;
type RestaurantRow = typeof restaurants.$inferSelect;
type Actor = "customer" | "staff" | "system";
export type BookingAction = "confirm" | "reject" | "complete" | "no_show" | "cancel";

/**
 * Статус алмашуу эрежелери (state machine) — таза функция.
 * Кайсы ролдо, кайсы статустан, кайсы статуска өтүүгө болот.
 */
export function nextStatus(
  current: BookingStatus,
  action: BookingAction,
  actor: Actor,
  startsAt: Date,
  now: Date,
): BookingStatus {
  const started = startsAt <= now;
  switch (action) {
    case "confirm":
      if (actor !== "staff" && actor !== "system") break;
      if (current === "pending") return "confirmed";
      break;
    case "reject":
      if (actor !== "staff") break;
      if (current === "pending") return "rejected";
      break;
    case "cancel":
      if ((current === "pending" || current === "confirmed") && (!started || actor === "staff")) return "cancelled";
      break;
    case "complete":
      if (actor === "customer") break;
      if (current === "confirmed" && started) return "completed";
      break;
    case "no_show":
      if (actor !== "staff") break;
      if (current === "confirmed" && started) return "no_show";
      break;
  }
  throw conflict("invalid_transition", `"${current}" абалынан "${action}" кылууга болбойт`);
}

export function canReview(b: Pick<BookingRow, "status" | "endsAt">, hasReview: boolean, now = new Date()) {
  if (hasReview || b.status !== "completed") return false;
  return now.getTime() - b.endsAt.getTime() < REVIEW_WINDOW_DAYS * 86_400_000;
}

export function payloadOf(b: BookingRow, r: RestaurantRow, tableLabel?: string | null): BookingPayload {
  const { date, time } = utcToLocal(b.startsAt, r.utcOffsetMinutes);
  return {
    bookingId: b.id,
    code: b.code,
    restaurantName: r.name,
    restaurantSlug: r.slug,
    date,
    time,
    partySize: b.partySize,
    guestName: b.guestName,
    guestPhone: b.guestPhone,
    table: tableLabel ?? null,
    occasion: b.occasion,
    comment: b.comment,
    status: b.status,
    reason: b.statusReason,
  };
}

export interface CreateBookingParams {
  restaurantId: string;
  date: string;
  time: string;
  partySize: number;
  zone?: TableZone;
  tableId?: string;
  guestName: string;
  guestPhone: string;
  occasion?: Occasion;
  comment?: string;
  source: BookingSource;
  userId: string | null;
  actorUserId: string | null;
  now?: Date;
}

/**
 * Бронь түзүү. Ресторандын катарын FOR UPDATE менен кулпулайбыз — ошондуктан
 * бир эле убакта эки адам акыркы столду бронь кыла албайт (double booking жок).
 */
export async function createBooking(db: DB, p: CreateBookingParams) {
  const now = p.now ?? new Date();
  return db.transaction(async (tx) => {
    const [r] = await tx.select().from(restaurants).where(eq(restaurants.id, p.restaurantId)).for("update");
    if (!r || (!r.isPublished && p.source === "web")) throw badRequest("restaurant_not_found");

    let strict = false;
    if (p.userId && p.source !== "phone" && p.source !== "walk_in") {
      const [u] = await tx.select().from(users).where(eq(users.id, p.userId));
      strict = (u?.noShowCount ?? 0) >= NO_SHOW_STRICT_THRESHOLD;
      const [{ n } = { n: 0 }] = await tx
        .select({ n: count() })
        .from(bookings)
        .where(
          and(
            eq(bookings.userId, p.userId),
            inArray(bookings.status, [...ACTIVE_BOOKING_STATUSES]),
            gt(bookings.startsAt, now),
          ),
        );
      const limit = strict ? 1 : MAX_ACTIVE_BOOKINGS_PER_USER;
      if (n >= limit) throw conflict("too_many_active_bookings", `Бир убакта ${limit} активдүү брондон көп болбойт`);
    }

    const slots = await loadDayAvailability(tx, r, p.date, p.partySize, p.zone, now);
    const slot = slots.find((s) => s.time === p.time);
    if (!slot) throw badRequest("invalid_slot", "Бул убакытта ресторан бронь кабыл албайт");

    let tableId = slot.tableId;
    if (p.tableId) {
      // Кызматкер столду өзү тандаса — ошол стол бош экенин текшеребиз
      const free = await isTableFree(tx, r.id, p.tableId, slot.startsAt, slot.endsAt);
      if (!free) throw conflict("table_taken", "Бул стол ал убакта бош эмес");
      tableId = p.tableId;
    } else if (!slot.available || !tableId) {
      throw conflict("slot_unavailable", "Бул убакыт бош эмес. Башка убакыт тандаңыз.");
    }

    const status: BookingStatus =
      p.source === "phone" || p.source === "walk_in" || (r.autoConfirm && !strict) ? "confirmed" : "pending";

    let row: BookingRow | undefined;
    for (let attempt = 0; attempt < 3 && !row; attempt++) {
      [row] = await tx
        .insert(bookings)
        .values({
          code: generateBookingCode(),
          restaurantId: r.id,
          tableId,
          userId: p.userId,
          guestName: p.guestName,
          guestPhone: p.guestPhone,
          partySize: p.partySize,
          startsAt: slot.startsAt,
          endsAt: slot.endsAt,
          status,
          source: p.source,
          occasion: p.occasion ?? null,
          comment: p.comment ?? null,
        })
        .onConflictDoNothing({ target: bookings.code })
        .returning();
    }
    if (!row) throw new Error("booking code collision");

    const [table] = tableId ? await tx.select().from(diningTables).where(eq(diningTables.id, tableId)) : [];
    const payload = payloadOf(row, r, table?.label);
    if (p.source === "web") {
      await notifyStaff(tx, r.id, "staff_new_booking", payload);
      await notifyUser(tx, p.userId, status === "confirmed" ? "customer_booking_confirmed" : "customer_booking_created", payload);
    }
    await tx.insert(auditLogs).values({
      actorUserId: p.actorUserId,
      action: "booking.create",
      entity: "booking",
      entityId: row.id,
      meta: { source: p.source, status },
    });
    return row;
  });
}

async function isTableFree(tx: Tx, restaurantId: string, tableId: string, startsAt: Date, endsAt: Date) {
  const [t] = await tx
    .select()
    .from(diningTables)
    .where(and(eq(diningTables.id, tableId), eq(diningTables.restaurantId, restaurantId), eq(diningTables.isActive, true)));
  if (!t) return false;
  const clash = await tx
    .select({ id: bookings.id })
    .from(bookings)
    .where(
      and(
        eq(bookings.tableId, tableId),
        inArray(bookings.status, [...ACTIVE_BOOKING_STATUSES]),
        sql`${bookings.startsAt} < ${endsAt}`,
        sql`${bookings.endsAt} > ${startsAt}`,
      ),
    )
    .limit(1);
  return clash.length === 0;
}

/** Статусту өзгөртүү + билдирме + аудит. Укукту чакыруучу текшерет. */
export async function applyAction(
  db: DB,
  bookingId: string,
  action: BookingAction,
  actor: Actor,
  actorUserId: string | null,
  reason?: string,
  now = new Date(),
) {
  return db.transaction(async (tx) => {
    const [b] = await tx.select().from(bookings).where(eq(bookings.id, bookingId)).for("update");
    if (!b) throw badRequest("booking_not_found");
    const status = nextStatus(b.status, action, actor, b.startsAt, now);
    const [updated] = await tx
      .update(bookings)
      .set({ status, statusReason: reason ?? null, updatedAt: now })
      .where(eq(bookings.id, b.id))
      .returning();
    const [r] = await tx.select().from(restaurants).where(eq(restaurants.id, b.restaurantId));
    const payload = payloadOf(updated!, r!);

    if (status === "confirmed") await notifyUser(tx, b.userId, "customer_booking_confirmed", payload);
    if (status === "rejected") await notifyUser(tx, b.userId, "customer_booking_rejected", payload);
    if (status === "cancelled" && actor === "customer") await notifyStaff(tx, b.restaurantId, "staff_booking_cancelled", payload);
    if (status === "cancelled" && actor === "staff") await notifyUser(tx, b.userId, "customer_booking_rejected", payload);
    if (status === "completed") await notifyUser(tx, b.userId, "customer_review_request", payload, addMinutes(now, 60));
    if (status === "no_show" && b.userId) {
      await tx.update(users).set({ noShowCount: sql`${users.noShowCount} + 1` }).where(eq(users.id, b.userId));
    }
    await tx.insert(auditLogs).values({
      actorUserId,
      action: `booking.${action}`,
      entity: "booking",
      entityId: b.id,
      meta: { from: b.status, to: status, actor, reason: reason ?? null },
    });
    return updated!;
  });
}

/** Брондун DTO'су (фронт үчүн) */
export async function toBookingDtos(db: DB, rows: BookingRow[], forUserId?: string): Promise<BookingDto[]> {
  if (!rows.length) return [];
  const rIds = [...new Set(rows.map((b) => b.restaurantId))];
  const tIds = [...new Set(rows.map((b) => b.tableId).filter((x): x is string => !!x))];
  const [rs, ts, rvs] = await Promise.all([
    db.select().from(restaurants).where(inArray(restaurants.id, rIds)),
    tIds.length ? db.select().from(diningTables).where(inArray(diningTables.id, tIds)) : Promise.resolve([]),
    db.select({ bookingId: reviews.bookingId }).from(reviews).where(inArray(reviews.bookingId, rows.map((b) => b.id))),
  ]);
  const rMap = new Map(rs.map((r) => [r.id, r]));
  const tMap = new Map(ts.map((t) => [t.id, t]));
  const reviewed = new Set(rvs.map((r) => r.bookingId));
  return rows.map((b) => {
    const r = rMap.get(b.restaurantId)!;
    const t = b.tableId ? tMap.get(b.tableId) : undefined;
    const { date, time } = utcToLocal(b.startsAt, r.utcOffsetMinutes);
    return {
      id: b.id,
      code: b.code,
      restaurant: { id: r.id, slug: r.slug, name: r.name, phone: r.phone, whatsapp: r.whatsapp },
      date,
      time,
      partySize: b.partySize,
      status: b.status,
      source: b.source,
      guestName: b.guestName,
      guestPhone: b.guestPhone,
      occasion: b.occasion,
      comment: b.comment,
      table: t ? { id: t.id, label: t.label, zone: t.zone } : null,
      canReview: forUserId === b.userId && canReview(b, reviewed.has(b.id)),
      createdAt: b.createdAt.toISOString(),
    };
  });
}

export async function assertStaff(db: DB, userId: string, role: string, restaurantId: string) {
  if (role === "superadmin") return;
  const [s] = await db
    .select()
    .from(restaurantStaff)
    .where(and(eq(restaurantStaff.userId, userId), eq(restaurantStaff.restaurantId, restaurantId)));
  if (!s) throw forbidden("not_staff");
}
