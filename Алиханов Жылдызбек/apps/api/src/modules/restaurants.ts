import type { FastifyPluginAsync } from "fastify";
import { and, arrayContains, asc, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import {
  ACTIVE_BOOKING_STATUSES,
  availabilityQuerySchema,
  restaurantQuerySchema,
  type Category,
  type Feature,
  type RestaurantDetail,
  type RestaurantSummary,
  type ReviewDto,
  type TableZone,
} from "@ajybek/shared";
import type { DB, Tx } from "../db/client.js";
import { blackouts, bookings, diningTables, menuItems, restaurants, reviews, users } from "../db/schema.js";
import { computeSlots } from "../lib/availability.js";
import { badRequest, notFound } from "../lib/errors.js";
import { parse } from "../lib/http.js";
import { addMinutes, isValidCalendarDate, localToUtc } from "../lib/time.js";

type RestaurantRow = typeof restaurants.$inferSelect;

export function toSummary(r: RestaurantRow): RestaurantSummary {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    category: r.category as Category,
    cuisine: r.cuisine,
    district: r.district,
    address: r.address,
    priceLevel: r.priceLevel,
    features: r.features as Feature[],
    images: r.images,
    ratingAvg: Math.round(r.ratingAvg * 10) / 10,
    ratingCount: r.ratingCount,
    openTime: r.openTime,
    closeTime: r.closeTime,
    emoji: r.emoji,
  };
}

/** Бир күндүн бош убакыттары. Бронь түзүүдө транзакциянын ичинде да чакырылат. */
export async function loadDayAvailability(
  db: DB | Tx,
  r: RestaurantRow,
  date: string,
  partySize: number,
  zone: TableZone | undefined,
  now = new Date(),
) {
  if (!isValidCalendarDate(date)) throw badRequest("invalid_date");
  const dayStart = localToUtc(date, "00:00", r.utcOffsetMinutes);
  // Түнкү убакытка чейин иштеген ресторандар үчүн 36 саат терезе
  const windowStart = addMinutes(dayStart, -r.durationMinutes);
  const windowEnd = addMinutes(dayStart, 36 * 60);

  const [tables, busy, blocks] = await Promise.all([
    db.select().from(diningTables).where(eq(diningTables.restaurantId, r.id)),
    db
      .select({ tableId: bookings.tableId, startsAt: bookings.startsAt, endsAt: bookings.endsAt })
      .from(bookings)
      .where(
        and(
          eq(bookings.restaurantId, r.id),
          inArray(bookings.status, [...ACTIVE_BOOKING_STATUSES]),
          lt(bookings.startsAt, windowEnd),
          gte(bookings.endsAt, windowStart),
        ),
      ),
    db
      .select({ startsAt: blackouts.startsAt, endsAt: blackouts.endsAt })
      .from(blackouts)
      .where(and(eq(blackouts.restaurantId, r.id), lt(blackouts.startsAt, windowEnd), gte(blackouts.endsAt, windowStart))),
  ]);

  const tooFar = dayStart > addMinutes(now, r.maxDaysAhead * 24 * 60);
  return computeSlots({
    date,
    partySize,
    zone,
    hours: r,
    tables,
    busy,
    blackouts: tooFar ? [{ startsAt: windowStart, endsAt: windowEnd }] : blocks,
    now,
  });
}

export async function getPublishedRestaurant(db: DB | Tx, idOrSlug: string) {
  const isUuid = /^[0-9a-f-]{36}$/i.test(idOrSlug);
  const [r] = await db
    .select()
    .from(restaurants)
    .where(and(isUuid ? eq(restaurants.id, idOrSlug) : eq(restaurants.slug, idOrSlug), eq(restaurants.isPublished, true)));
  if (!r) throw notFound("restaurant_not_found");
  return r;
}

export const restaurantRoutes: FastifyPluginAsync = async (app) => {
  const { db } = app.deps;

  app.get("/", async (req, reply) => {
    const q = parse(restaurantQuerySchema, req.query);
    const conds = [eq(restaurants.isPublished, true)];
    if (q.category) conds.push(eq(restaurants.category, q.category));
    if (q.priceMax) conds.push(sql`${restaurants.priceLevel} <= ${q.priceMax}`);
    if (q.features?.length) conds.push(arrayContains(restaurants.features, q.features));
    if (q.q) {
      const like = `%${q.q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
      conds.push(
        sql`(${restaurants.name} ilike ${like} or ${restaurants.cuisine} ilike ${like} or ${restaurants.district} ilike ${like})`,
      );
    }
    const order =
      q.sort === "name"
        ? [asc(restaurants.name)]
        : q.sort === "price"
          ? [asc(restaurants.priceLevel), desc(restaurants.ratingAvg)]
          : [desc(restaurants.ratingAvg), desc(restaurants.ratingCount)];
    const rows = await db.select().from(restaurants).where(and(...conds)).orderBy(...order).limit(100);
    reply.header("cache-control", "public, max-age=30");
    return { items: rows.map(toSummary) };
  });

  app.get<{ Params: { slug: string } }>("/:slug", async (req) => {
    const r = await getPublishedRestaurant(db, req.params.slug);
    const [menu, tables, breakdown] = await Promise.all([
      db.select().from(menuItems).where(eq(menuItems.restaurantId, r.id)).orderBy(asc(menuItems.sort), asc(menuItems.name)),
      db.select({ zone: diningTables.zone }).from(diningTables).where(and(eq(diningTables.restaurantId, r.id), eq(diningTables.isActive, true))),
      db
        .select({
          food: sql<number>`coalesce(avg(${reviews.food}),0)::float`,
          service: sql<number>`coalesce(avg(${reviews.service}),0)::float`,
          atmosphere: sql<number>`coalesce(avg(${reviews.atmosphere}),0)::float`,
          value: sql<number>`coalesce(avg(${reviews.value}),0)::float`,
        })
        .from(reviews)
        .where(and(eq(reviews.restaurantId, r.id), eq(reviews.isHidden, false))),
    ]);
    const round = (n: number) => Math.round(n * 10) / 10;
    const b = breakdown[0] ?? { food: 0, service: 0, atmosphere: 0, value: 0 };
    const detail: RestaurantDetail = {
      ...toSummary(r),
      description: r.description,
      phone: r.phone,
      whatsapp: r.whatsapp,
      instagram: r.instagram,
      lat: r.lat,
      lng: r.lng,
      menu: menu.map((m) => ({ id: m.id, category: m.category, name: m.name, price: m.price, description: m.description, image: m.image, isPopular: m.isPopular })),
      zones: [...new Set(tables.map((t) => t.zone))],
      ratingBreakdown: { food: round(b.food), service: round(b.service), atmosphere: round(b.atmosphere), value: round(b.value) },
    };
    return detail;
  });

  app.get<{ Params: { id: string } }>("/:id/availability", async (req) => {
    const q = parse(availabilityQuerySchema, req.query);
    const r = await getPublishedRestaurant(db, req.params.id);
    const slots = await loadDayAvailability(db, r, q.date, q.partySize, q.zone);
    return { date: q.date, slots: slots.map((s) => ({ time: s.time, available: s.available })) };
  });

  app.get<{ Params: { id: string }; Querystring: { cursor?: string } }>("/:id/reviews", async (req) => {
    const r = await getPublishedRestaurant(db, req.params.id);
    const cursor = req.query.cursor ? new Date(req.query.cursor) : null;
    const conds = [eq(reviews.restaurantId, r.id), eq(reviews.isHidden, false)];
    if (cursor && !Number.isNaN(cursor.getTime())) conds.push(lt(reviews.createdAt, cursor));
    const rows = await db
      .select({ rv: reviews, name: users.name })
      .from(reviews)
      .innerJoin(users, eq(users.id, reviews.userId))
      .where(and(...conds))
      .orderBy(desc(reviews.createdAt))
      .limit(20);
    const items: ReviewDto[] = rows.map(({ rv, name }) => ({
      id: rv.id,
      // Купуялык: толук ысым эмес, ысым + фамилиянын биринчи тамгасы
      author: shortName(name),
      food: rv.food,
      service: rv.service,
      atmosphere: rv.atmosphere,
      value: rv.value,
      overall: rv.overall,
      text: rv.text,
      reply: rv.reply,
      createdAt: rv.createdAt.toISOString(),
    }));
    const last = rows.at(-1);
    return { items, nextCursor: rows.length === 20 && last ? last.rv.createdAt.toISOString() : null };
  });
};

export function shortName(name: string | null): string {
  if (!name) return "Конок";
  const [first, second] = name.trim().split(/\s+/);
  return second ? `${first} ${second[0]}.` : (first ?? "Конок");
}
