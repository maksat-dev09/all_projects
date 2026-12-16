import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Clock, Minus, Plus } from "lucide-react";
import { MAX_PARTY_SIZE, OCCASIONS, type BookingDto, type Occasion, type RestaurantDetail, type TableZone } from "@ajybek/shared/constants";
import { ApiError } from "../api/client";
import { useAvailability, useCreateBooking } from "../api/hooks";
import { useAuth } from "../auth/AuthContext";
import { useI18n } from "../i18n";
import { formatDate, todayBishkek, waLink } from "../lib/format";

export function BookingFlow({ r, initialParty = 2 }: { r: RestaurantDetail; initialParty?: number }) {
  const { t, locale } = useI18n();
  const { user, ensureLogin } = useAuth();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [date, setDate] = useState(todayBishkek());
  const [party, setParty] = useState(initialParty);
  const [zone, setZone] = useState<TableZone | undefined>();
  const [time, setTime] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [occasion, setOccasion] = useState<Occasion | "">("");
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BookingDto | null>(null);

  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => todayBishkek(i)), []);
  const avail = useAvailability(r.id, date, party, zone);
  const create = useCreateBooking();

  // Киргенден кийин ысым жана телефон автоматтык толтурулат
  useEffect(() => {
    if (step !== 2 || !user) return;
    setName((n) => n || user.name || "");
    setPhone((p) => p || user.phone || "");
  }, [step, user]);

  const goDetails = async () => {
    if (!time) return;
    if (!(await ensureLogin())) return;
    setStep(2);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!time) return;
    setError(null);
    try {
      const b = await create.mutateAsync({
        restaurantId: r.id,
        date,
        time,
        partySize: party,
        zone,
        guestName: name,
        guestPhone: phone,
        occasion: occasion || undefined,
        comment: comment || undefined,
      });
      setResult(b);
      setStep(3);
    } catch (err) {
      if (err instanceof ApiError && (err.code === "slot_unavailable" || err.code === "invalid_slot")) {
        setTime(null);
        setStep(1);
        void avail.refetch();
      }
      setError(err instanceof ApiError ? err.message : t("common.error"));
    }
  };

  if (step === 3 && result) {
    const confirmed = result.status === "confirmed";
    const wa = r.whatsapp
      ? waLink(r.whatsapp, `Салам! Ajybek аркылуу бронь: ${result.code}, ${result.date} ${result.time}, ${result.partySize} киши, ${result.guestName}.`)
      : null;
    return (
      <div className="booking-success" role="status" style={{ position: "relative" }}>
        <div className="confetti" aria-hidden>
          {Array.from({ length: 18 }, (_, i) => (
            <i
              key={i}
              style={{
                left: `${(i * 37) % 100}%`,
                background: i % 3 === 0 ? "var(--teal)" : i % 3 === 1 ? "var(--mint)" : "#ffffff",
                animationDelay: `${(i % 6) * 0.08}s`,
              }}
            />
          ))}
        </div>
        <svg className="success-check" viewBox="0 0 84 84" aria-hidden>
          <circle cx="42" cy="42" r="38" />
          <path d="M26 43 L37 54 L59 31" />
        </svg>
        <h3>{t("b.successTitle")}</h3>
        <p className="muted">{confirmed ? t("b.successConfirmed") : t("b.successPending")}</p>
        <div className="ticket">
          <div><span className="muted small">{t("b.code")}</span><strong className="code">{result.code}</strong></div>
          <div><span className="muted small">{t("b.date")}</span><strong>{formatDate(result.date, locale)}, {result.time}</strong></div>
          <div><span className="muted small">{t("b.guests")}</span><strong>{result.partySize}</strong></div>
          {result.table && <div><span className="muted small">{t("b.zone")}</span><strong>{t(`zone.${result.table.zone}` as never)}</strong></div>}
        </div>
        <div className="stack">
          {wa && <a className="btn wa block" href={wa} target="_blank" rel="noreferrer">{t("b.sendWa")}</a>}
          <Link className="btn primary block" to="/bookings">{t("b.toMy")}</Link>
        </div>
      </div>
    );
  }

  if (step === 2) {
    return (
      <form onSubmit={submit} className="stack">
        <div className="summary-pill">
          <Clock size={16} aria-hidden /> {formatDate(date, locale)} · {time} · {party} 👤
          <button type="button" className="btn link small" onClick={() => setStep(1)}>{t("b.back")}</button>
        </div>
        <label className="field">
          <span>{t("b.name")}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} autoComplete="name" />
        </label>
        <label className="field">
          <span>{t("b.phone")}</span>
          <input value={phone} onChange={(e) => setPhone(e.target.value)} required inputMode="tel" autoComplete="tel" placeholder="0555 123 456" />
        </label>
        <label className="field">
          <span>{t("b.occasion")}</span>
          <select value={occasion} onChange={(e) => setOccasion(e.target.value as Occasion | "")}>
            <option value="">—</option>
            {OCCASIONS.map((o) => <option key={o} value={o}>{t(`occ.${o}` as never)}</option>)}
          </select>
        </label>
        <label className="field">
          <span>{t("b.comment")}</span>
          <textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={500} rows={2} placeholder={t("b.commentPh")} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary block lg" disabled={create.isPending}>
          {create.isPending ? t("common.loading") : t("b.submit")}
        </button>
      </form>
    );
  }

  return (
    <div className="stack">
      <div>
        <span className="label">{t("b.date")}</span>
        <div className="chips scroll dates">
          {days.map((d, i) => (
            <button
              key={d}
              className={`date-chip ${d === date ? "active" : ""}`}
              aria-pressed={d === date}
              onClick={() => { setDate(d); setTime(null); }}
            >
              <small>{i === 0 ? t("b.today") : i === 1 ? t("b.tomorrow") : formatDate(d, locale, { weekday: "short" })}</small>
              <strong>{formatDate(d, locale, { day: "numeric" })}</strong>
              <small>{formatDate(d, locale, { month: "short" })}</small>
            </button>
          ))}
        </div>
      </div>

      <div className="row between">
        <span className="label">{t("b.guests")}</span>
        <div className="stepper">
          <button aria-label="−" onClick={() => { setParty((p) => Math.max(1, p - 1)); setTime(null); }} disabled={party <= 1}><Minus size={18} /></button>
          <output aria-live="polite">{party}</output>
          <button aria-label="+" onClick={() => { setParty((p) => Math.min(MAX_PARTY_SIZE, p + 1)); setTime(null); }} disabled={party >= MAX_PARTY_SIZE}><Plus size={18} /></button>
        </div>
      </div>

      {r.zones.length > 1 && (
        <div>
          <span className="label">{t("b.zone")}</span>
          <div className="chips wrap">
            <button className={`chip ${!zone ? "active" : ""}`} onClick={() => { setZone(undefined); setTime(null); }}>{t("zone.any")}</button>
            {r.zones.map((z) => (
              <button key={z} className={`chip ${zone === z ? "active" : ""}`} aria-pressed={zone === z} onClick={() => { setZone(z); setTime(null); }}>
                {t(`zone.${z}` as never)}
              </button>
            ))}
          </div>
        </div>
      )}

      <div>
        <span className="label">{t("b.time")}</span>
        {avail.isLoading ? (
          <div className="slots">{Array.from({ length: 8 }, (_, i) => <span key={i} className="slot sk" />)}</div>
        ) : avail.data && avail.data.slots.some((s) => s.available) ? (
          <div className="slots" role="radiogroup" aria-label={t("b.time")}>
            {avail.data.slots.map((s, i) => (
              <button
                key={s.time}
                style={{ "--i": i } as React.CSSProperties}
                role="radio"
                aria-checked={time === s.time}
                disabled={!s.available}
                className={`slot ${time === s.time ? "active" : ""}`}
                onClick={() => { setTime(s.time); }}
              >
                {s.time}
              </button>
            ))}
          </div>
        ) : (
          <p className="muted small">{t("b.noSlots")}</p>
        )}
      </div>

      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn primary block lg" disabled={!time} onClick={goDetails}>{t("b.next")}</button>
    </div>
  );
}
