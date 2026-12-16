import { useEffect, useRef, useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import type { AuthTokens } from "@ajybek/shared/constants";
import { api, ApiError } from "../api/client";
import { Modal } from "../components/Modal";
import { LogoFull } from "../components/Logo";
import { useI18n, type DictKey } from "../i18n";
import { GOOGLE_CLIENT_ID, loadGoogle } from "../lib/google";

const ERRORS: Record<string, DictKey> = {
  invalid_credentials: "auth.err.credentials",
  already_registered: "auth.err.exists",
  too_many_requests: "auth.err.tooMany",
  invalid_google_token: "auth.err.google",
};

function GoogleButton({ onToken, onError }: { onToken: (credential: string) => void; onError: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const { locale } = useI18n();
  const cb = useRef(onToken);
  cb.current = onToken;
  const errCb = useRef(onError);
  errCb.current = onError;

  useEffect(() => {
    let alive = true;
    loadGoogle()
      .then((g) => {
        if (!alive || !ref.current) return;
        g.initialize({ client_id: GOOGLE_CLIENT_ID, callback: (r) => cb.current(r.credential) });
        g.renderButton(ref.current, {
          theme: "filled_black",
          size: "large",
          shape: "pill",
          text: "continue_with",
          width: Math.min(360, ref.current.clientWidth || 320),
          locale: locale === "ky" ? "ru" : locale,
        });
      })
      .catch(() => alive && errCb.current());
    return () => {
      alive = false;
    };
  }, [locale]);

  return <div ref={ref} className="google-btn" />;
}

export function LoginDialog({ onDone, onCancel }: { onDone: (t: AuthTokens) => void; onCancel: () => void }) {
  const { t } = useI18n();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [googleFailed, setGoogleFailed] = useState(false);

  const message = (err: unknown) => {
    if (err instanceof ApiError) {
      const key = ERRORS[err.code];
      if (key) return t(key);
      if (err.code === "validation_error") return t("auth.err.validation");
      return err.message;
    }
    return t("common.error");
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const body = mode === "register" ? { name, login, password } : { login, password };
      onDone(await api<AuthTokens>(`/auth/${mode}`, { method: "POST", body }));
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  };

  const google = async (credential: string) => {
    setError(null);
    setBusy(true);
    try {
      onDone(await api<AuthTokens>("/auth/google", { method: "POST", body: { credential } }));
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={mode === "login" ? t("auth.title") : t("auth.register")} onClose={onCancel}>
      <div className="center" style={{ marginBottom: 4 }}>
        <LogoFull width={210} />
      </div>

      {GOOGLE_CLIENT_ID && !googleFailed && (
        <>
          <GoogleButton onToken={google} onError={() => setGoogleFailed(true)} />
          <div className="divider"><span>{t("auth.or")}</span></div>
        </>
      )}

      <div className="segmented full" role="tablist">
        <button role="tab" aria-selected={mode === "login"} className={mode === "login" ? "active" : ""} onClick={() => { setMode("login"); setError(null); }}>
          {t("auth.title")}
        </button>
        <button role="tab" aria-selected={mode === "register"} className={mode === "register" ? "active" : ""} onClick={() => { setMode("register"); setError(null); }}>
          {t("auth.register")}
        </button>
      </div>

      <form onSubmit={submit} className="stack">
        {mode === "register" && (
          <label className="field">
            <span>{t("b.name")}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={60} required />
          </label>
        )}
        <label className="field">
          <span>{t("auth.login")}</span>
          <input
            value={login}
            onChange={(e) => setLogin(e.target.value)}
            autoComplete="username"
            placeholder="0555 123 456 / name@gmail.com"
            inputMode="email"
            required
            autoFocus
          />
        </label>
        <label className="field">
          <span>{t("auth.password")}</span>
          <div className="pw">
            <input
              type={show ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              minLength={mode === "register" ? 6 : 1}
              maxLength={100}
              required
            />
            <button type="button" className="pw-toggle" onClick={() => setShow((v) => !v)} aria-label={show ? "hide" : "show"}>
              {show ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          {mode === "register" && <small className="muted">{t("auth.pwHint")}</small>}
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary block lg" disabled={busy}>
          {busy ? t("common.loading") : mode === "login" ? t("auth.title") : t("auth.register")}
        </button>
        <p className="muted small center">{t("auth.remember")}</p>
      </form>
    </Modal>
  );
}
