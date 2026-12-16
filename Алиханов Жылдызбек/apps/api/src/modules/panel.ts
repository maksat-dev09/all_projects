/**
 * Ресторан панели: ар бир суроодо колдонуучу ушул ресторандын кызматкери
 * экени текшерилет — ресторан башка ресторандын брондорун эч качан көрбөйт.
 */
import type { FastifyPluginAsync } from "fastify";
import { and, asc, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { blackoutSchema, bookingActionSchema, dateSchema, manualBookingSchema, reviewReplySchema, timeSchema } from "@ajybek/shared";
import { blackouts, bookings, diningTables, restaurants, reviews, users } from "../db/schema.js";
import { badRequest, notFound } from "../lib/errors.js";
import { parse, requireAuth, userId } from "../lib/http.js";
import { addMinutes, localToUtc, utcToLocal } from "../lib/time.js";
import { applyAction, assertStaff, createBooking, toBookingDtos } from "./booking-service.js";
import { shortName } from "./restaurants.js";

const settingsSchema = z
  .object({
    autoConfirm: z.boolean(),
    openTime: timeSchema,
    closeTime: timeSchema,
    slotMinutes: z.union([z.literal(15), z.literal(30), z.literal(60)]),
    durationMinutes: z.number().int().min(30).max(360),
    minLeadMinutes: z.number().int().min(0).max(1440),
    maxDaysAhead: z.number().int().min(1).max(180),
    description: z.string().trim().max(2000),
    phone: z.string().trim().max(20),
    whatsapp: z.string().trim().max(20).nullable(),
    instagram: z.string().trim().max(60).nullable(),
    images: z.array(z.url().max(500)).max(12),
  })
  .partial();

export const panelRoutes: FastifyPluginAsync = async (app) => {
  const { db } = app.deps;
  app.addHook("preHandler", requireAuth);

  const staffGuard = async (req: { auth: { sub: string; role: string } | null }, rid: string) => {
    await assertStaff(db, req.auth!.sub, req.auth!.role, rid);
    const [r] = await db.select().from(restaurants).where(eq(restaurants.id, rid));
    if (!r) throw notFound("restaurant_not_found");
    return r;
  };

  // Күндүн брондору
  app.get<{ Params: { rid: string }; Querystring: { date?: string } }>("/restaurants/:rid/bookings", async (req) => {
    const r = await staffGuard(req, req.params.rid);
    const date = parse(dateSchema, req.query.date ?? utcToLocal(new Date(), r.utcOffsetMinutes).date);
    const from = localToUtc(date, "00:00", r.utcOffsetMinutes);
    const rows = await db
      .select()
      .from(bookings)
      .where(and(eq(bookings.restaurantId, r.id), gte(bookings.startsAt, from), lt(bookings.startsAt, addMinutes(from, 1440))))
      .orderBy(asc(bookings.startsAt));
    // Ар бир коноктун "келбей калуу" тарыхы — администраторго эскертүү үчүн
    const noShows = new Map<string, number>();
    const uids = [...new Set(rows.map((b) => b.userId).filter((x): x is string => !!x))];
    if (uids.length) {
      const us = await db
        .select({ id: users.id, n: users.noShowCount })
        .from(users)
        .where(inArray(users.id, uids));
      us.forEach((u) => noShows.set(u.id, u.n));
    }
    const dtos = await toBookingDtos(db, rows);
    return {
      date,
      items: dtos.map((d, i) => ({ ...d, guestNoShows: noShows.get(rows[i]!.userId ?? "") ?? 0 })),
    };
  });

  // Телефон же жеке келген конокту кол менен кошуу
  app.post<{ Params: { rid: string } }>("/restaurants/:rid/bookings", async (req, reply) => {
    const r = await staffGuard(req, req.params.rid);
    const body = parse(manualBookingSchema, req.body);
    const row = await createBooking(db, { ...body, restaurantId: r.id, userId: null, actorUserId: userId(req) });
    const [dto] = await toBookingDtos(db, [row]);
    return reply.status(201).send(dto);
  });

  app.post<{ Params: { id: string } }>("/bookings/:id/action", async (req) => {
    const { action, reason } = parse(bookingActionSchema, req.body);
    const [b] = await db.select().from(bookings).where(eq(bookings.id, req.params.id));
    if (!b) throw notFound("booking_not_found");
    await staffGuard(req, b.restaurantId);
    const updated = await applyAction(db, b.id, action, "staff", userId(req), reason);
    const [dto] = await toBookingDtos(db, [updated]);
    return dto;
  });

  // Жабык убакыттар (майрам, жеке иш-чара)
  app.get<{ Params: { rid: string } }>("/restaurants/:rid/blackouts", async (req) => {
    const r = await staffGuard(req, req.params.rid);
    const rows = await db
      .select()
      .from(blackouts)
      .where(and(eq(blackouts.restaurantId, r.id), gte(blackouts.endsAt, new Date())))
      .orderBy(asc(blackouts.startsAt));
    return {
      items: rows.map((b) => {
        const s = utcToLocal(b.startsAt, r.utcOffsetMinutes);
        const e = utcToLocal(b.endsAt, r.utcOffsetMinutes);
        return { id: b.id, date: s.date, from: s.time, to: e.time, reason: b.reason };
      }),
    };
  });

  app.post<{ Params: { rid: string } }>("/restaurants/:rid/blackouts", async (req, reply) => {
    const r = await staffGuard(req, req.params.rid);
    const body = parse(blackoutSchema, req.body);
    const [row] = await db
      .insert(blackouts)
      .values({
        restaurantId: r.id,
        startsAt: localToUtc(body.date, body.from, r.utcOffsetMinutes),
        endsAt: localToUtc(body.date, body.to, r.utcOffsetMinutes),
        reason: body.reason ?? null,
      })
      .returning();
    return reply.status(201).send({ id: row!.id });
  });

  app.delete<{ Params: { rid: string; id: string } }>("/restaurants/:rid/blackouts/:id", async (req) => {
    const r = await staffGuard(req, req.params.rid);
    await db.delete(blackouts).where(and(eq(blackouts.id, req.params.id), eq(blackouts.restaurantId, r.id)));
    return { ok: true };
  });

  app.get<{ Params: { rid: string } }>("/restaurants/:rid/tables", async (req) => {
    const r = await staffGuard(req, req.params.rid);
    return { items: await db.select().from(diningTables).where(eq(diningTables.restaurantId, r.id)).orderBy(asc(diningTables.label)) };
  });

  // Статистика: акыркы 30 күн
  app.get<{ Params: { rid: string } }>("/restaurants/:rid/stats", async (req) => {
    const r = await staffGuard(req, req.params.rid);
    const since = addMinutes(new Date(), -30 * 1440);
    const byStatus = await db
      .select({ status: bookings.status, n: sql<number>`count(*)::int`, guests: sql<number>`coalesce(sum(${bookings.partySize}),0)::int` })
      .from(bookings)
      .where(and(eq(bookings.restaurantId, r.id), gte(bookings.startsAt, since)))
      .groupBy(bookings.status);
    const offset = r.utcOffsetMinutes;
    const byHour = await db
      .select({
        hour: sql<number>`extract(hour from ${bookings.startsAt} + make_interval(mins => ${offset}))::int`,
        n: sql<number>`count(*)::int`,
      })
      .from(bookings)
      .where(and(eq(bookings.restaurantId, r.id), gte(bookings.startsAt, since)))
      .groupBy(sql`1`)
      .orderBy(sql`1`);
    const total = byStatus.reduce((a, s) => a + s.n, 0);
    const noShow = byStatus.find((s) => s.status === "no_show")?.n ?? 0;
    const completed = byStatus.find((s) => s.status === "completed")?.n ?? 0;
    return {
      periodDays: 30,
      total,
      guests: byStatus.filter((s) => s.status === "completed").reduce((a, s) => a + s.guests, 0),
      byStatus,
      byHour,
      noShowRate: completed + noShow ? Math.round((noShow / (completed + noShow)) * 100) : 0,
      rating: { avg: Math.round(r.ratingAvg * 10) / 10, count: r.ratingCount },
    };
  });

  // Пикирлер жана аларга жооп берүү
  app.get<{ Params: { rid: string } }>("/restaurants/:rid/reviews", async (req) => {
    const r = await staffGuard(req, req.params.rid);
    const rows = await db
      .select({ rv: reviews, name: users.name })
      .from(reviews)
      .innerJoin(users, eq(users.id, reviews.userId))
      .where(eq(reviews.restaurantId, r.id))
      .orderBy(desc(reviews.createdAt))
      .limit(100);
    return {
      items: rows.map(({ rv, name }) => ({
        id: rv.id,
        author: shortName(name),
        food: rv.food,
        service: rv.service,
        atmosphere: rv.atmosphere,
        value: rv.value,
        overall: rv.overall,
        text: rv.text,
        reply: rv.reply,
        createdAt: rv.createdAt.toISOString(),
      })),
    };
  });

  app.post<{ Params: { id: string } }>("/reviews/:id/reply", async (req) => {
    const { reply } = parse(reviewReplySchema, req.body);
    const [rv] = await db.select().from(reviews).where(eq(reviews.id, req.params.id));
    if (!rv) throw notFound();
    await staffGuard(req, rv.restaurantId);
    await db.update(reviews).set({ reply, repliedAt: new Date() }).where(eq(reviews.id, rv.id));
    return { ok: true };
  });

  app.get<{ Params: { rid: string } }>("/restaurants/:rid/settings", async (req) => {
    const r = await staffGuard(req, req.params.rid);
    const { id, slug, name, autoConfirm, openTime, closeTime, slotMinutes, durationMinutes, minLeadMinutes, maxDaysAhead, description, phone, whatsapp, instagram, images } = r;
    return { id, slug, name, autoConfirm, openTime, closeTime, slotMinutes, durationMinutes, minLeadMinutes, maxDaysAhead, description, phone, whatsapp, instagram, images };
  });

  app.patch<{ Params: { rid: string } }>("/restaurants/:rid/settings", async (req) => {
    const r = await staffGuard(req, req.params.rid);
    const body = parse(settingsSchema, req.body);
    if (!Object.keys(body).length) throw badRequest("empty_update");
    await db.update(restaurants).set(body).where(eq(restaurants.id, r.id));
    return { ok: true };
  });
};
