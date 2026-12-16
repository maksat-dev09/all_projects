import type { FastifyPluginAsync } from "fastify";
import { and, desc, eq } from "drizzle-orm";
import { profileUpdateSchema } from "@ajybek/shared";
import { favorites, restaurants, users } from "../db/schema.js";
import { parse, requireAuth, userId } from "../lib/http.js";
import { getPublishedRestaurant, toSummary } from "./restaurants.js";
import { getMe } from "./users.js";

export const meRoutes: FastifyPluginAsync = async (app) => {
  const { db } = app.deps;
  app.addHook("preHandler", requireAuth);

  app.get("/", async (req) => getMe(db, userId(req)));

  app.patch("/", async (req) => {
    const body = parse(profileUpdateSchema, req.body);
    if (Object.keys(body).length) await db.update(users).set(body).where(eq(users.id, userId(req)));
    return getMe(db, userId(req));
  });

  // Сүйүктүүлөр
  app.get("/favorites", async (req) => {
    const rows = await db
      .select({ r: restaurants })
      .from(favorites)
      .innerJoin(restaurants, eq(restaurants.id, favorites.restaurantId))
      .where(eq(favorites.userId, userId(req)))
      .orderBy(desc(favorites.createdAt));
    return { items: rows.map((x) => toSummary(x.r)) };
  });

  app.put<{ Params: { restaurantId: string } }>("/favorites/:restaurantId", async (req) => {
    const r = await getPublishedRestaurant(db, req.params.restaurantId);
    await db.insert(favorites).values({ userId: userId(req), restaurantId: r.id }).onConflictDoNothing();
    return { ok: true };
  });

  app.delete<{ Params: { restaurantId: string } }>("/favorites/:restaurantId", async (req) => {
    await db
      .delete(favorites)
      .where(and(eq(favorites.userId, userId(req)), eq(favorites.restaurantId, req.params.restaurantId)));
    return { ok: true };
  });

  /** Аккаунтту жана жеке маалыматты өчүрүү (GDPR стилиндеги "унутулуу укугу") */
  app.delete("/", async (req) => {
    await db.delete(users).where(eq(users.id, userId(req)));
    return { ok: true };
  });
};
