import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Locale } from "@ajybek/shared/constants";
import { dictionaries, type DictKey } from "./dict";

export type { DictKey };

interface I18n {
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: (key: DictKey, vars?: Record<string, string | number>) => string;
}

const Ctx = createContext<I18n | null>(null);
const STORAGE_KEY = "ajybek.locale";

function detect(): Locale {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "ky" || saved === "ru" || saved === "en") return saved;
  } catch {
    /* storage жок болушу мүмкүн */
  }
  const nav = navigator.language.slice(0, 2);
  return nav === "ru" ? "ru" : nav === "en" ? "en" : "ky";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(detect);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    try {
      localStorage.setItem(STORAGE_KEY, l);
    } catch {
      /* ignore */
    }
  }, []);

  const t = useCallback(
    (key: DictKey, vars?: Record<string, string | number>) => {
      let s: string = dictionaries[locale][key] ?? dictionaries.ky[key] ?? key;
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
      return s;
    },
    [locale],
  );

  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const v = useContext(Ctx);
  if (!v) throw new Error("I18nProvider жок");
  return v;
}

export const intlLocale = (l: Locale) => (l === "ky" ? "ky-KG" : l === "ru" ? "ru-RU" : "en-GB");
