/**
 * Zod'ко көз каранды эмес константалар жана типтер.
 * Фронт ушул файлды импорттойт — браузерге zod кошулбайт (бандл кичине).
 */
// ---------- Энумдар ----------
export const BOOKING_STATUSES = [
  "pending",
  "confirmed",
  "rejected",
  "cancelled",
  "completed",
  "no_show",
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/** Столду ээлеп турган статустар (убакыт бош эмес деп эсептелет) */
export const ACTIVE_BOOKING_STATUSES: readonly BookingStatus[] = ["pending", "confirmed"];

export const BOOKING_SOURCES = ["web", "telegram", "phone", "walk_in"] as const;
export type BookingSource = (typeof BOOKING_SOURCES)[number];

export const OCCASIONS = ["birthday", "anniversary", "business", "date", "banquet", "other"] as const;
export type Occasion = (typeof OCCASIONS)[number];

export const TABLE_ZONES = ["hall", "window", "terrace", "vip"] as const;
export type TableZone = (typeof TABLE_ZONES)[number];

export const CATEGORIES = ["national", "european", "asian", "cafe", "fastfood", "coffee", "lounge"] as const;
export type Category = (typeof CATEGORIES)[number];

export const FEATURES = [
  "halal",
  "kids",
  "terrace",
  "wifi",
  "live_music",
  "parking",
  "vip_room",
  "card_payment",
] as const;
export type Feature = (typeof FEATURES)[number];

export const LOCALES = ["ky", "ru", "en"] as const;
export type Locale = (typeof LOCALES)[number];

export const MAX_PARTY_SIZE = 30;

// ---------- Телефон ----------
/**
 * Кыргызстандын номерин +996XXXXXXXXX форматына келтирет.
 * "0555 12 34 56", "555123456", "+996 555 123 456" → "+996555123456"
 */
export function normalizeKgPhone(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  let local: string | null = null;
  if (digits.length === 12 && digits.startsWith("996")) local = digits.slice(3);
  else if (digits.length === 10 && digits.startsWith("0")) local = digits.slice(1);
  else if (digits.length === 9) local = digits;
  if (!local || !/^[2-9]\d{8}$/.test(local)) return null;
  return `+996${local}`;
}

// ---------- API жооп типтери ----------
export interface RestaurantSummary {
  id: string;
  slug: string;
  name: string;
  category: Category;
  cuisine: string;
  district: string;
  address: string;
  priceLevel: number;
  features: Feature[];
  images: string[];
  ratingAvg: number;
  ratingCount: number;
  openTime: string;
  closeTime: string;
  emoji: string;
}

export interface RestaurantDetail extends RestaurantSummary {
  description: string;
  phone: string;
  whatsapp: string | null;
  instagram: string | null;
  lat: number | null;
  lng: number | null;
  menu: { id: string; category: string; name: string; price: number; description: string | null; image: string | null; isPopular: boolean }[];
  zones: TableZone[];
  ratingBreakdown: { food: number; service: number; atmosphere: number; value: number };
}

export interface Slot {
  time: string;
  available: boolean;
}

export interface BookingDto {
  id: string;
  code: string;
  restaurant: { id: string; slug: string; name: string; phone: string; whatsapp: string | null };
  date: string;
  time: string;
  partySize: number;
  status: BookingStatus;
  source: BookingSource;
  guestName: string;
  guestPhone: string;
  occasion: Occasion | null;
  comment: string | null;
  table: { id: string; label: string; zone: TableZone } | null;
  canReview: boolean;
  createdAt: string;
}

export interface ReviewDto {
  id: string;
  author: string;
  food: number;
  service: number;
  atmosphere: number;
  value: number;
  overall: number;
  text: string | null;
  reply: string | null;
  createdAt: string;
}

export interface MeDto {
  id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  hasPassword: boolean;
  locale: Locale;
  role: "customer" | "superadmin";
  restaurants: { id: string; slug: string; name: string; role: "owner" | "manager" }[];
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  user: MeDto;
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}
