import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import {
  BOOKING_SOURCES,
  BOOKING_STATUSES,
  CATEGORIES,
  LOCALES,
  OCCASIONS,
  TABLE_ZONES,
} from "@ajybek/shared";

export const userRole = pgEnum("user_role", ["customer", "superadmin"]);
export const staffRole = pgEnum("staff_role", ["owner", "manager"]);
export const bookingStatus = pgEnum("booking_status", BOOKING_STATUSES);
export const bookingSource = pgEnum("booking_source", BOOKING_SOURCES);
export const occasion = pgEnum("occasion", OCCASIONS);
export const tableZone = pgEnum("table_zone", TABLE_ZONES);
export const category = pgEnum("category", CATEGORIES);
export const locale = pgEnum("locale", LOCALES);
export const notificationStatus = pgEnum("notification_status", ["pending", "sent", "failed"]);

const ts = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = ts("created_at").notNull().defaultNow();

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    phone: text("phone"),
    telegramId: bigint("telegram_id", { mode: "number" }),
    email: text("email"),
    passwordHash: text("password_hash"),
    googleSub: text("google_sub"),
    name: text("name"),
    locale: locale("locale").notNull().default("ky"),
    role: userRole("role").notNull().default("customer"),
    noShowCount: integer("no_show_count").notNull().default(0),
    createdAt,
  },
  (t) => [
    uniqueIndex("users_phone_uq").on(t.phone),
    uniqueIndex("users_tg_uq").on(t.telegramId),
    uniqueIndex("users_email_uq").on(t.email),
    uniqueIndex("users_google_uq").on(t.googleSub),
  ],
);

export const otpCodes = pgTable(
  "otp_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    phone: text("phone").notNull(),
    codeHash: text("code_hash").notNull(),
    attempts: smallint("attempts").notNull().default(0),
    expiresAt: ts("expires_at").notNull(),
    consumedAt: ts("consumed_at"),
    createdAt,
  },
  (t) => [index("otp_phone_idx").on(t.phone, t.createdAt)],
);

export const refreshTokens = pgTable(
  "refresh_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: ts("expires_at").notNull(),
    revokedAt: ts("revoked_at"),
    createdAt,
  },
  (t) => [uniqueIndex("refresh_hash_uq").on(t.tokenHash)],
);

/** Telegram ботко аккаунтту туташтыруу үчүн бир жолку кыска токен (10 мүн) */
export const linkTokens = pgTable(
  "link_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: ts("expires_at").notNull(),
    usedAt: ts("used_at"),
    createdAt,
  },
  (t) => [uniqueIndex("link_tokens_hash_uq").on(t.tokenHash)],
);

export const restaurants = pgTable(
  "restaurants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    category: category("category").notNull(),
    cuisine: text("cuisine").notNull().default(""),
    district: text("district").notNull().default(""),
    address: text("address").notNull().default(""),
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
    phone: text("phone").notNull(),
    whatsapp: text("whatsapp"),
    instagram: text("instagram"),
    emoji: text("emoji").notNull().default("🍽️"),
    priceLevel: smallint("price_level").notNull().default(2),
    features: text("features").array().notNull().default(sql`'{}'::text[]`),
    images: text("images").array().notNull().default(sql`'{}'::text[]`),
    openTime: text("open_time").notNull().default("10:00"),
    closeTime: text("close_time").notNull().default("23:00"),
    slotMinutes: smallint("slot_minutes").notNull().default(30),
    durationMinutes: smallint("duration_minutes").notNull().default(120),
    /** Канча күн алдын бронь кылууга болот */
    maxDaysAhead: smallint("max_days_ahead").notNull().default(30),
    /** Бронь эң аз дегенде канча мүнөт алдын кылынат */
    minLeadMinutes: smallint("min_lead_minutes").notNull().default(30),
    utcOffsetMinutes: smallint("utc_offset_minutes").notNull().default(360),
    autoConfirm: boolean("auto_confirm").notNull().default(false),
    isPublished: boolean("is_published").notNull().default(true),
    ratingAvg: real("rating_avg").notNull().default(0),
    ratingCount: integer("rating_count").notNull().default(0),
    createdAt,
  },
  (t) => [
    uniqueIndex("restaurants_slug_uq").on(t.slug),
    check("price_level_range", sql`${t.priceLevel} between 1 and 4`),
  ],
);

export const restaurantStaff = pgTable(
  "restaurant_staff",
  {
    restaurantId: uuid("restaurant_id")
      .notNull()
      .references(() => restaurants.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: staffRole("role").notNull().default("manager"),
    createdAt,
  },
  (t) => [primaryKey({ columns: [t.restaurantId, t.userId] })],
);

export const diningTables = pgTable(
  "dining_tables",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    restaurantId: uuid("restaurant_id")
      .notNull()
      .references(() => restaurants.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    seats: smallint("seats").notNull(),
    zone: tableZone("zone").notNull().default("hall"),
    isActive: boolean("is_active").notNull().default(true),
  },
  (t) => [index("tables_restaurant_idx").on(t.restaurantId), check("seats_pos", sql`${t.seats} > 0`)],
);

export const menuItems = pgTable(
  "menu_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    restaurantId: uuid("restaurant_id")
      .notNull()
      .references(() => restaurants.id, { onDelete: "cascade" }),
    category: text("category").notNull(),
    name: text("name").notNull(),
    price: integer("price").notNull(),
    description: text("description"),
    image: text("image"),
    isPopular: boolean("is_popular").notNull().default(false),
    sort: smallint("sort").notNull().default(0),
  },
  (t) => [index("menu_restaurant_idx").on(t.restaurantId)],
);

export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull(),
    restaurantId: uuid("restaurant_id")
      .notNull()
      .references(() => restaurants.id, { onDelete: "cascade" }),
    tableId: uuid("table_id").references(() => diningTables.id, { onDelete: "set null" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    guestName: text("guest_name").notNull(),
    guestPhone: text("guest_phone").notNull(),
    partySize: smallint("party_size").notNull(),
    startsAt: ts("starts_at").notNull(),
    endsAt: ts("ends_at").notNull(),
    status: bookingStatus("status").notNull().default("pending"),
    source: bookingSource("source").notNull().default("web"),
    occasion: occasion("occasion"),
    comment: text("comment"),
    statusReason: text("status_reason"),
    reminderSentAt: ts("reminder_sent_at"),
    createdAt,
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("bookings_code_uq").on(t.code),
    index("bookings_restaurant_time_idx").on(t.restaurantId, t.startsAt),
    index("bookings_user_idx").on(t.userId, t.startsAt),
    index("bookings_status_time_idx").on(t.status, t.startsAt),
    check("party_pos", sql`${t.partySize} > 0`),
    check("time_order", sql`${t.endsAt} > ${t.startsAt}`),
  ],
);

export const blackouts = pgTable(
  "blackouts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    restaurantId: uuid("restaurant_id")
      .notNull()
      .references(() => restaurants.id, { onDelete: "cascade" }),
    startsAt: ts("starts_at").notNull(),
    endsAt: ts("ends_at").notNull(),
    reason: text("reason"),
    createdAt,
  },
  (t) => [index("blackouts_restaurant_idx").on(t.restaurantId, t.startsAt)],
);

export const reviews = pgTable(
  "reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bookingId: uuid("booking_id")
      .notNull()
      .references(() => bookings.id, { onDelete: "cascade" }),
    restaurantId: uuid("restaurant_id")
      .notNull()
      .references(() => restaurants.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    food: smallint("food").notNull(),
    service: smallint("service").notNull(),
    atmosphere: smallint("atmosphere").notNull(),
    value: smallint("value").notNull(),
    overall: real("overall").notNull(),
    text: text("text"),
    reply: text("reply"),
    repliedAt: ts("replied_at"),
    isHidden: boolean("is_hidden").notNull().default(false),
    createdAt,
  },
  (t) => [
    uniqueIndex("reviews_booking_uq").on(t.bookingId),
    index("reviews_restaurant_idx").on(t.restaurantId, t.createdAt),
  ],
);

export const favorites = pgTable(
  "favorites",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    restaurantId: uuid("restaurant_id")
      .notNull()
      .references(() => restaurants.id, { onDelete: "cascade" }),
    createdAt,
  },
  (t) => [primaryKey({ columns: [t.userId, t.restaurantId] })],
);

/** Outbox: билдирмелер адегенде базага жазылат, анан worker жөнөтөт (жоголбойт). */
export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    chatId: bigint("chat_id", { mode: "number" }).notNull(),
    kind: text("kind").notNull(),
    payload: jsonb("payload").notNull(),
    status: notificationStatus("status").notNull().default("pending"),
    attempts: smallint("attempts").notNull().default(0),
    lastError: text("last_error"),
    sendAfter: ts("send_after").notNull().defaultNow(),
    sentAt: ts("sent_at"),
    createdAt,
  },
  (t) => [index("notifications_pending_idx").on(t.status, t.sendAfter)],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    meta: jsonb("meta"),
    createdAt,
  },
  (t) => [index("audit_entity_idx").on(t.entity, t.entityId)],
);
