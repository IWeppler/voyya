import { Verified as BadgeCheck } from "reicon-react";
import Link from "next/link";
import { Suspense } from "react";

import { BillingNotice } from "@/components/billing-notice";
import { MerchantNav, type NavKey } from "@/components/merchant-nav";
import { MerchantStatusBadge } from "@/components/merchant-status-badge";
import { MobileTabs } from "@/components/mobile-tabs";
import { NAVBAR_TITLE_ID } from "@/components/page-header";
import { SidebarFrame, SidebarProvider, SidebarToggle } from "@/components/sidebar";
import { StrikesNotice } from "@/components/strikes-notice";
import { Skeleton } from "@/components/ui/skeleton";
import { UserMenu } from "@/components/user-menu";
import { getCurrentUser, getMyMerchant } from "@/lib/api";
import { getLaunchSteps, serverPending } from "@/lib/launch";
import { cn } from "@/lib/utils";

import { logout } from "../../../login/actions";
import { AvailabilityControl } from "./availability";
import { LaunchNavCount } from "./launch";
import { AlertBanner, ClaimsNavCount, ConnectionIndicator, NotificationBell, OrderAlertsProvider, SessionNotice } from "./order-alerts";

type Params = LayoutProps<"/m/[merchantId]">["params"];

/**
 * Panel de un comercio: sidebar con las secciones (Pedidos primero, colapsable a íconos) y la
 * cuenta al pie; a la derecha, el navbar con el título de la página (lo pone `PageHeader`) y la
 * campana de avisos. En celular están a mano las secciones de todos los días (`MobileTabs`) y el
 * sidebar es el menú completo, que sube desde «Más».
 * El aviso de pedidos nuevos queda visible en todas las páginas (SPEC §10).
 */
export default function MerchantLayout({ children, params }: LayoutProps<"/m/[merchantId]">) {
  return (
    <OrderAlertsProvider>
      <SidebarProvider>
        <div data-tabs-shell className="flex min-h-svh flex-1">
          <SidebarFrame>
            <Suspense fallback={<SidebarSkeleton />}>
              <Sidebar params={params} />
            </Suspense>
          </SidebarFrame>

          <div className="flex min-w-0 flex-1 flex-col has-data-strip:[--strip:2.75rem]">
            <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur max-md:pl-4 md:px-4">
              <SidebarToggle />
              <div id={NAVBAR_TITLE_ID} className="min-w-0 flex-1" />
              <Suspense fallback={null}>
                <Availability params={params} />
              </Suspense>
              <ConnectionIndicator />
              <NotificationBell />
            </header>
            <Suspense fallback={null}>
              <Billing params={params} />
            </Suspense>
            <main data-panel="true" className="group/panel mx-auto grid w-full grid-cols-1 max-w-[90rem] content-start gap-6 px-4 py-6 max-md:pb-[calc(var(--tabs)+1.5rem)] has-[[data-wide]]:max-w-[120rem] md:px-8 has-[[data-wide]]:md:px-5">
              <SessionNotice />
              <AlertBanner />
              <Suspense fallback={null}>
                <Strikes params={params} />
              </Suspense>
              {children}
            </main>
          </div>
          <Suspense fallback={null}>
            <Tabs params={params} />
          </Suspense>
        </div>
      </SidebarProvider>
    </OrderAlertsProvider>
  );
}

/** Abierto, con demora o pausado: solo con el comercio aprobado (ADR 0056). */
async function Availability({ params }: { params: Params }) {
  const { merchantId } = await params;
  const merchant = await getMyMerchant(merchantId);
  if (merchant.status !== "APPROVED") return null;
  return <AvailabilityControl merchantId={merchant.id} availability={merchant.availability} />;
}

/** Qué secciones tiene el comercio según su estado: sin aprobar no hay pedidos ni repartidores. */
function enabledSections(status: string): NavKey[] {
  const approved = status === "APPROVED";
  return [
    ...(approved ? (["orders"] as const) : []),
    "menu",
    "promotions",
    ...(approved ? (["banners", "couriers", "reports", "ratings"] as const) : []),
    ...(status !== "DRAFT" ? (["claims"] as const) : []),
    "store",
  ];
}

async function Tabs({ params }: { params: Params }) {
  const { merchantId } = await params;
  const merchant = await getMyMerchant(merchantId);
  return <MobileTabs merchantId={merchant.id} enabled={enabledSections(merchant.status)} />;
}

async function Strikes({ params }: { params: Params }) {
  const { merchantId } = await params;
  return <StrikesNotice merchantId={merchantId} />;
}

async function Billing({ params }: { params: Params }) {
  const { merchantId } = await params;
  return <BillingNotice merchantId={merchantId} />;
}

async function Sidebar({ params }: { params: Params }) {
  const { merchantId } = await params;
  const [merchant, me] = await Promise.all([getMyMerchant(merchantId), getCurrentUser()]);
  const approved = merchant.status === "APPROVED";
  // Pasos que faltan para ponerse en marcha (ADR 0101). Si algo falla, el menú sale igual, sin contador.
  const launch = approved ? await getLaunchSteps(merchant).catch(() => null) : null;

  return (
    <>
      <div className="flex h-14 items-center gap-3 border-b pr-16 pl-4 md:px-4 md:group-data-[collapsed=true]/sidebar:justify-center md:group-data-[collapsed=true]/sidebar:px-0">
        <Link
          href="/"
          title="Voyya Comercios"
          aria-label="Voyya Comercios, inicio"
          className={cn(
            "flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-sm text-sm font-bold",
            merchant.logoUrl ? "bg-muted" : "bg-foreground text-background",
          )}
        >
          {merchant.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- ya viene optimizada (WebP) desde la API
            <img src={merchant.logoUrl} alt="" className="size-full object-cover" />
          ) : (
            merchant.displayName.charAt(0).toUpperCase()
          )}
        </Link>
        <div className="grid min-w-0 justify-items-start md:group-data-[collapsed=true]/sidebar:hidden">
          <span className="flex min-w-0 max-w-full items-center gap-1 text-sm font-semibold">
            <span className="truncate">{merchant.displayName}</span>
            {approved && (
              <BadgeCheck weight="Filled" className="size-4 shrink-0 text-[#0095f6]" aria-label="Comercio aprobado" role="img" />
            )}
          </span>
          {approved ? (
            <span className="text-xs text-muted-foreground">Voyya Comercios</span>
          ) : (
            <MerchantStatusBadge status={merchant.status} />
          )}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-3 md:group-data-[collapsed=true]/sidebar:px-2">
        <MerchantNav
          merchantId={merchant.id}
          enabled={enabledSections(merchant.status)}
          badges={{ claims: <ClaimsNavCount />, ...(launch && { store: <LaunchNavCount serverPending={serverPending(launch)} /> }) }}
        />
      </div>
      <div className="border-t p-2">
        <UserMenu userId={me.id} email={me.email} phone={me.phone} logout={logout} />
      </div>
    </>
  );
}

function SidebarSkeleton() {
  return (
    <div className="grid gap-3 p-4">
      <Skeleton className="h-8 w-full" />
      <Skeleton className="mt-2 h-8 w-full" />
      <Skeleton className="h-8 w-full" />
      <Skeleton className="h-8 w-full" />
    </div>
  );
}
