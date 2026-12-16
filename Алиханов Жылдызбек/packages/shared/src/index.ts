/**
 * Фронт менен бэкенддин ортосундагы жалпы "келишим" (contract).
 * Бардык киргизилген маалымат ушул zod-схемалар менен бэкендде текшерилет.
 */
import { z } from "zod";
import {
  CATEGORIES,
  FEATURES,
  LOCALES,
  MAX_PARTY_SIZE,
  OCCASIONS,
  TABLE_ZONES,
  normalizeKgPhone,
} from "./constants";

export * from "./constants";

export const phoneSchema = z
  .string()
  .trim()
  .min(9)
  .max(20)
  .transform((v, ctx) => {
    const n = normalizeKgPhone(v);
    if (!n) {
      ctx.addIssue({ code: "custom", message: "invalid_phone" });
      return z.NEVER;
    }
    return n;
  });

export const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "invalid_date");
export const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "invalid_time");
export const slugSchema = z.string().regex(/^[a-z0-9-]{2,60}$/);

// ---------- Auth ----------
/** Логин: телефон (+996...) же email. Кайсы экенин өзү аныктайт. */
export const loginIdSchema = z
  .string()
  .trim()
  .min(3)
  .max(120)
  .transform((v, ctx) => {
    if (v.includes("@")) {
      const email = v.toLowerCase();
      if (!z.email().safeParse(email).success) {
        ctx.addIssue({ code: "custom", message: "invalid_email" });
        return z.NEVER;
      }
      return { kind: "email" as const, value: email };
    }
    const phone = normalizeKgPhone(v);
    if (!phone) {
      ctx.addIssue({ code: "custom", message: "invalid_login" });
      return z.NEVER;
    }
    return { kind: "phone" as const, value: phone };
  });

export const passwordSchema = z.string().min(6, "password_too_short").max(100);

export const registerSchema = z.object({
  name: z.string().trim().min(1).max(60),
  login: loginIdSchema,
  password: passwordSchema,
});
export const loginSchema = z.object({ login: loginIdSchema, password: z.string().min(1).max(100) });
export const googleAuthSchema = z.object({ credential: z.string().min(20).max(4096) });
export const refreshSchema = z.object({ refreshToken: z.string().min(20).max(200) });

// ---------- Ресторандар ----------
export const restaurantQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  category: z.enum(CATEGORIES).optional(),
  features: z
    .union([z.array(z.enum(FEATURES)), z.enum(FEATURES)])
    .optional()
    .transform((v) => (v === undefined ? undefined : Array.isArray(v) ? v : [v])),
  priceMax: z.coerce.number().int().min(1).max(4).optional(),
  sort: z.enum(["rating", "name", "price"]).default("rating"),
});

export const availabilityQuerySchema = z.object({
  date: dateSchema,
  partySize: z.coerce.number().int().min(1).max(MAX_PARTY_SIZE),
  zone: z.enum(TABLE_ZONES).optional(),
});

// ---------- Брондор ----------
export const createBookingSchema = z.object({
  restaurantId: z.uuid(),
  date: dateSchema,
  time: timeSchema,
  partySize: z.number().int().min(1).max(MAX_PARTY_SIZE),
  zone: z.enum(TABLE_ZONES).optional(),
  guestName: z.string().trim().min(1).max(60),
  guestPhone: phoneSchema,
  occasion: z.enum(OCCASIONS).optional(),
  comment: z.string().trim().max(500).optional(),
});
export type CreateBookingInput = z.input<typeof createBookingSchema>;

export const manualBookingSchema = createBookingSchema
  .omit({ restaurantId: true })
  .extend({ source: z.enum(["phone", "walk_in"]).default("phone"), tableId: z.uuid().optional() });

export const bookingActionSchema = z.object({
  action: z.enum(["confirm", "reject", "complete", "no_show", "cancel"]),
  reason: z.string().trim().max(200).optional(),
});

export const blackoutSchema = z
  .object({
    date: dateSchema,
    from: timeSchema.default("00:00"),
    to: timeSchema.default("23:59"),
    reason: z.string().trim().max(120).optional(),
  })
  .refine((v) => v.from < v.to, { message: "invalid_range" });

// ---------- Пикирлер ----------
const score = z.number().int().min(1).max(5);
export const createReviewSchema = z.object({
  bookingId: z.uuid(),
  food: score,
  service: score,
  atmosphere: score,
  value: score,
  text: z.string().trim().max(1500).optional(),
});
export const reviewReplySchema = z.object({ reply: z.string().trim().min(1).max(1000) });

export const profileUpdateSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  locale: z.enum(LOCALES).optional(),
});

