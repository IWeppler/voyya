import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";

import { LiveAlerts } from "@/components/live-alerts";
import { MobileTabs } from "@/components/mobile-tabs";
import { MainNav, MainNavFallback } from "@/components/nav-link";
import { OrderSearch } from "@/components/order-search";
import { NAVBAR_TITLE_ID } from "@/components/page-header";
import { SidebarFrame, SidebarProvider, SidebarToggle } from "@/components/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { UserMenu } from "@/components/user-menu";
import arrow from "@/images/voyya-flecha.svg";
import { getCurrentAdmin } from "@/lib/api";

import { logout } from "../login/actions";

/**
 * Panel de admin, con la misma estructura que el de comercios: sidebar con las secciones
 * (colapsable a íconos) y la cuenta al pie; a la derecha, el navbar con el título de la página
 * (lo pone `PageHeader`). En celular están a mano las secciones de todos los días (`MobileTabs`) y el
 * sidebar es el menú completo, que sube desde «Más».
 */
export default function PanelLayout({ children }: LayoutProps<"/">) {
  return (
    <SidebarProvider>
      <div className="flex min-h-svh flex-1">
        <SidebarFrame>
          <div className="flex h-14 items-center gap-3 border-b pr-16 pl-4 md:px-4 md:group-data-[collapsed=true]/sidebar:justify-center md:group-data-[collapsed=true]/sidebar:px-0">
            <Link
              href="/"
              title="Voyya Admin"
              className="flex size-8 shrink-0 items-center justify-center rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <Image src={arrow} alt="Voyya Admin, inicio" width={25} height={26} unoptimized />
            </Link>
            <div className="grid min-w-0 md:group-data-[collapsed=true]/sidebar:hidden">
              <span className="truncate text-sm font-semibold">Voyya</span>
              <span className="text-xs text-muted-foreground">Admin</span>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto px-3 py-3 [scrollbar-width:thin] md:group-data-[collapsed=true]/sidebar:px-2">
            <Suspense fallback={<MainNavFallback />}>
              <MainNav />
            </Suspense>
          </div>
          <div className="border-t p-2">
            <Suspense fallback={<Skeleton className="h-12 w-full" />}>
              <CurrentUser />
            </Suspense>
          </div>
        </SidebarFrame>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center gap-2 border-b bg-background/95 px-3 pt-[env(safe-area-inset-top)] backdrop-blur max-md:pl-4 md:px-4">
            <SidebarToggle />
            <div id={NAVBAR_TITLE_ID} className="min-w-0 flex-1" />
            <OrderSearch />
            <LiveAlerts />
          </header>
          <main data-panel="true" className="group/panel mx-auto grid w-full max-w-5xl has-data-wide:max-w-[100rem] content-start gap-6 px-4 py-6 max-md:pb-[calc(var(--tabs)+1.5rem)] md:px-8">
            {children}
          </main>
        </div>
        <Suspense fallback={null}>
          <MobileTabs />
        </Suspense>
      </div>
    </SidebarProvider>
  );
}

/** Valida la sesión de admin en cada carga; si no es válida redirige al login. */
async function CurrentUser() {
  const me = await getCurrentAdmin();
  return <UserMenu email={me.email ?? me.id} logout={logout} />;
}
