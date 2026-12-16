import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ChevronLeft, ChevronRight, Copy, MessageSquare, Phone, Trash2 } from "lucide-react";
import { OCCASIONS, TABLE_ZONES, type BookingDto, type ReviewDto } from "@ajybek/shared/constants";
import { api, ApiError } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { useI18n } from "../i18n";
import { Empty, ErrorState, Loading, Stars, useToast } from "../components/ui";
import { formatDate, todayBishkek } from "../lib/format";
import { LoginGate } from "./Bookings";
import { ContactButtons } from "../components/Contacts";

type Tab = "today" | "add" | "closures" | "reviews" | "stats" | "settings";
type PanelBooking = BookingDto & { guestNoShows: number };

export function Panel() {
  return (
    <LoginGate>
      <PanelInner />
    </LoginGate>
  );
}

function PanelInner() {
  const { t } = useI18n();
  const { user } = useAuth();
  const restaurants = user?.restaurants ?? [];
  const [rid, setRid] = useState(restaurants[0]?.id ?? "");
  const [tab, setTab] = useState<Tab>("today");

  if (!restaurants.length) return <Empty icon={<AlertTriangle size={36} />} text={t("panel.noAccess")} action={<ContactButtons />} />;
  const current = restaurants.find((r) => r.id === rid) ?? restaurants[0]!;

  const tabs: [Tab, string][] = [
    ["today", t("panel.today")],
    ["add", t("panel.add")],
    ["closures", t("panel.closures")],
    ["reviews", t("panel.reviews")],
    ["stats", t("panel.stats")],
    ["settings", t("panel.settings")],
  ];

  return (
    <div className="panel">
      <div className="row between wrap gap8">
        <h1 className="page-title">{current.name}</h1>
        {restaurants.length > 1 && (
          <select value={current.id} onChange={(e) => setRid(e.target.value)} aria-label="Ресторан">
            {restaurants.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        )}
      </div>
      <div className="chips scroll tabs" role="tablist">
        {tabs.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={`chip ${tab === k ? "active" : ""}`} onClick={() => setTab(k)}>{label}</button>
        ))}
      </div>
      {tab === "today" && <DayBookings rid={current.id} />}
      {tab === "add" && <ManualBooking rid={current.id} onDone={() => setTab("today")} />}
      {tab === "closures" && <Closures rid={current.id} />}
      {tab === "reviews" && <PanelReviews rid={current.id} />}
      {tab === "stats" && <Stats rid={current.id} slug={current.slug} />}
      {tab === "settings" && <Settings rid={current.id} />}
    </div>
  );
}

const shiftDate = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

function DayBookings({ rid }: { rid: string }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();
  const [date, setDate] = useState(todayBishkek());
  const q = useQuery({
    queryKey: ["panel-bookings", rid, date],
    queryFn: () => api<{ items: PanelBooking[] }>(`/panel/restaurants/${rid}/bookings?date=${date}`),
    refetchInterval: 20_000, // жаңы брондор өзү чыгат
  });
  const act = useMutation({
    mutationFn: ({ id, action }: { id: string; action: string }) => api(`/panel/bookings/${id}/action`, { method: "POST", body: { action } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["panel-bookings", rid] }),
    onError: (e) => toast(e instanceof ApiError ? e.message : t("common.error"), "err"),
  });

  const counts = q.data?.items.reduce<Record<string, number>>((a, b) => ({ ...a, [b.status]: (a[b.status] ?? 0) + 1 }), {});

  return (
    <div className="stack">
      <div className="date-nav">
        <button className="icon-btn" onClick={() => setDate((d) => shiftDate(d, -1))} aria-label="←"><ChevronLeft /></button>
        <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <span className="muted">{formatDate(date, locale, { weekday: "long" })}</span>
        <button className="icon-btn" onClick={() => setDate((d) => shiftDate(d, 1))} aria-label="→"><ChevronRight /></button>
      </div>
      {counts && (
        <div className="chips wrap small">
          {Object.entries(counts).map(([s, n]) => <span key={s} className={`status ${s}`}>{t(`st.${s}` as never)}: {n}</span>)}
        </div>
      )}
      {q.isLoading ? <Loading /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : !q.data?.items.length ? (
        <p className="muted center">{t("panel.empty")}</p>
      ) : (
        <ul className="blist">
          {q.data.items.map((b) => (
            <li key={b.id} className={`card pitem ${b.status}`}>
              <div className="ptime">{b.time}</div>
              <div className="pinfo">
                <div className="row between wrap gap8">
                  <strong>{b.guestName} · {b.partySize} 👤</strong>
                  <span className={`status ${b.status}`}>{t(`st.${b.status}` as never)}</span>
                </div>
                <p className="small muted">
                  <a href={`tel:${b.guestPhone}`}><Phone size={13} /> {b.guestPhone}</a>
                  {b.table && <> · 🪑 {b.table.label} ({t(`zone.${b.table.zone}` as never)})</>}
                  {" · "}{t(`panel.source.${b.source}` as never)} · {b.code}
                </p>
                {b.occasion && <p className="small">🎉 {t(`occ.${b.occasion}` as never)}</p>}
                {b.comment && <p className="small">💬 {b.comment}</p>}
                {b.guestNoShows > 0 && <p className="small warn"><AlertTriangle size={13} /> {t("panel.noShowWarn", { n: b.guestNoShows })}</p>}
                <div className="row gap8 wrap">
                  {b.status === "pending" && (
                    <>
                      <button className="btn small primary" onClick={() => act.mutate({ id: b.id, action: "confirm" })}>{t("panel.confirm")}</button>
                      <button className="btn small danger-ghost" onClick={() => act.mutate({ id: b.id, action: "reject" })}>{t("panel.reject")}</button>
                    </>
                  )}
                  {b.status === "confirmed" && (
                    <>
                      <button className="btn small primary" onClick={() => act.mutate({ id: b.id, action: "complete" })}>{t("panel.arrived")}</button>
                      <button className="btn small" onClick={() => act.mutate({ id: b.id, action: "no_show" })}>{t("panel.noShow")}</button>
                      <button className="btn small danger-ghost" onClick={() => confirm(t("my.cancelConfirm")) && act.mutate({ id: b.id, action: "cancel" })}>{t("panel.cancel")}</button>
                    </>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ManualBooking({ rid, onDone }: { rid: string; onDone: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();
  const [f, setF] = useState({ date: todayBishkek(), time: "19:00", partySize: 2, guestName: "", guestPhone: "", source: "phone", zone: "", occasion: "", comment: "" });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: k === "partySize" ? Number(e.target.value) : e.target.value }));
  const m = useMutation({
    mutationFn: () =>
      api(`/panel/restaurants/${rid}/bookings`, {
        method: "POST",
        body: { ...f, zone: f.zone || undefined, occasion: f.occasion || undefined, comment: f.comment || undefined },
      }),
    onSuccess: () => {
      toast(t("panel.added"));
      void qc.invalidateQueries({ queryKey: ["panel-bookings", rid] });
      onDone();
    },
    onError: (e) => toast(e instanceof ApiError ? e.message : t("common.error"), "err"),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    m.mutate();
  };
  return (
    <form className="card stack form-grid" onSubmit={submit}>
      <label className="field"><span>{t("b.date")}</span><input type="date" value={f.date} onChange={set("date")} required /></label>
      <label className="field"><span>{t("b.time")}</span><input type="time" step={900} value={f.time} onChange={set("time")} required /></label>
      <label className="field"><span>{t("b.guests")}</span><input type="number" min={1} max={30} value={f.partySize} onChange={set("partySize")} required /></label>
      <label className="field"><span>{t("b.zone")}</span>
        <select value={f.zone} onChange={set("zone")}><option value="">{t("zone.any")}</option>{TABLE_ZONES.map((z) => <option key={z} value={z}>{t(`zone.${z}` as never)}</option>)}</select>
      </label>
      <label className="field"><span>{t("b.name")}</span><input value={f.guestName} onChange={set("guestName")} required maxLength={60} /></label>
      <label className="field"><span>{t("b.phone")}</span><input value={f.guestPhone} onChange={set("guestPhone")} required inputMode="tel" /></label>
      <label className="field"><span>Булак</span>
        <select value={f.source} onChange={set("source")}><option value="phone">{t("panel.source.phone")}</option><option value="walk_in">{t("panel.source.walk_in")}</option></select>
      </label>
      <label className="field"><span>{t("b.occasion")}</span>
        <select value={f.occasion} onChange={set("occasion")}><option value="">—</option>{OCCASIONS.map((o) => <option key={o} value={o}>{t(`occ.${o}` as never)}</option>)}</select>
      </label>
      <label className="field span2"><span>{t("b.comment")}</span><textarea value={f.comment} onChange={set("comment")} rows={2} maxLength={500} /></label>
      <button className="btn primary block span2" disabled={m.isPending}>{t("panel.add")}</button>
    </form>
  );
}

function Closures({ rid }: { rid: string }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();
  const key = ["panel-blackouts", rid];
  const q = useQuery({ queryKey: key, queryFn: () => api<{ items: { id: string; date: string; from: string; to: string; reason: string | null }[] }>(`/panel/restaurants/${rid}/blackouts`) });
  const [f, setF] = useState({ date: todayBishkek(), from: "00:00", to: "23:59", reason: "" });
  const add = useMutation({
    mutationFn: () => api(`/panel/restaurants/${rid}/blackouts`, { method: "POST", body: { ...f, reason: f.reason || undefined } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
    onError: (e) => toast(e instanceof ApiError ? e.message : t("common.error"), "err"),
  });
  const del = useMutation({
    mutationFn: (id: string) => api(`/panel/restaurants/${rid}/blackouts/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
  });
  return (
    <div className="stack">
      <form className="card form-grid" onSubmit={(e) => { e.preventDefault(); add.mutate(); }}>
        <label className="field"><span>{t("b.date")}</span><input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} required /></label>
        <label className="field"><span>{t("panel.reason")}</span><input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} maxLength={120} /></label>
        <label className="field"><span>{t("panel.from")}</span><input type="time" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></label>
        <label className="field"><span>{t("panel.to")}</span><input type="time" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></label>
        <button className="btn primary span2" disabled={add.isPending}>{t("panel.closureAdd")}</button>
      </form>
      {q.data?.items.map((b) => (
        <div key={b.id} className="card row between">
          <span><strong>{formatDate(b.date, locale)}</strong> {b.from}–{b.to} {b.reason && <span className="muted">· {b.reason}</span>}</span>
          <button className="icon-btn" aria-label={t("common.delete")} onClick={() => del.mutate(b.id)}><Trash2 size={18} /></button>
        </div>
      ))}
    </div>
  );
}

function PanelReviews({ rid }: { rid: string }) {
  const { t } = useI18n();
  const q = useQuery({ queryKey: ["panel-reviews", rid], queryFn: () => api<{ items: ReviewDto[] }>(`/panel/restaurants/${rid}/reviews`) });
  if (q.isLoading) return <Loading />;
  if (!q.data?.items.length) return <Empty icon={<MessageSquare size={36} />} text={t("r.noReviews")} />;
  return <ul className="reviews">{q.data.items.map((rv) => <ReviewReply key={rv.id} rv={rv} rid={rid} />)}</ul>;
}

function ReviewReply({ rv, rid }: { rv: ReviewDto; rid: string }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [text, setText] = useState(rv.reply ?? "");
  const m = useMutation({
    mutationFn: () => api(`/panel/reviews/${rv.id}/reply`, { method: "POST", body: { reply: text } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["panel-reviews", rid] }),
  });
  return (
    <li className="card review stack">
      <div className="row between"><strong>{rv.author}</strong><Stars value={rv.overall} /></div>
      <p className="small muted">
        {t("r.rating.food")} {rv.food} · {t("r.rating.service")} {rv.service} · {t("r.rating.atmosphere")} {rv.atmosphere} · {t("r.rating.value")} {rv.value}
      </p>
      {rv.text && <p>{rv.text}</p>}
      <div className="row gap8">
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t("panel.replyPh")} maxLength={1000} />
        <button className="btn" disabled={!text.trim() || text === rv.reply || m.isPending} onClick={() => m.mutate()}>{t("common.save")}</button>
      </div>
    </li>
  );
}

interface StatsDto {
  total: number;
  guests: number;
  noShowRate: number;
  rating: { avg: number; count: number };
  byHour: { hour: number; n: number }[];
}

function Stats({ rid, slug }: { rid: string; slug: string }) {
  const { t } = useI18n();
  const toast = useToast();
  const q = useQuery({ queryKey: ["panel-stats", rid], queryFn: () => api<StatsDto>(`/panel/restaurants/${rid}/stats`) });
  const link = `${location.origin}/${slug}`;
  const max = Math.max(1, ...(q.data?.byHour.map((h) => h.n) ?? [1]));
  return (
    <div className="stack">
      <div className="card link-card">
        <span className="label">{t("panel.link")}</span>
        <div className="row gap8">
          <code className="grow">{link}</code>
          <button className="btn small" onClick={() => navigator.clipboard.writeText(link).then(() => toast(t("r.linkCopied")))}><Copy size={16} /> {t("common.copy")}</button>
        </div>
        <p className="small muted">{t("panel.linkHint")}</p>
      </div>
      {q.data && (
        <>
          <div className="kpis">
            <div className="card kpi"><span>{t("panel.total")}</span><strong>{q.data.total}</strong></div>
            <div className="card kpi"><span>{t("panel.guests")}</span><strong>{q.data.guests}</strong></div>
            <div className="card kpi"><span>{t("panel.noShowRate")}</span><strong>{q.data.noShowRate}%</strong></div>
            <div className="card kpi"><span>{t("panel.rating")}</span><strong>{q.data.rating.count ? q.data.rating.avg.toFixed(1) : "—"}</strong></div>
          </div>
          {q.data.byHour.length > 0 && (
            <div className="card">
              <span className="label">{t("panel.byHour")}</span>
              <div className="hbars" role="img" aria-label={t("panel.byHour")}>
                {q.data.byHour.map((h) => (
                  <div key={h.hour} className="hbar">
                    <div style={{ height: `${(h.n / max) * 100}%` }} title={`${h.n}`} />
                    <span>{h.hour}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

interface SettingsDto {
  autoConfirm: boolean;
  openTime: string;
  closeTime: string;
  slotMinutes: number;
  durationMinutes: number;
}

function Settings({ rid }: { rid: string }) {
  const { t } = useI18n();
  const toast = useToast();
  const q = useQuery({ queryKey: ["panel-settings", rid], queryFn: () => api<SettingsDto>(`/panel/restaurants/${rid}/settings`) });
  const [draft, setDraft] = useState<SettingsDto | null>(null);
  const s = draft ?? q.data;
  const save = useMutation({
    mutationFn: () => api(`/panel/restaurants/${rid}/settings`, { method: "PATCH", body: s }),
    onSuccess: () => { toast(t("p.saved")); setDraft(null); void q.refetch(); },
    onError: (e) => toast(e instanceof ApiError ? e.message : t("common.error"), "err"),
  });
  if (!s) return <Loading />;
  const upd = (patch: Partial<SettingsDto>) => setDraft({ ...s, ...patch });
  return (
    <form className="card form-grid" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <label className="switch span2">
        <input type="checkbox" checked={s.autoConfirm} onChange={(e) => upd({ autoConfirm: e.target.checked })} />
        <span>{t("panel.autoConfirm")}</span>
      </label>
      <label className="field"><span>{t("panel.open")}</span><input type="time" value={s.openTime} onChange={(e) => upd({ openTime: e.target.value })} /></label>
      <label className="field"><span>{t("panel.close")}</span><input type="time" value={s.closeTime} onChange={(e) => upd({ closeTime: e.target.value })} /></label>
      <label className="field"><span>{t("panel.slot")}</span>
        <select value={s.slotMinutes} onChange={(e) => upd({ slotMinutes: Number(e.target.value) })}>{[15, 30, 60].map((v) => <option key={v} value={v}>{v}</option>)}</select>
      </label>
      <label className="field"><span>{t("panel.duration")}</span><input type="number" min={30} max={360} step={15} value={s.durationMinutes} onChange={(e) => upd({ durationMinutes: Number(e.target.value) })} /></label>
      <button className="btn primary span2" disabled={!draft || save.isPending}>{t("common.save")}</button>
    </form>
  );
}
