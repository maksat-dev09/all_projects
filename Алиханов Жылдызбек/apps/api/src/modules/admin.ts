/** Платформанын администратору (superadmin): ресторан кошуу, кызматкер дайындоо, пикир модерациясы */
import type { FastifyPluginAsync } from "fastify";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { CATEGORIES, FEATURES, TABLE_ZONES, passwordSchema, phoneSchema, slugSchema, timeSchema } from "@ajybek/shared";
import { hashPassword } from "../lib/password.js";
import { auditLogs, diningTables, menuItems, restaurantStaff, restaurants, reviews, users } from "../db/schema.js";
import { notFound } from "../lib/errors.js";
import { parse, requireSuperadmin, userId } from "../lib/http.js";
import { toSummary } from "./restaurants.js";
import { recomputeRating } from "./reviews.js";

const restaurantSchema = z.object({
  slug: slugSchema,
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(2000).default(""),
  category: z.enum(CATEGORIES),
  cuisine: z.string().trim().max(80).default(""),
  district: z.string().trim().max(80).default(""),
  address: z.string().trim().max(200).default(""),
  lat: z.number().min(-90).max(90).nullable().default(null),
  lng: z.number().min(-180).max(180).nullable().default(null),
  phone: z.string().trim().min(5).max(20),
  whatsapp: z.string().trim().max(20).nullable().default(null),
  instagram: z.string().trim().max(60).nullable().default(null),
  emoji: z.string().max(8).default("🍽️"),
  priceLevel: z.number().int().min(1).max(4).default(2),
  features: z.array(z.enum(FEATURES)).default([]),
  images: z.array(z.url()).max(12).default([]),
  openTime: timeSchema.default("10:00"),
  closeTime: timeSchema.default("23:00"),
  isPublished: z.boolean().default(false),
  tables: z
    .array(z.object({ label: z.string().min(1).max(30), seats: z.number().int().min(1).max(40), zone: z.enum(TABLE_ZONES) }))
    .max(200)
    .default([]),
  menu: z
    .array(z.object({ category: z.string().max(60), name: z.string().max(120), price: z.number().int().min(0), description: z.string().max(300).optional(), image: z.url().max(500).optional(), isPopular: z.boolean().optional() }))
    .max(500)
    .default([]),
});

export const adminRoutes: FastifyPluginAsync = async (app) => {
  const { db } = app.deps;
  app.addHook("preHandler", requireSuperadmin);

  app.post("/restaurants", async (req, reply) => {
    const { tables, menu, ...data } = parse(restaurantSchema, req.body);
    const r = await db.transaction(async (tx) => {
      const [r] = await tx.insert(restaurants).values(data).returning();
      if (tables.length) await tx.insert(diningTables).values(tables.map((t) => ({ ...t, restaurantId: r!.id })));
      if (menu.length) await tx.insert(menuItems).values(menu.map((m, i) => ({ ...m, sort: i, restaurantId: r!.id })));
      await tx.insert(auditLogs).values({ actorUserId: userId(req), action: "restaurant.create", entity: "restaurant", entityId: r!.id });
      return r!;
    });
    return reply.status(201).send(toSummary(r));
  });

  app.patch<{ Params: { id: string } }>("/restaurants/:id/publish", async (req) => {
    const { isPublished } = parse(z.object({ isPublished: z.boolean() }), req.body);
    const [r] = await db.update(restaurants).set({ isPublished }).where(eq(restaurants.id, req.params.id)).returning();
    if (!r) throw notFound();
    return toSummary(r);
  });

  /** Кызматкерди телефон номери боюнча кошуу (колдонуучу жок болсо — түзүлөт) */
  app.post<{ Params: { id: string } }>("/restaurants/:id/staff", async (req) => {
    const body = parse(
      z.object({ phone: phoneSchema, role: z.enum(["owner", "manager"]).default("manager"), password: passwordSchema.optional() }),
      req.body,
    );
    let [u] = await db.select().from(users).where(eq(users.phone, body.phone));
    // Кызматкердин баштапкы паролун админ берет (ал кийин өзү алмаштырат)
    const passwordHash = body.password ? await hashPassword(body.password) : undefined;
    if (!u) u = (await db.insert(users).values({ phone: body.phone, passwordHash }).returning())[0];
    else if (passwordHash && !u.passwordHash) await db.update(users).set({ passwordHash }).where(eq(users.id, u.id));
    await db
      .insert(restaurantStaff)
      .values({ restaurantId: req.params.id, userId: u!.id, role: body.role })
      .onConflictDoUpdate({ target: [restaurantStaff.restaurantId, restaurantStaff.userId], set: { role: body.role } });
    await db.insert(auditLogs).values({ actorUserId: userId(req), action: "staff.add", entity: "restaurant", entityId: req.params.id, meta: { userId: u!.id } });
    return { ok: true, userId: u!.id };
  });

  app.post<{ Params: { id: string } }>("/reviews/:id/hide", async (req) => {
    const { hidden } = parse(z.object({ hidden: z.boolean() }), req.body);
    const [rv] = await db.update(reviews).set({ isHidden: hidden }).where(eq(reviews.id, req.params.id)).returning();
    if (!rv) throw notFound();
    await recomputeRating(db, rv.restaurantId);
    await db.insert(auditLogs).values({ actorUserId: userId(req), action: hidden ? "review.hide" : "review.unhide", entity: "review", entityId: rv.id });
    return { ok: true };
  });
};
