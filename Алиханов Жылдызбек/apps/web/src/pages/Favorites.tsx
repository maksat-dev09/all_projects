import { Heart } from "lucide-react";
import { Link } from "react-router-dom";
import { useFavorites } from "../api/hooks";
import { useI18n } from "../i18n";
import { RestaurantCard } from "../components/RestaurantCard";
import { Empty, ErrorState, SkeletonCards } from "../components/ui";
import { LoginGate } from "./Bookings";

export function Favorites() {
  const { t } = useI18n();
  return (
    <>
      <h1 className="page-title">{t("nav.favorites")}</h1>
      <LoginGate>
        <List />
      </LoginGate>
    </>
  );
}

function List() {
  const { t } = useI18n();
  const { data, isLoading, isError, refetch } = useFavorites();
  if (isLoading) return <SkeletonCards n={2} />;
  if (isError || !data) return <ErrorState onRetry={() => refetch()} />;
  if (!data.items.length)
    return <Empty icon={<Heart size={36} />} text={t("fav.empty")} action={<Link className="btn primary" to="/">{t("my.find")}</Link>} />;
  return (
    <div className="grid">
      {data.items.map((r, i) => <RestaurantCard key={r.id} r={r} index={i} />)}
    </div>
  );
}
