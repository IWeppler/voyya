import { HomeOpen } from "@/components/home-open";
import { HomeSoon } from "@/components/home-soon";
import { getSiteInfo } from "@/lib/site-info";

/** Se arma en cada visita: la apertura del admin se ve enseguida y «Abierto» nunca queda viejo. */
export const dynamic = "force-dynamic";

export default async function HomePage() {
  return (await getSiteInfo()).open ? <HomeOpen /> : <HomeSoon />;
}
