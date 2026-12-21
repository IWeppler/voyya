import { HomeOpen } from "@/components/home-open";
import { HomeSoon } from "@/components/home-soon";
import { isOpenForOrders } from "@/lib/config";

/** Se arma en cada visita: cambia solo al llegar la fecha y «Abierto» nunca queda viejo. */
export const dynamic = "force-dynamic";

export default function HomePage() {
  return isOpenForOrders() ? <HomeOpen /> : <HomeSoon />;
}
