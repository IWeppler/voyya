"use client";

import { BookOpen, ChartBar, ClipboardList, type IconComponent, Menu, Store } from "reicon-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { usePanelCounts } from "@/app/(app)/m/[merchantId]/order-alerts";
import { type NavKey, sectionOf } from "@/components/merchant-nav";
import { useSidebar } from "@/components/sidebar";
import { cn } from "@/lib/utils";

/** Nombres cortos: entran cinco en un celular angosto sin achicar la letra. */
const TABS: { key: NavKey; label: string; icon: IconComponent; path: string }[] = [
  { key: "orders", label: "Pedidos", icon: ClipboardList, path: "/orders" },
  { key: "menu", label: "Catálogo", icon: BookOpen, path: "/menu" },
  { key: "reports", label: "Ventas", icon: ChartBar, path: "/reports" },
  { key: "store", label: "Comercio", icon: Store, path: "" },
];

const tabClass =
  "relative flex h-14 flex-1 flex-col items-center justify-center gap-1 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset [&>svg]:transition-transform [&>svg]:duration-150 [&>svg]:ease-(--ease-out-strong) active:[&>svg]:scale-90";

/**
 * Barra de abajo en el celular: lo de todos los días a un toque, con el pulgar. «Más» abre el menú completo.
 * Cambiar de sección no se anima: se hace muchas veces por día. Lee la URL, así que va en un <Suspense>.
 */
export function MobileTabs({ merchantId, enabled }: { merchantId: string; enabled: NavKey[] }) {
  const base = `/m/${merchantId}`;
  const section = sectionOf(usePathname(), base);
  const { mobileOpen, setMobileOpen } = useSidebar();
  const { unseen, active, claims } = usePanelCounts();
  const tabs = TABS.filter((t) => enabled.includes(t.key));
  const elsewhere = !tabs.some((t) => t.key === section);

  return (
    <nav
      aria-label="Accesos rápidos"
      data-mobile-tabs
      className="fixed inset-x-0 bottom-0 z-40 flex border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden print:hidden"
    >
      {tabs.map(({ key, label, icon: Icon, path }) => {
        const current = key === section;
        return (
          <Link
            key={key}
            href={base + path}
            aria-current={current ? "page" : undefined}
            className={cn(tabClass, current ? "font-medium text-foreground" : "text-muted-foreground")}
          >
            <Icon className="size-5" weight={current ? "Filled" : "Outline"} aria-hidden />
            {label}
            {/* Rojo si hay alguno sin ver; si no, cuántos están en curso. */}
            {key === "orders" && (unseen > 0 ? <Count n={unseen} label="sin ver" urgent /> : <Count n={active} label="en curso" />)}
          </Link>
        );
      })}
      <button
        type="button"
        aria-controls="panel-sidebar"
        aria-expanded={mobileOpen}
        onClick={() => setMobileOpen(true)}
        className={cn(tabClass, elsewhere ? "font-medium text-foreground" : "text-muted-foreground")}
      >
        <Menu className="size-5" aria-hidden />
        Más
        <Count n={claims} label="reclamos para resolver" urgent />
      </button>
    </nav>
  );
}

function Count({ n, label, urgent }: { n: number; label: string; urgent?: boolean }) {
  if (n === 0) return null;
  return (
    <span
      className={cn(
        "absolute top-1 left-1/2 ml-1.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1 text-xs font-semibold tabular-nums",
        urgent ? "bg-red-700 text-white" : "bg-foreground text-background",
      )}
    >
      {n}
      <span className="sr-only"> {label}</span>
    </span>
  );
}
