/**
 * Убакыт менен иштөө. Ресторандын жергиликтүү убактысы туруктуу UTC жылышы менен
 * сакталат (Бишкек = +6:00, жайкы убакыт жок). Базада бардыгы UTC.
 */

export function parseHHMM(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export function formatHHMM(minutes: number): string {
  const m = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** "2026-12-24" + "19:30" + offset → UTC Date */
export function localToUtc(date: string, time: string, offsetMinutes: number): Date {
  const [y, mo, d] = date.split("-").map(Number);
  const utcMs = Date.UTC(y!, mo! - 1, d!, 0, 0) + (parseHHMM(time) - offsetMinutes) * 60_000;
  return new Date(utcMs);
}

/** UTC Date → { date: "YYYY-MM-DD", time: "HH:MM" } ресторандын убактысында */
export function utcToLocal(at: Date, offsetMinutes: number): { date: string; time: string } {
  const shifted = new Date(at.getTime() + offsetMinutes * 60_000);
  const date = shifted.toISOString().slice(0, 10);
  const time = shifted.toISOString().slice(11, 16);
  return { date, time };
}

export function addMinutes(d: Date, minutes: number): Date {
  return new Date(d.getTime() + minutes * 60_000);
}

export function isValidCalendarDate(date: string): boolean {
  const d = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === date;
}
