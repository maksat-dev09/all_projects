import { lazy, Suspense, useEffect, useState } from "react";
import { Link, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { CalendarCheck, Heart, Home as HomeIcon, Store, User, WifiOff } from "lucide-react";
import { useAuth } from "./auth/AuthContext";
import { useI18n } from "./i18n";
import { Loading } from "./components/ui";
import { LogoFull, LogoMark, Wordmark } from "./components/Logo";
import { ContactButtons } from "./components/Contacts";
import { Home } from "./pages/Home";
import { RestaurantPage } from "./pages/Restaurant";

// Сейрек ачылуучу барактар өзүнчө жүктөлөт (биринчи ачылуу ылдамыраак)
const Bookings = lazy(() => import("./pages/Bookings").then((m) => ({ default: m.Bookings })));
const Favorites = lazy(() => import("./pages/Favorites").then((m) => ({ default: m.Favorites })));
const Profile = lazy(() => import("./pages/Profile").then((m) => ({ default: m.Profile })));
const Panel = lazy(() => import("./pages/Panel").then((m) => ({ default: m.Panel })));

export function Logo() {
  return (
    <Link to="/" className="logo" aria-label="AjybekBooking — башкы бет">
      <LogoMark height={38} />
      <Wordmark height={20} />
    </Link>
  );
}

function Footer() {
  const { t } = useI18n();
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <LogoFull width={190} />
        <div className="stack" style={{ gap: 8 }}>
          <strong>{t("contact.footer")}</strong>
          <ContactButtons compact />
        </div>
        <span>
          © {new Date().getFullYear()} AjybekBooking · Бишкек · Сүрөттөр:{" "}
          <a href="https://unsplash.com/license" target="_blank" rel="noreferrer">Unsplash</a>
        </span>
      </div>
    </footer>
  );
}

function useOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
}

export function App() {
  const { t } = useI18n();
  const { user } = useAuth();
  const online = useOnline();
  const { pathname } = useLocation();
  const isStaff = !!user && (user.restaurants.length > 0 || user.role === "superadmin");

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  const nav = [
    { to: "/", icon: HomeIcon, label: t("nav.home"), end: true },
    { to: "/bookings", icon: CalendarCheck, label: t("nav.bookings") },
    { to: "/favorites", icon: Heart, label: t("nav.favorites") },
    ...(isStaff ? [{ to: "/panel", icon: Store, label: t("nav.panel") }] : []),
    { to: "/profile", icon: User, label: t("nav.profile") },
  ];

  return (
    <div className="app">
      <div className="bg-glow" aria-hidden />
      <a href="#main" className="skip-link">Мазмунга өтүү</a>
      <header className="topbar">
        <div className="container topbar-inner">
          <Logo />
          <nav className="topnav" aria-label="Негизги">
            {nav.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end}>{n.label}</NavLink>
            ))}
          </nav>
        </div>
      </header>

      {!online && (
        <div className="offline-bar" role="status">
          <WifiOff size={16} /> {t("common.offline")}
        </div>
      )}

      <main id="main" className="container main">
        <Suspense fallback={<Loading />}>
          {/* key — ар бир бетке өткөндө жумшак пайда болуу анимациясы */}
          <div className="page" key={pathname}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/r/:slug" element={<RestaurantPage />} />
            <Route path="/bookings" element={<Bookings />} />
            <Route path="/favorites" element={<Favorites />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/panel/*" element={<Panel />} />
            {/* "Бир шилтеме" фишкасы: ajybek.kg/<ресторан> */}
            <Route path="/:slug" element={<RestaurantPage />} />
          </Routes>
          </div>
        </Suspense>
      </main>

      <Footer />

      <nav className="bottomnav" aria-label="Негизги">
        {nav.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end}>
            <n.icon size={22} aria-hidden />
            <span>{n.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
