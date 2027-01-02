"use client";

import { Bicycle as Bike, BookOpen, ChartBar as ChartColumn, ClipboardList, type IconComponent as LucideIcon, Bullhorn as Megaphone, MessageQuestion as MessageSquareWarning, Star, Store, TicketPercent } from "reicon-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export type NavKey = "orders" | "menu" | "promotions" | "banners" | "couriers" | "reports" | "ratings" | "claims" | "store";

type Group = "operations" | "business" | "performance" | "settings";

/** Grupos del menú: una etiqueta chica arriba de cada uno (con el sidebar colapsado, solo un espacio). */
const GROUPS: { key: Group; label: string }[] = [
  { key: "operations", label: "Operaciones" },
  { key: "business", label: "Mi negocio" },
  { key: "performance", label: "Rendimiento" },
  { key: "settings", label: "Configuración" },
];

const ITEMS: { key: NavKey; label: string; icon: LucideIcon; path: string; group: Group }[] = [
  { key: "orders", label: "Pedidos", icon: ClipboardList, path: "/orders", group: "operations" },
  { key: "couriers", label: "Repartidores", icon: Bike, path: "/couriers", group: "operations" },
  { key: "claims", label: "Reclamos", icon: MessageSquareWarning, path: "/claims", group: "operations" },
  { key: "menu", label: "Catálogo", icon: BookOpen, path: "/menu", group: "business" },
  { key: "promotions", label: "Promociones", icon: TicketPercent, path: "/promotions", group: "business" },
  { key: "banners", label: "Publicidad", icon: Megaphone, path: "/banners", group: "business" },
  { key: "reports", label: "Estadísticas", icon: ChartColumn, path: "/reports", group: "performance" },
  { key: "ratings", label: "Calificaciones", icon: Star, path: "/ratings", group: "performance" },
  { key: "store", label: "Mi comercio", icon: Store, path: "", group: "settings" },
];

/**
 * En qué sección está una ruta. Las páginas de «Mi comercio» (/local, /horarios, /cobros…) no tienen
 * sección propia acá (están en `StoreNav`): lo que no es de otra sección es de ella.
 */
export const sectionOf = (pathname: string, base: string): NavKey =>
  ITEMS.find((i) => i.path && (pathname === base + i.path || pathname.startsWith(`${base}${i.path}/`)))?.key ?? "store";

/**
 * Navegación del panel de un comercio. `enabled` dice qué secciones tiene según su estado
 * (por ejemplo, sin aprobar no hay pedidos ni repartidores). «Mi comercio» agrupa datos, local y entregas,
 * perfil, avisos y plan y comisiones, así que queda activo en todas las rutas que no
 * son de otra sección. Con el sidebar colapsado se ven solo los íconos (el nombre queda para
 * lectores de pantalla y como tooltip).
 */
export function MerchantNav({
  merchantId,
  enabled,
  badges,
}: {
  merchantId: string;
  enabled: NavKey[];
  /** Algo al lado del nombre, p. ej. los pasos que faltan en «Mi comercio» (ADR 0101). */
  badges?: Partial<Record<NavKey, ReactNode>>;
}) {
  const pathname = usePathname();
  const base = `/m/${merchantId}`;
  const items = ITEMS.filter((i) => enabled.includes(i.key));
  const section = sectionOf(pathname, base);

  const link = (item: (typeof items)[number]) => {
    const active = section === item.key;
    const Icon = item.icon;
    return (
      <Link
        key={item.key}
        href={base + item.path}
        aria-current={active ? "page" : undefined}
        title={item.label}
        className={cn(
          "relative flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors pointer-coarse:py-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:group-data-[collapsed=true]/sidebar:justify-center md:group-data-[collapsed=true]/sidebar:px-0",
          active
            ? "bg-foreground font-medium text-background"
            : "text-muted-foreground hover:bg-muted hover:text-foreground",
        )}
      >
        <Icon className="size-4 shrink-0" aria-hidden />
        <span className="md:group-data-[collapsed=true]/sidebar:sr-only">{item.label}</span>
        {badges?.[item.key]}
      </Link>
    );
  };

  return (
    <nav aria-label="Secciones del comercio" className="grid gap-4">
      {GROUPS.map((group) => {
        const list = items.filter((i) => i.group === group.key);
        if (list.length === 0) return null;
        return (
          <div key={group.key} role="group" aria-labelledby={`nav-${group.key}`} className="grid gap-0.5">
            <p
              id={`nav-${group.key}`}
              className="px-3 pb-1 text-xs font-medium text-muted-foreground/80 md:group-data-[collapsed=true]/sidebar:sr-only"
            >
              {group.label}
            </p>
            {list.map(link)}
          </div>
        );
      })}
    </nav>
  );
}
