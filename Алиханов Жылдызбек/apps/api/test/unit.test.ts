import { describe, expect, it } from "vitest";
import { normalizeKgPhone } from "@ajybek/shared";
import { computeSlots, pickTable, type AvailabilityTable } from "../src/lib/availability.js";
import { localToUtc, utcToLocal } from "../src/lib/time.js";
import { canReview, nextStatus } from "../src/modules/booking-service.js";

describe("телефон", () => {
  it("ар кандай форматты +996 кылат", () => {
    expect(normalizeKgPhone("0555 12 34 56")).toBe("+996555123456");
    expect(normalizeKgPhone("+996 (700) 11-22-33")).toBe("+996700112233");
    expect(normalizeKgPhone("555123456")).toBe("+996555123456");
    expect(normalizeKgPhone("12345")).toBeNull();
    expect(normalizeKgPhone("+7 777 123 45 67")).toBeNull();
  });
});

describe("убакыт", () => {
  it("Бишкек (+6) ↔ UTC", () => {
    const d = localToUtc("2026-12-24", "19:30", 360);
    expect(d.toISOString()).toBe("2026-12-24T13:30:00.000Z");
    expect(utcToLocal(d, 360)).toEqual({ date: "2026-12-24", time: "19:30" });
  });
});

const tables: AvailabilityTable[] = [
  { id: "t2", seats: 2, zone: "window", isActive: true },
  { id: "t4", seats: 4, zone: "hall", isActive: true },
  { id: "t10", seats: 10, zone: "vip", isActive: true },
  { id: "off", seats: 4, zone: "hall", isActive: false },
];
const hours = { openTime: "10:00", closeTime: "23:00", slotMinutes: 30, durationMinutes: 120, utcOffsetMinutes: 360, minLeadMinutes: 30 };
const now = new Date("2026-12-01T00:00:00Z");

describe("бош убакыт", () => {
  it("эң кичине ылайыктуу столду тандайт, өчүк столду бербейт", () => {
    const i = { startsAt: new Date("2026-12-24T13:00:00Z"), endsAt: new Date("2026-12-24T15:00:00Z") };
    expect(pickTable(tables, [], i, 2)).toBe("t2");
    expect(pickTable(tables, [], i, 3)).toBe("t4");
    expect(pickTable(tables, [{ ...i, tableId: "t2" }], i, 2)).toBe("t4");
    // 2 кишиге 10 орундуу VIP берилбейт
    expect(pickTable(tables, [{ ...i, tableId: "t2" }, { ...i, tableId: "t4" }], i, 2)).toBeNull();
    expect(pickTable(tables, [], i, 2, "vip")).toBeNull();
    expect(pickTable(tables, [], i, 8, "vip")).toBe("t10");
  });

  it("акыркы слот = жабылуу − узактык", () => {
    const slots = computeSlots({ date: "2026-12-24", partySize: 2, hours, tables, busy: [], blackouts: [], now });
    expect(slots[0]!.time).toBe("10:00");
    expect(slots.at(-1)!.time).toBe("21:00");
    expect(slots.every((s) => s.available)).toBe(true);
  });

  it("түн ортосунан кийин жабылган ресторан", () => {
    const slots = computeSlots({ date: "2026-12-24", partySize: 2, hours: { ...hours, openTime: "18:00", closeTime: "02:00" }, tables, busy: [], blackouts: [], now });
    expect(slots.at(-1)!.time).toBe("00:00");
  });

  it("бош эмес стол, жабык убакыт жана өтүп кеткен убакыт эске алынат", () => {
    const busy = [{ tableId: "t2", startsAt: localToUtc("2026-12-24", "19:00", 360), endsAt: localToUtc("2026-12-24", "21:00", 360) }, { tableId: "t4", startsAt: localToUtc("2026-12-24", "19:00", 360), endsAt: localToUtc("2026-12-24", "21:00", 360) }];
    const blackouts = [{ startsAt: localToUtc("2026-12-24", "12:00", 360), endsAt: localToUtc("2026-12-24", "13:00", 360) }];
    const slots = computeSlots({ date: "2026-12-24", partySize: 2, hours, tables, busy, blackouts, now: localToUtc("2026-12-24", "10:10", 360) });
    const at = (t: string) => slots.find((s) => s.time === t)!.available;
    expect(at("10:00")).toBe(false); // өтүп кетти
    expect(at("10:30")).toBe(false); // 30 мүн алдын ала эрежеси
    expect(at("11:00")).toBe(false); // 11:00–13:00 жабык убакытка тийет
    expect(at("13:00")).toBe(true);
    expect(at("17:00")).toBe(true); // 17:00–19:00 — тийбейт
    expect(at("17:30")).toBe(false);
    expect(at("20:30")).toBe(false);
    expect(at("21:00")).toBe(true);
  });
});

describe("статус алмашуу", () => {
  const future = new Date("2030-01-01T00:00:00Z");
  const past = new Date("2020-01-01T00:00:00Z");
  const n = new Date("2026-12-01T00:00:00Z");
  it("уруксат берилген жолдор", () => {
    expect(nextStatus("pending", "confirm", "staff", future, n)).toBe("confirmed");
    expect(nextStatus("pending", "cancel", "customer", future, n)).toBe("cancelled");
    expect(nextStatus("confirmed", "no_show", "staff", past, n)).toBe("no_show");
    expect(nextStatus("confirmed", "complete", "system", past, n)).toBe("completed");
  });
  it("тыюу салынган жолдор", () => {
    expect(() => nextStatus("pending", "confirm", "customer", future, n)).toThrow();
    expect(() => nextStatus("confirmed", "no_show", "staff", future, n)).toThrow();
    expect(() => nextStatus("completed", "cancel", "customer", past, n)).toThrow();
    expect(() => nextStatus("confirmed", "cancel", "customer", past, n)).toThrow();
  });
  it("пикир — completed болгондо гана, бир жолу", () => {
    const endsAt = new Date();
    expect(canReview({ status: "completed", endsAt }, false)).toBe(true);
    expect(canReview({ status: "completed", endsAt }, true)).toBe(false);
    expect(canReview({ status: "confirmed", endsAt }, false)).toBe(false);
  });
});
