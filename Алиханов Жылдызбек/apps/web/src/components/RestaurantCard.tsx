import { Link } from "react-router-dom";
import { Heart, MapPin, Star } from "lucide-react";
import type { RestaurantSummary } from "@ajybek/shared/constants";
import { useAuth } from "../auth/AuthContext";
import { useFavorites, useToggleFavorite } from "../api/hooks";
import { useI18n } from "../i18n";
import { isOpenNow, priceLevel } from "../lib/format";
import { Photo } from "./ui";

export function FavoriteButton({ id, className = "" }: { id: string; className?: string }) {
  const { user, ensureLogin } = useAuth();
  const favs = useFavorites();
  const toggle = useToggleFavorite();
  const on = !!user && !!favs.data?.items.some((r) => r.id === id);
  return (
    <button
      className={`fav-btn ${on ? "on" : ""} ${className}`}
      aria-pressed={on}
      aria-label="♥"
      onClick={async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!(await ensureLogin())) return;
        toggle.mutate({ id, on: !on });
      }}
    >
      <Heart size={20} fill={on ? "currentColor" : "none"} />
    </button>
  );
}

export function RestaurantCard({ r, index }: { r: RestaurantSummary; index: number }) {
  const { t } = useI18n();
  const open = isOpenNow(r.openTime, r.closeTime);
  return (
    <Link to={`/r/${r.slug}`} className="card rcard" style={{ "--i": index } as React.CSSProperties}>
      <div className="rcard-media">
        <Photo src={r.images[0]} alt={r.name} emoji={r.emoji} seed={index} width={640} eager={index < 3} />
        <FavoriteButton id={r.id} className="on-photo" />
        {r.ratingCount > 0 && (
          <span className="rating-pill">
            <Star size={13} fill="currentColor" /> {r.ratingAvg.toFixed(1)}
          </span>
        )}
        <span className={`open-pill ${open ? "on" : "off"}`}>{open ? `● ${t("r.open")}` : t("r.closed")}</span>
      </div>
      <div className="rcard-body">
        <h3>{r.name}</h3>
        <p className="muted small">
          {r.cuisine} · <span className="price" aria-label={`price ${r.priceLevel}/4`}>{priceLevel(r.priceLevel)}</span>
        </p>
        <p className="muted small row gap4">
          <MapPin size={14} aria-hidden /> {r.district} · {r.openTime}–{r.closeTime}
        </p>
        <div className="chips small wrap">
          {r.features.slice(0, 3).map((f) => (
            <span key={f} className="chip ghost">{t(`feat.${f}` as never)}</span>
          ))}
        </div>
      </div>
    </Link>
  );
}
