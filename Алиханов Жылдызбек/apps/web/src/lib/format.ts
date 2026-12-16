import type { Locale } from "@ajybek/shared/constants";
import { intlLocale } from "../i18n";

/** Бишкек убактысы боюнча бүгүнкү дата (колдонуучунун телефонунун убакыт алкагына карабай) */
export function todayBishkek(offsetDays = 0): string {
  const d = new Date(Date.now() + 6 * 3600_000 + offsetDays * 86_400_000);
  return d.toISOString().slice(0, 10);
}

// Браузерлердин көбүндө кыргызча (ky) күн/ай аттары толук эмес — өзүбүз беребиз
const KY_WD_SHORT = ["Жк", "Дш", "Шш", "Шр", "Бш", "Жм", "Иш"];
const KY_WD_LONG = ["Жекшемби", "Дүйшөмбү", "Шейшемби", "Шаршемби", "Бейшемби", "Жума", "Ишемби"];
const KY_MON_SHORT = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];

export function formatDate(
  date: string,
  locale: Locale,
  opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" },
) {
  const d = new Date(`${date}T00:00:00Z`);
  if (locale === "ky") {
    const parts: string[] = [];
    if (opts.weekday) parts.push((opts.weekday === "long" ? KY_WD_LONG : KY_WD_SHORT)[d.getUTCDay()]!);
    const dm = [opts.day ? String(d.getUTCDate()) : "", opts.month ? KY_MON_SHORT[d.getUTCMonth()]! : ""].filter(Boolean).join(" ");
    if (dm) parts.push(dm);
    if (opts.year) parts.push(String(d.getUTCFullYear()));
    return parts.join(", ");
  }
  return new Intl.DateTimeFormat(intlLocale(locale), { ...opts, timeZone: "UTC" }).format(d);
}

export const formatPrice = (n: number) => new Intl.NumberFormat("ru-RU").format(n);

/** Баа деңгээли: 1–4 → "●●○○" */
export const priceLevel = (n: number) => "●".repeat(n) + "○".repeat(Math.max(0, 4 - n));

export function waLink(phone: string, text: string) {
  return `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}

/** Ресторан азыр (Бишкек убактысы боюнча) ачыкпы. Түн ортосунан кийин жабылгандарды да эсептейт. */
export function isOpenNow(open: string, close: string, now = new Date()): boolean {
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const bishkek = new Date(now.getTime() + 6 * 3600_000);
  const cur = bishkek.getUTCHours() * 60 + bishkek.getUTCMinutes();
  const o = toMin(open);
  const c = toMin(close);
  return c > o ? cur >= o && cur < c : cur >= o || cur < c;
}
