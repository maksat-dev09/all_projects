import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarX2, MessageCircle, Phone, RotateCcw, Star } from "lucide-react";
import type { BookingDto } from "@ajybek/shared/constants";
import { api, ApiError } from "../api/client";
import { useMyBookings } from "../api/hooks";
import { useAuth } from "../auth/AuthContext";
import { useI18n } from "../i18n";
import { Modal } from "../components/Modal";
import { Empty, ErrorState, Loading, StarInput, useToast } from "../components/ui";
import { formatDate, todayBishkek, waLink } from "../lib/format";

export function LoginGate({ children }: { children: React.ReactNode }) {
  const { user, ready, ensureLogin } = useAuth();
  const { t } = useI18n();
  if (!ready) return <Loading />;
  if (!user)
    return (
      <div className="state">
        <p>{t("auth.subtitle")}</p>
        <button className="btn primary" onClick={() => void ensureLogin()}>{t("auth.title")}</button>
      </div>
    );
  return <>{children}</>;
}

export function Bookings() {
  const { t } = useI18n();
  return (
    <>
      <h1 className="page-title">{t("nav.bookings")}</h1>
      <LoginGate>
        <BookingList />
      </LoginGate>
    </>
  );
}

function BookingList() {
  const { t } = useI18n();
  const { data, isLoading, isError, refetch } = useMyBookings();
  const [tab, setTab] = useState<"up" | "past">("up");
  const [reviewFor, setReviewFor] = useState<BookingDto | null>(null);

  if (isLoading) return <Loading />;
  if (isError || !data) return <ErrorState onRetry={() => refetch()} />;

  const today = todayBishkek();
  const isUpcoming = (b: BookingDto) => (b.status === "pending" || b.status === "confirmed") && b.date >= today;
  const up = data.items.filter(isUpcoming).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const past = data.items.filter((b) => !isUpcoming(b));
  const list = tab === "up" ? up : past;

  return (
    <>
      <div className="segmented" role="tablist">
        <button role="tab" aria-selected={tab === "up"} className={tab === "up" ? "active" : ""} onClick={() => setTab("up")}>
          {t("my.upcoming")} {up.length > 0 && <span className="count">{up.length}</span>}
        </button>
        <button role="tab" aria-selected={tab === "past"} className={tab === "past" ? "active" : ""} onClick={() => setTab("past")}>
          {t("my.past")}
        </button>
      </div>
      {list.length === 0 ? (
        <Empty icon={<CalendarX2 size={36} />} text={t("my.empty")} action={<Link className="btn primary" to="/">{t("my.find")}</Link>} />
      ) : (
        <ul className="blist">
          {list.map((b) => <BookingItem key={b.id} b={b} onReview={() => setReviewFor(b)} />)}
        </ul>
      )}
      {reviewFor && <ReviewDialog b={reviewFor} onClose={() => setReviewFor(null)} />}
    </>
  );
}

function BookingItem({ b, onReview }: { b: BookingDto; onReview: () => void }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();
  const cancel = useMutation({
    mutationFn: () => api(`/bookings/${b.id}/cancel`, { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["my-bookings"] }),
    onError: (e) => toast(e instanceof ApiError ? e.message : t("common.error"), "err"),
  });
  const active = b.status === "pending" || b.status === "confirmed";

  return (
    <li className="card bitem">
      <div className="row between">
        <Link to={`/r/${b.restaurant.slug}`} className="bitem-title">{b.restaurant.name}</Link>
        <span className={`status ${b.status}`}>{t(`st.${b.status}` as never)}</span>
      </div>
      <p className="bitem-when">
        {formatDate(b.date, locale)} · <strong>{b.time}</strong> · {b.partySize} 👤
        {b.table && <> · {t(`zone.${b.table.zone}` as never)}</>}
      </p>
      <p className="muted small">{t("b.code")}: <span className="code">{b.code}</span></p>
      <div className="row gap8 wrap">
        {active && (
          <>
            <a className="btn small" href={`tel:${b.restaurant.phone}`}><Phone size={16} /> {t("r.call")}</a>
            {b.restaurant.whatsapp && (
              <a className="btn small" href={waLink(b.restaurant.whatsapp, `Салам! Бронь ${b.code}, ${b.date} ${b.time}.`)} target="_blank" rel="noreferrer">
                <MessageCircle size={16} /> WhatsApp
              </a>
            )}
            <button className="btn small danger-ghost" disabled={cancel.isPending} onClick={() => confirm(t("my.cancelConfirm")) && cancel.mutate()}>
              {t("my.cancel")}
            </button>
          </>
        )}
        {b.canReview && <button className="btn small primary" onClick={onReview}><Star size={16} /> {t("my.review")}</button>}
        {!active && <Link className="btn small" to={`/r/${b.restaurant.slug}?party=${b.partySize}`}><RotateCcw size={16} /> {t("my.rebook")}</Link>}
      </div>
    </li>
  );
}

function ReviewDialog({ b, onClose }: { b: BookingDto; onClose: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();
  const [s, setS] = useState({ food: 0, service: 0, atmosphere: 0, value: 0 });
  const [text, setText] = useState("");
  const send = useMutation({
    mutationFn: () => api("/reviews", { method: "POST", body: { bookingId: b.id, ...s, text: text || undefined } }),
    onSuccess: () => {
      toast(t("rv.thanks"));
      void qc.invalidateQueries({ queryKey: ["my-bookings"] });
      void qc.invalidateQueries({ queryKey: ["restaurant", b.restaurant.slug] });
      void qc.invalidateQueries({ queryKey: ["reviews"] });
      onClose();
    },
    onError: (e) => toast(e instanceof ApiError ? e.message : t("common.error"), "err"),
  });
  const ready = Object.values(s).every((v) => v > 0);
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (ready) send.mutate();
  };
  return (
    <Modal title={`${t("rv.title")} · ${b.restaurant.name}`} onClose={onClose}>
      <form onSubmit={onSubmit} className="stack">
        {(["food", "service", "atmosphere", "value"] as const).map((k) => (
          <StarInput key={k} label={t(`r.rating.${k}`)} value={s[k]} onChange={(v) => setS((p) => ({ ...p, [k]: v }))} />
        ))}
        <label className="field">
          <span>{t("rv.text")}</span>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={1500} />
        </label>
        <button className="btn primary block" disabled={!ready || send.isPending}>{t("rv.send")}</button>
      </form>
    </Modal>
  );
}
