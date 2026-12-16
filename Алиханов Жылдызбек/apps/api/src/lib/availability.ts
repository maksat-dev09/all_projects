/**
 * Бош убакыттарды эсептөө — таза функция (базага көз каранды эмес),
 * ошондуктан толук тест менен камсыздалган. Бронь түзүүдө да,
 * бош убакыттарды көрсөтүүдө да ушул эле логика колдонулат.
 */
import type { TableZone } from "@ajybek/shared";
import { addMinutes, formatHHMM, localToUtc, parseHHMM } from "./time.js";

export interface AvailabilityTable {
  id: string;
  seats: number;
  zone: TableZone;
  isActive: boolean;
}

export interface Interval {
  startsAt: Date;
  endsAt: Date;
}

export interface BusyBooking extends Interval {
  tableId: string | null;
}

export interface RestaurantHours {
  openTime: string;
  closeTime: string;
  slotMinutes: number;
  durationMinutes: number;
  utcOffsetMinutes: number;
  minLeadMinutes: number;
}

export interface SlotResult {
  time: string;
  startsAt: Date;
  endsAt: Date;
  available: boolean;
  tableId: string | null;
}

const overlaps = (a: Interval, b: Interval) => a.startsAt < b.endsAt && b.startsAt < a.endsAt;

/**
 * Конок санына ылайыктуу эң кичине бош столду тандайт
 * (2 кишиге 10 орундуу столду бербөө үчүн). Чоң топ үчүн бир стол жетпесе — null.
 */
export function pickTable(
  tables: AvailabilityTable[],
  busy: BusyBooking[],
  interval: Interval,
  partySize: number,
  zone?: TableZone,
): string | null {
  const candidates = tables
    .filter((t) => t.isActive && t.seats >= partySize && (!zone || t.zone === zone))
    // Өтө чоң столду бербейбиз: орун саны конокторго жараша (эң көп 2× же +4)
    .filter((t) => t.seats <= Math.max(partySize * 2, partySize + 4))
    .sort((a, b) => a.seats - b.seats);

  for (const t of candidates) {
    const taken = busy.some((b) => b.tableId === t.id && overlaps(b, interval));
    if (!taken) return t.id;
  }
  return null;
}

export function computeSlots(params: {
  date: string;
  partySize: number;
  zone?: TableZone;
  hours: RestaurantHours;
  tables: AvailabilityTable[];
  busy: BusyBooking[];
  blackouts: Interval[];
  now: Date;
}): SlotResult[] {
  const { date, partySize, zone, hours, tables, busy, blackouts, now } = params;
  const open = parseHHMM(hours.openTime);
  let close = parseHHMM(hours.closeTime);
  if (close <= open) close += 24 * 60; // түн ортосунан кийин жабылат (мис. 02:00)

  const lastStart = close - hours.durationMinutes;
  const earliest = addMinutes(now, hours.minLeadMinutes);
  const dayStartUtc = localToUtc(date, "00:00", hours.utcOffsetMinutes);
  const slots: SlotResult[] = [];

  for (let m = open; m <= lastStart; m += hours.slotMinutes) {
    const startsAt = addMinutes(dayStartUtc, m);
    const endsAt = addMinutes(startsAt, hours.durationMinutes);
    const interval = { startsAt, endsAt };
    let tableId: string | null = null;
    const blocked = startsAt < earliest || blackouts.some((b) => overlaps(b, interval));
    if (!blocked) tableId = pickTable(tables, busy, interval, partySize, zone);
    slots.push({ time: formatHHMM(m), startsAt, endsAt, available: tableId !== null, tableId });
  }
  return slots;
}
