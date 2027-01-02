"use client";

import { Bank, Bell, Clock, CreditCard, type IconComponent, MapPoint, Printer, Store, Timer } from "reicon-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

const ITEMS: { label: string; icon: IconComponent; path: string; also?: string; approved?: boolean }[] = [
  { label: "Datos del comercio", icon: Store, path: "" },
  { label: "Dirección y envíos", icon: MapPoint, path: "/local", also: "/branches" },
  { label: "Horarios", icon: Clock, path: "/horarios" },
  { label: "Preparación y encargos", icon: Timer, path: "/encargos" },
  { label: "Medios de pago", icon: CreditCard, path: "/cobros" },
  { label: "Pagos y liquidaciones", icon: Bank, path: "/billing", approved: true },
  { label: "Avisos", icon: Bell, path: "/avisos", approved: true },
  { label: "Impresora", icon: Printer, path: "/impresora", approved: true },
];

/** Menú de «Mi comercio»: una columna a la izquierda; en pantallas angostas, una tira que se desliza. */
export function StoreNav({ merchantId, approved }: { merchantId: string; approved: boolean }) {
  const pathname = usePathname();
  const base = `/m/${merchantId}`;
  const list = useRef<HTMLUListElement>(null);

  // En la tira, la página actual puede quedar fuera de la vista.
  useEffect(() => {
    const ul = list.current;
    const current = ul?.querySelector<HTMLElement>("[aria-current]");
    if (ul && current) ul.scrollLeft = current.offsetLeft - (ul.clientWidth - current.offsetWidth) / 2;
  }, [pathname]);

  const under = (path: string) => pathname === base + path || pathname.startsWith(`${base}${path}/`);

  return (
    <nav aria-label="Mi comercio" className="min-w-0 max-lg:-mx-4 max-lg:border-b max-lg:md:-mx-8">
      <ul
        ref={list}
        className="relative flex gap-1 overflow-x-auto px-4 pb-3 [scrollbar-width:none] md:px-8 lg:sticky lg:top-20 lg:grid lg:gap-0.5 lg:overflow-visible lg:p-0"
      >
        {ITEMS.filter((i) => approved || !i.approved).map(({ label, icon: Icon, path, also }) => {
          const active = path === "" ? pathname === base : under(path) || (also !== undefined && under(also));
          return (
            <li key={path} className="shrink-0">
              <Link
                href={base + path}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm whitespace-nowrap transition-colors pointer-coarse:py-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset",
                  active ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                )}
              >
                <Icon className="size-4 shrink-0 max-lg:hidden" aria-hidden />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
