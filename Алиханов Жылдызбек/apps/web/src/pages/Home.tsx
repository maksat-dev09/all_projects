import { useDeferredValue, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Search, SlidersHorizontal, UtensilsCrossed } from "lucide-react";
import { CATEGORIES, FEATURES } from "@ajybek/shared/constants";
import { useRestaurants } from "../api/hooks";
import { useI18n } from "../i18n";
import { RestaurantCard } from "../components/RestaurantCard";
import { Empty, ErrorState, SkeletonCards } from "../components/ui";
import { LogoFull } from "../components/Logo";
import { ContactSection } from "../components/Contacts";

const CAT_EMOJI: Record<string, string> = {
  national: "🥘", european: "🍝", asian: "🍣", cafe: "🥐", fastfood: "🍔", coffee: "☕", lounge: "🌙",
};

export function Home() {
  const { t } = useI18n();
  // Чыпкалар URL'де сакталат — шилтеме менен бөлүшсө болот
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [showFilters, setShowFilters] = useState(false);
  const category = params.get("category") ?? undefined;
  const features = params.getAll("features");
  const sort = params.get("sort") ?? "rating";
  const deferredQ = useDeferredValue(q.trim());

  const update = (fn: (p: URLSearchParams) => void) => {
    const p = new URLSearchParams(params);
    fn(p);
    setParams(p, { replace: true });
  };

  const { data, isLoading, isError, refetch, isFetching } = useRestaurants({ q: deferredQ || undefined, category, features, sort });

  return (
    <>
      <div className="hero-wrap">
      <section className="hero">
        <div className="hero-logo-mobile"><LogoFull width={250} float /></div>
        <span className="hero-badge"><span className="pulse" aria-hidden /> {t("home.badge")}</span>
        <h1>
          {t("home.titleA")}
          <span className="grad-text">{t("home.titleB")}</span>
          {t("home.titleC")}
        </h1>
        <p className="lead">{t("home.subtitle")}</p>
        <div className="stats" aria-hidden>
          <div><strong className="grad-text">{data?.items.length ?? "…"}</strong><span>{t("home.statPlaces")}</span></div>
          <div><strong className="grad-text">10</strong><span>{t("home.statSec")}</span></div>
          <div><strong className="grad-text">0 сом</strong><span>{t("home.statFree")}</span></div>
        </div>
        <div className="search">
          <Search size={20} aria-hidden />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("home.search")}
            aria-label={t("home.search")}
            maxLength={80}
          />
          <button
            className={`icon-btn ${features.length ? "dot" : ""}`}
            aria-expanded={showFilters}
            aria-label={t("home.filters")}
            onClick={() => setShowFilters((v) => !v)}
          >
            <SlidersHorizontal size={20} />
          </button>
        </div>
      </section>
      <div className="hero-art" aria-hidden>
        <div className="hero-ring" />
        <LogoFull width={460} float />
      </div>
      </div>

      <div className="chips scroll" role="tablist" aria-label="Категория">
        <button role="tab" aria-selected={!category} className={`chip ${!category ? "active" : ""}`} onClick={() => update((p) => p.delete("category"))}>
          {t("home.all")}
        </button>
        {CATEGORIES.map((c) => (
          <button
            key={c}
            role="tab"
            aria-selected={category === c}
            className={`chip ${category === c ? "active" : ""}`}
            onClick={() => update((p) => (category === c ? p.delete("category") : p.set("category", c)))}
          >
            <span aria-hidden>{CAT_EMOJI[c]}</span> {t(`cat.${c}` as never)}
          </button>
        ))}
      </div>

      {showFilters && (
        <div className="filters card">
          <div className="chips wrap">
            {FEATURES.map((f) => {
              const on = features.includes(f);
              return (
                <button
                  key={f}
                  aria-pressed={on}
                  className={`chip ${on ? "active" : ""}`}
                  onClick={() =>
                    update((p) => {
                      p.delete("features");
                      (on ? features.filter((x) => x !== f) : [...features, f]).forEach((x) => p.append("features", x));
                    })
                  }
                >
                  {t(`feat.${f}` as never)}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="row between list-head">
        <span className="muted small" aria-live="polite">{data ? t("home.count", { n: data.items.length }) : ""}</span>
        <label className="sort">
          <select value={sort} onChange={(e) => update((p) => p.set("sort", e.target.value))} aria-label="Сорттоо">
            <option value="rating">{t("home.sort.rating")}</option>
            <option value="name">{t("home.sort.name")}</option>
            <option value="price">{t("home.sort.price")}</option>
          </select>
        </label>
      </div>

      {isLoading ? (
        <SkeletonCards />
      ) : isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : !data?.items.length ? (
        <Empty icon={<UtensilsCrossed size={36} />} text={t("home.empty")} />
      ) : (
        <div className={`grid ${isFetching ? "fetching" : ""}`}>
          {data.items.map((r, i) => (
            <RestaurantCard key={r.id} r={r} index={i} />
          ))}
        </div>
      )}
      <ContactSection />
    </>
  );
}
