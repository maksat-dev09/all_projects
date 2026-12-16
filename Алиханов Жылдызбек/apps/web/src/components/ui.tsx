import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { Star } from "lucide-react";
import { useI18n } from "../i18n";

export function Stars({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <span className="stars" aria-label={`${value} / 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} size={size} className={i <= Math.round(value) ? "on" : ""} aria-hidden />
      ))}
    </span>
  );
}

export function StarInput({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  return (
    <div className="star-input" role="radiogroup" aria-label={label}>
      <span className="star-label">{label}</span>
      <span>
        {[1, 2, 3, 4, 5].map((i) => (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={value === i}
            aria-label={`${i}`}
            className={i <= value ? "on" : ""}
            onClick={() => onChange(i)}
          >
            <Star size={26} aria-hidden />
          </button>
        ))}
      </span>
    </div>
  );
}

const GRADIENTS = [
  ["#0f3a2e", "#2fe39a"],
  ["#0d2f33", "#3dd9c9"],
  ["#14302a", "#6fd6a8"],
  ["#0b2a2a", "#45c4b0"],
  ["#123a30", "#9be8c6"],
];

/** Unsplash сүрөтүнө керектүү өлчөмдү кошот (трафикти үнөмдөйт). Башка URL өзгөрбөйт. */
export function sized(src: string, w: number) {
  if (!src.startsWith("https://images.unsplash.com/")) return src;
  const base = src.split("?")[0];
  return `${base}?auto=format&fit=crop&w=${w}&q=72`;
}

/** Сүрөт: акырын пайда болот; жок же жүктөлбөсө — кооз градиент + эмоджи калыпча. */
export function Photo({
  src,
  alt,
  emoji,
  seed = 0,
  className = "",
  width = 800,
  eager = false,
}: {
  src?: string | null;
  alt: string;
  emoji: string;
  seed?: number;
  className?: string;
  width?: number;
  eager?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [a, b] = GRADIENTS[seed % GRADIENTS.length]!;
  if (src && !failed) {
    return (
      <img
        className={`photo ${loaded ? "loaded" : ""} ${className}`}
        src={sized(src, width)}
        srcSet={src.startsWith("https://images.unsplash.com/") ? `${sized(src, width)} 1x, ${sized(src, width * 2)} 2x` : undefined}
        alt={alt}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        ref={(el) => {
          if (el?.complete && el.naturalWidth > 0 && !loaded) setLoaded(true);
        }}
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <div className={`photo placeholder ${className}`} style={{ background: `linear-gradient(135deg, ${a}, ${b})` }} role="img" aria-label={alt}>
      <span aria-hidden>{emoji}</span>
    </div>
  );
}

export function Loading() {
  const { t } = useI18n();
  return (
    <div className="state" aria-busy="true">
      <div className="spinner" />
      <span className="sr-only">{t("common.loading")}</span>
    </div>
  );
}

export function SkeletonCards({ n = 4 }: { n?: number }) {
  return (
    <div className="grid">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="card skeleton" aria-hidden>
          <div className="sk-img" />
          <div className="sk-line" />
          <div className="sk-line short" />
        </div>
      ))}
    </div>
  );
}

export function ErrorState({ onRetry }: { onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <div className="state">
      <p>{t("common.error")}</p>
      {onRetry && <button className="btn" onClick={onRetry}>{t("common.retry")}</button>}
    </div>
  );
}

export function Empty({ icon, text, action }: { icon: ReactNode; text: string; action?: ReactNode }) {
  return (
    <div className="state empty">
      <div className="empty-icon" aria-hidden>{icon}</div>
      <p>{text}</p>
      {action}
    </div>
  );
}

// ---------- Toast ----------
const ToastCtx = createContext<(msg: string, kind?: "ok" | "err") => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ msg: string; kind: "ok" | "err"; id: number } | null>(null);
  const show = useCallback((msg: string, kind: "ok" | "err" = "ok") => setToast({ msg, kind, id: Date.now() }), []);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(id);
  }, [toast]);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div className="toast-host" aria-live="polite">
        {toast && <div key={toast.id} className={`toast ${toast.kind}`}>{toast.msg}</div>}
      </div>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);
