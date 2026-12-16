/**
 * AjybekBooking логотиби — ээсинин оригиналдык логотиби, өзгөртүүсүз.
 * Файлдар: public/brand/ (фону тунук PNG/WebP).
 * Анимациялар логонун өзүн өзгөртпөйт: жалтырак өтүү, жай калкуу, жумшак нур.
 */

/** Белги (A + календарь + капкак). Үстүнкү менюда колдонулат. */
export function LogoMark({ height = 36 }: { height?: number }) {
  return (
    <span className="logo-img shine" style={{ height, ["--mask" as string]: "url(/brand/logo-mark.webp)" }}>
      <img src="/brand/logo-mark.webp" alt="" height={height} width={Math.round(height * 1.6)} decoding="async" />
    </span>
  );
}

/** «AjybekBooking» жазуусу — оригиналдык шрифт жана түстөр менен. */
export function Wordmark({ height = 20 }: { height?: number }) {
  return (
    <img
      className="wordmark-img"
      src="/brand/logo-wordmark.webp"
      alt="AjybekBooking"
      height={height}
      width={Math.round(height * 6.67)}
      decoding="async"
    />
  );
}

/** Толук логотип (белги + жазуу + «БРОНДОО ОҢОЙ»). */
export function LogoFull({ width = 320, float = false }: { width?: number; float?: boolean }) {
  return (
    <span
      className={`logo-img shine logo-full ${float ? "float" : ""}`}
      style={{ width, ["--mask" as string]: "url(/brand/logo-full-640.webp)" }}
    >
      <img
        src="/brand/logo-full-640.webp"
        srcSet="/brand/logo-full-640.webp 640w, /brand/logo-full.webp 1200w"
        sizes={`${width}px`}
        alt="AjybekBooking — брондоо оңой"
        width={width}
        height={Math.round(width * 0.556)}
        decoding="async"
      />
    </span>
  );
}
