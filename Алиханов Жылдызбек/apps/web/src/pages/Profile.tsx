import { useEffect, useState } from "react";
import { Download, LogOut, Trash2 } from "lucide-react";
import { LOCALES, type Locale, type MeDto } from "@ajybek/shared/constants";
import { api, ApiError } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { useI18n } from "../i18n";
import { useToast } from "../components/ui";

const LANG_NAMES: Record<Locale, string> = { ky: "Кыргызча", ru: "Русский", en: "English" };

interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
}

export function Profile() {
  const { t, locale, setLocale } = useI18n();
  const { user, ensureLogin, logout, setUser } = useAuth();
  const toast = useToast();
  const [name, setName] = useState(user?.name ?? "");
  const [install, setInstall] = useState<InstallPrompt | null>(null);

  useEffect(() => {
    setName(user?.name ?? "");
  }, [user?.name]);
  useEffect(() => {
    const h = (e: Event) => {
      e.preventDefault();
      setInstall(e as InstallPrompt);
    };
    window.addEventListener("beforeinstallprompt", h);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);

  const changeLang = async (l: Locale) => {
    setLocale(l);
    if (user) await api("/me", { method: "PATCH", body: { locale: l } }).catch(() => {});
  };

  const saveName = async () => {
    try {
      setUser(await api<MeDto>("/me", { method: "PATCH", body: { name } }));
      toast(t("p.saved"));
    } catch (e) {
      toast(e instanceof ApiError ? e.message : t("common.error"), "err");
    }
  };

  const deleteAccount = async () => {
    if (!confirm(t("p.deleteConfirm"))) return;
    await api("/me", { method: "DELETE" });
    await logout();
  };

  return (
    <div className="narrow stack-lg">
      <h1 className="page-title">{t("nav.profile")}</h1>

      <section className="card stack">
        <span className="label">{t("p.lang")}</span>
        <div className="segmented">
          {LOCALES.map((l) => (
            <button key={l} className={locale === l ? "active" : ""} aria-pressed={locale === l} onClick={() => changeLang(l)}>
              {LANG_NAMES[l]}
            </button>
          ))}
        </div>
      </section>

      {user ? (
        <>
          <section className="card stack">
            <label className="field">
              <span>{t("p.name")}</span>
              <div className="row gap8">
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
                <button className="btn" onClick={saveName} disabled={!name.trim() || name === user.name}>{t("p.save")}</button>
              </div>
            </label>
            {user.phone && <p className="muted">{t("b.phone")}: {user.phone}</p>}
            {user.email && <p className="muted">Email: {user.email}</p>}
          </section>

          <section className="card stack">
            {install && <button className="btn block" onClick={() => void install.prompt()}><Download size={18} /> {t("p.install")}</button>}
            <button className="btn block" onClick={() => void logout()}><LogOut size={18} /> {t("auth.logout")}</button>
            <button className="btn block danger-ghost" onClick={deleteAccount}><Trash2 size={18} /> {t("p.delete")}</button>
          </section>
        </>
      ) : (
        <section className="card stack">
          <p>{t("auth.subtitle")}</p>
          <button className="btn primary block" onClick={() => void ensureLogin()}>{t("auth.title")}</button>
        </section>
      )}
      <p className="muted small center">AjybekBooking · Бишкек · v1.1</p>
    </div>
  );
}
