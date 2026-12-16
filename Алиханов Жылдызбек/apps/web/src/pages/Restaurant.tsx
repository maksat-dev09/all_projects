import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Clock, Instagram, MapPin, Navigation, Phone, Share2, ShieldCheck, Star } from "lucide-react";
import type { RestaurantDetail } from "@ajybek/shared/constants";
import { useRestaurant, useReviews } from "../api/hooks";
import { ApiError } from "../api/client";
import { useI18n } from "../i18n";
import { BookingFlow } from "../components/BookingFlow";
import { FavoriteButton } from "../components/RestaurantCard";
import { Modal } from "../components/Modal";
import { ErrorState, Loading, Photo, Stars, useToast } from "../components/ui";
import { formatDate, formatPrice, isOpenNow, priceLevel } from "../lib/format";

/** Телефондо сүрөттөрдү манжа менен сүрүп көрүү, компьютерде "bento" тор */
function Gallery({ r, onShare }: { r: RestaurantDetail; onShare: () => void }) {
  const { t } = useI18n();
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const images = r.images.length ? r.images : [null];

  const onScroll = () => {
    const el = track.current;
    if (el) setActive(Math.round(el.scrollLeft / el.clientWidth));
  };
  const go = (i: number) => track.current?.scrollTo({ left: i * track.current.clientWidth, behavior: "smooth" });

  return (
    <div className="gallery">
      <div className="gallery-track" ref={track} onScroll={onScroll}>
        {images.map((src, i) => (
          <div key={i} className="gallery-item">
            <Photo src={src} alt={`${r.name} — ${i + 1}`} emoji={r.emoji} seed={r.name.length + i} width={i === 0 ? 1200 : 700} eager={i === 0} />
          </div>
        ))}
      </div>
      <Link to="/" className="icon-btn floating left" aria-label={t("b.back")}><ArrowLeft size={20} /></Link>
      <div className="floating right row gap8">
        <button className="icon-btn" onClick={onShare} aria-label={t("r.share")}><Share2 size={20} /></button>
        <FavoriteButton id={r.id} className="icon-btn" />
      </div>
      {images.length > 1 && (
        <div className="dots">
          {images.map((_, i) => (
            <button key={i} className={i === active ? "on" : ""} onClick={() => go(i)} aria-label={`${i + 1}`} />
          ))}
        </div>
      )}
    </div>
  );
}

function Menu({ r }: { r: RestaurantDetail }) {
  const { t } = useI18n();
  const popular = r.menu.filter((m) => m.isPopular);
  const categories = useMemo(() => [...new Set(r.menu.map((m) => m.category))], [r.menu]);
  const [cat, setCat] = useState<string | null>(null);
  const current = cat ?? categories[0] ?? null;
  const items = r.menu.filter((m) => m.category === current);

  return (
    <section className="section">
      <h2>{t("r.menu")}</h2>
      {popular.length > 0 && (
        <>
          <span className="label">{t("r.popular")}</span>
          <div className="popular">
            {popular.map((m, i) => (
              <div key={m.id} className="dish" style={{ "--i": i } as React.CSSProperties}>
                <Photo src={m.image ?? r.images[i % Math.max(1, r.images.length)]} alt={m.name} emoji={r.emoji} seed={i} width={420} />
                <span className="hit">★ {t("r.hit")}</span>
                <div className="dish-info">
                  <strong>{m.name}</strong>
                  <span className="p">{formatPrice(m.price)} {t("r.som")}</span>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
      <div className="chips scroll menu-tabs" role="tablist">
        {categories.map((c) => (
          <button key={c} role="tab" aria-selected={c === current} className={`chip ${c === current ? "active" : ""}`} onClick={() => setCat(c)}>
            {c}
          </button>
        ))}
      </div>
      <ul className="menu" key={current}>
        {items.map((m, i) => (
          <li key={m.id} style={{ "--i": i } as React.CSSProperties}>
            <div className={`thumb ${m.image ? "" : "none"}`}>
              {m.image && <Photo src={m.image} alt="" emoji={r.emoji} width={120} />}
            </div>
            <div>
              <div className="mname">{m.name}</div>
              {m.description && <div className="mdesc">{m.description}</div>}
            </div>
            <span className="mprice">{formatPrice(m.price)} {t("r.som")}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function RestaurantPage() {
  const { slug = "" } = useParams();
  const [params] = useSearchParams();
  const { t, locale } = useI18n();
  const toast = useToast();
  const { data: r, isLoading, isError, error, refetch } = useRestaurant(slug);
  const reviews = useReviews(r?.id);
  const [sheet, setSheet] = useState(false);
  const initialParty = Math.min(30, Math.max(1, Number(params.get("party")) || 2));

  useEffect(() => {
    if (r) document.title = `${r.name} — AjybekBooking`;
    return () => {
      document.title = "AjybekBooking — брондоо оңой";
    };
  }, [r]);

  if (isLoading) return <Loading />;
  if (isError && error instanceof ApiError && error.status === 404) {
    return (
      <div className="state">
        <h1 className="grad-text">404</h1>
        <p>{t("notFound")}</p>
        <Link className="btn primary" to="/">{t("toHome")}</Link>
      </div>
    );
  }
  if (isError || !r) return <ErrorState onRetry={() => refetch()} />;

  const share = async () => {
    const url = `${location.origin}/${r.slug}`;
    if (navigator.share) await navigator.share({ title: r.name, url }).catch(() => {});
    else {
      await navigator.clipboard.writeText(url);
      toast(t("r.linkCopied"));
    }
  };
  const mapUrl = r.lat && r.lng ? `https://2gis.kg/bishkek/geo/${r.lng},${r.lat}` : `https://2gis.kg/bishkek/search/${encodeURIComponent(r.address)}`;
  const open = isOpenNow(r.openTime, r.closeTime);

  return (
    <div className="rpage">
      <div className="rpage-grid">
        <div className="rpage-main">
          <Gallery r={r} onShare={share} />

          <header className="rhead">
            <h1>{r.name}</h1>
            <p className="muted">{r.cuisine} · <span className="price">{priceLevel(r.priceLevel)}</span></p>
            <div className="row gap12 wrap">
              {r.ratingCount > 0 ? (
                <span className="row gap4"><Star size={16} className="star-on" fill="currentColor" /><strong>{r.ratingAvg.toFixed(1)}</strong><span className="muted">({t("r.reviews", { n: r.ratingCount })})</span></span>
              ) : (
                <span className="muted">{t("r.noReviews")}</span>
              )}
              <span className={`row gap4 ${open ? "star-on" : "muted"}`}><Clock size={16} /> {open ? t("r.open") : t("r.closed")} · {r.openTime}–{r.closeTime}</span>
            </div>
            <div className="chips wrap">
              {r.features.map((f) => <span key={f} className="chip ghost">{t(`feat.${f}` as never)}</span>)}
            </div>
            <div className="actions">
              <a className="btn" href={`tel:${r.phone}`}><Phone size={18} /> {t("r.call")}</a>
              <a className="btn" href={mapUrl} target="_blank" rel="noreferrer"><Navigation size={18} /> {t("r.route")}</a>
              {r.instagram && <a className="btn" href={`https://instagram.com/${r.instagram}`} target="_blank" rel="noreferrer"><Instagram size={18} /> Instagram</a>}
            </div>
          </header>

          <section className="section">
            <h2>{t("r.about")}</h2>
            <p>{r.description}</p>
            <p className="muted row gap4"><MapPin size={16} /> {r.address}</p>
          </section>

          {r.menu.length > 0 && <Menu r={r} />}

          <section className="section">
            <h2>{t("r.reviews", { n: r.ratingCount })}</h2>
            {r.ratingCount > 0 && (
              <div className="breakdown">
                {(["food", "service", "atmosphere", "value"] as const).map((k) => (
                  <div key={k} className="bar-row">
                    <span>{t(`r.rating.${k}`)}</span>
                    <div className="bar"><div style={{ width: `${(r.ratingBreakdown[k] / 5) * 100}%` }} /></div>
                    <strong>{r.ratingBreakdown[k].toFixed(1)}</strong>
                  </div>
                ))}
              </div>
            )}
            {reviews.data?.items.length ? (
              <ul className="reviews">
                {reviews.data.items.map((rv) => (
                  <li key={rv.id} className="review">
                    <div className="row between">
                      <strong>{rv.author}</strong>
                      <span className="muted small">{formatDate(rv.createdAt.slice(0, 10), locale, { day: "numeric", month: "short", year: "numeric" })}</span>
                    </div>
                    <div className="row gap8">
                      <Stars value={rv.overall} />
                      <span className="verified small"><ShieldCheck size={14} /> {t("r.verified")}</span>
                    </div>
                    {rv.text && <p>{rv.text}</p>}
                    {rv.reply && (
                      <div className="reply">
                        <span className="small muted">{t("r.reply")}</span>
                        <p>{rv.reply}</p>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">{t("r.noReviews")}</p>
            )}
          </section>
        </div>

        <aside className="rpage-aside">
          <div className="card booking-card">
            <h2>{t("r.book")}</h2>
            <BookingFlow r={r} initialParty={initialParty} />
          </div>
        </aside>
      </div>

      <div className="sticky-cta">
        <button className="btn primary block lg" onClick={() => setSheet(true)}>{t("r.book")}</button>
      </div>
      {sheet && (
        <Modal title={r.name} onClose={() => setSheet(false)}>
          <BookingFlow r={r} initialParty={initialParty} />
        </Modal>
      )}
    </div>
  );
}
