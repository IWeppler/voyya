"use client";

import { Activity, Home, Menu, Receipt, Store, type IconComponent } from "reicon-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { useLiveCounts } from "@/components/live-alerts";
import { useSidebar } from "@/components/sidebar";
import { isInSection } from "@/lib/sections";
import { cn } from "@/lib/utils";

const TABS: { href: string; label: string; icon: IconComponent }[] = [
  { href: "/", label: "Inicio", icon: Home },
  { href: "/live", label: "En vivo", icon: Activity },
  { href: "/orders", label: "Pedidos", icon: Receipt },
  { href: "/merchants", label: "Comercios", icon: Store },
];

const tabClass =
  "relative flex h-14 flex-col items-center justify-center gap-1 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset [&>svg]:transition-transform [&>svg]:duration-150 [&>svg]:ease-(--ease-out-strong) active:[&>svg]:scale-90";

/**
 * Barra de abajo en el celular: lo de todos los días a un toque, con el pulgar. «Más» abre el menú completo.
 * Cambiar de pestaña no se anima: se hace muchas veces por día. Lee la URL, así que va en un <Suspense>.
 */
export function MobileTabs() {
  const pathname = usePathname();
  const { mobileOpen, setMobileOpen } = useSidebar();
  const { unseenOrders, total } = useLiveCounts();
  const current = TABS.find((t) => isInSection(pathname, t.href));
  const badge: Record<string, number> = { "/": total - unseenOrders, "/live": unseenOrders };

  return (
    <nav
      aria-label="Accesos rápidos"
      data-mobile-tabs
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {TABS.map(({ href, label, icon: Icon }) => {
        const active = current?.href === href;
        const count = badge[href] ?? 0;
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(tabClass, active ? "font-medium text-foreground" : "text-muted-foreground")}
          >
            <Icon className="size-5" weight={active ? "Filled" : "Outline"} aria-hidden />
            {label}
            {count > 0 && (
              <span
                className={cn(
                  "absolute top-1 left-1/2 ml-1.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[0.625rem] font-semibold tabular-nums",
                  href === "/live" ? "bg-destructive text-white" : "bg-foreground text-background",
                )}
              >
                {count}
                <span className="sr-only">{href === "/live" ? " sin ver" : " por resolver"}</span>
              </span>
            )}
          </Link>
        );
      })}
      <button
        type="button"
        aria-controls="panel-sidebar"
        aria-expanded={mobileOpen}
        onClick={() => setMobileOpen(true)}
        className={cn(tabClass, current ? "text-muted-foreground" : "font-medium text-foreground")}
      >
        <Menu className="size-5" aria-hidden />
        Más
      </button>
    </nav>
  );
}
