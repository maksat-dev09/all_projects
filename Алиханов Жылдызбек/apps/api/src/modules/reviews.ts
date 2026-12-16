import type { FastifyPluginAsync } from "fastify";
import { and, eq, sql } from "drizzle-orm";
import { createReviewSchema } from "@ajybek/shared";
import type { DB, Tx } from "../db/client.js";
import { bookings, restaurants, reviews } from "../db/schema.js";
import { conflict, forbidden, notFound } from "../lib/errors.js";
import { parse, requireAuth, userId } from "../lib/http.js";
import { canReview } from "./booking-service.js";

/** Ресторандын орточо баасын кайра эсептөө (жашырылган пикирлерсиз) */
export async function recomputeRating(db: DB | Tx, restaurantId: string) {
  await db
    .update(restaurants)
    .set({
      ratingAvg: sql`coalesce((select avg(${reviews.overall}) from ${reviews} where ${reviews.restaurantId} = ${restaurantId} and ${reviews.isHidden} = false), 0)`,
      ratingCount: sql`(select count(*) from ${reviews} where ${reviews.restaurantId} = ${restaurantId} and ${reviews.isHidden} = false)`,
    })
    .where(eq(restaurants.id, restaurantId));
}

export const reviewRoutes: FastifyPluginAsync = async (app) => {
  const { db } = app.deps;
  app.addHook("preHandler", requireAuth);

  /**
   * Пикирди чындап келген адам гана калтырат: брон "completed" болушу керек,
   * ал ушул колдонуучуга таандык жана бир бронго бир гана пикир.
   */
  app.post("/", { config: { rateLimit: { max: 10, timeWindow: "1 hour" } } }, async (req, reply) => {
    const body = parse(createReviewSchema, req.body);
    const uid = userId(req);
    const created = await db.transaction(async (tx) => {
      const [b] = await tx.select().from(bookings).where(eq(bookings.id, body.bookingId)).for("update");
      if (!b) throw notFound("booking_not_found");
      if (b.userId !== uid) throw forbidden("not_your_booking");
      const [existing] = await tx.select({ id: reviews.id }).from(reviews).where(eq(reviews.bookingId, b.id));
      if (!canReview(b, !!existing)) throw conflict("cannot_review", "Бул бронго пикир калтырууга болбойт");
      const overall = Math.round(((body.food + body.service + body.atmosphere + body.value) / 4) * 10) / 10;
      const [rv] = await tx
        .insert(reviews)
        .values({
          bookingId: b.id,
          restaurantId: b.restaurantId,
          userId: uid,
          food: body.food,
          service: body.service,
          atmosphere: body.atmosphere,
          value: body.value,
          overall,
          text: body.text || null,
        })
        .returning();
      await recomputeRating(tx, b.restaurantId);
      return rv!;
    });
    return reply.status(201).send({ id: created.id, overall: created.overall });
  });

  app.delete<{ Params: { id: string } }>("/:id", async (req) => {
    const uid = userId(req);
    const [rv] = await db.select().from(reviews).where(and(eq(reviews.id, req.params.id), eq(reviews.userId, uid)));
    if (!rv) throw notFound();
    await db.transaction(async (tx) => {
      await tx.delete(reviews).where(eq(reviews.id, rv.id));
      await recomputeRating(tx, rv.restaurantId);
    });
    return { ok: true };
  });
};
