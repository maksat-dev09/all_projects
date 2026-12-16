import { describe, expect, it } from "vitest";
import { dictionaries } from "../i18n/dict";
import { formatDate, priceLevel, waLink } from "./format";

describe("format", () => {
  it("кыргызча дата", () => {
    expect(formatDate("2026-12-12", "ky")).toBe("Иш, 12 дек");
    expect(formatDate("2026-12-13", "ky", { weekday: "long" })).toBe("Жекшемби");
  });
  it("баа деңгээли жана WhatsApp шилтемеси", () => {
    expect(priceLevel(2)).toBe("●●○○");
    expect(waLink("+996 700 600 000", "Салам")).toBe("https://wa.me/996700600000?text=%D0%A1%D0%B0%D0%BB%D0%B0%D0%BC");
  });
  it("бардык тилдерде бардык ачкычтар бар", () => {
    const keys = Object.keys(dictionaries.ky).sort();
    expect(Object.keys(dictionaries.ru).sort()).toEqual(keys);
    expect(Object.keys(dictionaries.en).sort()).toEqual(keys);
  });
});
