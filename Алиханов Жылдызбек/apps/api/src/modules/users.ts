import { and, eq, gt, isNull } from "drizzle-orm";
import type { MeDto } from "@ajybek/shared";
import type { DB } from "../db/client.js";
import { refreshTokens, restaurantStaff, restaurants, users } from "../db/schema.js";
import { unauthorized } from "../lib/errors.js";
import { addMinutes } from "../lib/time.js";
import { generateToken, sha256, signAccessToken } from "../lib/security.js";

/** Сессия 60 күн эсте калат; ар бир колдонууда узарат (rotation) */
const REFRESH_TTL_DAYS = 60;

export async function getMe(db: DB, id: string): Promise<MeDto> {
  const [u] = await db.select().from(users).where(eq(users.id, id));
  if (!u) throw unauthorized();
  const staff = await db
    .select({ id: restaurants.id, slug: restaurants.slug, name: restaurants.name, role: restaurantStaff.role })
    .from(restaurantStaff)
    .innerJoin(restaurants, eq(restaurants.id, restaurantStaff.restaurantId))
    .where(eq(restaurantStaff.userId, id));
  return {
    id: u.id,
    name: u.name,
    phone: u.phone,
    email: u.email,
    hasPassword: u.passwordHash !== null,
    locale: u.locale,
    role: u.role,
    restaurants: staff,
  };
}

export async function issueTokens(db: DB, jwtSecret: string, userId: string) {
  const me = await getMe(db, userId);
  const accessToken = await signAccessToken(jwtSecret, { sub: me.id, role: me.role });
  const refreshToken = generateToken();
  await db.insert(refreshTokens).values({
    userId: me.id,
    tokenHash: sha256(refreshToken),
    expiresAt: addMinutes(new Date(), REFRESH_TTL_DAYS * 24 * 60),
  });
  return { accessToken, refreshToken, user: me };
}

/** Refresh токенди алмаштыруу (rotation): эскиси дароо жокко чыгарылат */
export async function rotateRefresh(db: DB, jwtSecret: string, token: string) {
  const hash = sha256(token);
  const [row] = await db
    .update(refreshTokens)
    .set({ revokedAt: new Date() })
    .where(
      and(eq(refreshTokens.tokenHash, hash), isNull(refreshTokens.revokedAt), gt(refreshTokens.expiresAt, new Date())),
    )
    .returning({ userId: refreshTokens.userId });
  if (!row) throw unauthorized("invalid_refresh");
  return issueTokens(db, jwtSecret, row.userId);
}

export async function revokeRefresh(db: DB, token: string) {
  await db.update(refreshTokens).set({ revokedAt: new Date() }).where(eq(refreshTokens.tokenHash, sha256(token)));
}
