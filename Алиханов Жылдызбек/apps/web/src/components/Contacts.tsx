import { Instagram, MessageCircle, Phone } from "lucide-react";
import { SITE } from "../config/site";
import { useI18n } from "../i18n";

/** Instagram, телефон жана WhatsApp баскычтары */
export function ContactButtons({ compact = false }: { compact?: boolean }) {
  const cls = `btn ${compact ? "small" : ""}`;
  return (
    <div className="row gap8 wrap contact-buttons">
      <a className={`${cls} insta`} href={SITE.instagramUrl} target="_blank" rel="noreferrer">
        <Instagram size={18} /> @{SITE.instagram}
      </a>
      <a className={cls} href={`tel:${SITE.phone}`}>
        <Phone size={18} /> {SITE.phoneDisplay}
      </a>
      <a className={`${cls} wa`} href={SITE.whatsappUrl} target="_blank" rel="noreferrer">
        <MessageCircle size={18} /> WhatsApp
      </a>
    </div>
  );
}

/** Ресторан ээлери үчүн "биз менен байланышыңыз" блогу */
export function ContactSection() {
  const { t } = useI18n();
  return (
    <section className="contact-card card">
      <div>
        <h2>{t("contact.title")}</h2>
        <p className="muted">{t("contact.text")}</p>
      </div>
      <ContactButtons />
    </section>
  );
}
