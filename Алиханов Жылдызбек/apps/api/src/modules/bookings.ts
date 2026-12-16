import type { FastifyPluginAsync } from "fastify";
import { and, desc, eq, isNull } from "drizzle-orm";
import { createBookingSchema } from "@ajybek/shared";
import { bookings, users } from "../db/schema.js";
import { notFound } from "../lib/errors.js";
import { parse, requireAuth, userId } from "../lib/http.js";
import { applyAction, createBooking, toBookingDtos } from "./booking-service.js";

export const bookingRoutes: FastifyPluginAsync = async (app) => {
  const { db } = app.deps;
  app.addHook("preHandler", requireAuth);

  app.post(
    "/",
    { config: { rateLimit: { max: 10, timeWindow: "10 minutes" } } },
    async (req, reply) => {
      const body = parse(createBookingSchema, req.body);
      const uid = userId(req);
      const row = await createBooking(db, { ...body, source: "web", userId: uid, actorUserId: uid });
      // Google менен киргенде телефон жок — биринчи брондогу номерди профилге сактайбыз
      await db
        .update(users)
        .set({ phone: body.guestPhone })
        .where(and(eq(users.id, uid), isNull(users.phone)))
        .catch(() => {}); // номер башка аккаунтта болсо — жөн гана өткөрүп жиберебиз
      const [dto] = await toBookingDtos(db, [row], uid);
      return reply.status(201).send(dto);
    },
  );

  app.get("/mine", async (req) => {
    const uid = userId(req);
    const rows = await db.select().from(bookings).where(eq(bookings.userId, uid)).orderBy(desc(bookings.startsAt)).limit(100);
    return { items: await toBookingDtos(db, rows, uid) };
  });

  app.post<{ Params: { id: string } }>("/:id/cancel", async (req) => {
    const uid = userId(req);
    const [b] = await db
      .select()
      .from(bookings)
      .where(and(eq(bookings.id, req.params.id), eq(bookings.userId, uid)));
    if (!b) throw notFound("booking_not_found");
    const updated = await applyAction(db, b.id, "cancel", "customer", uid);
    const [dto] = await toBookingDtos(db, [updated], uid);
    return dto;
  });
};
