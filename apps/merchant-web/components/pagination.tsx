import { ChevronLeft, ChevronRight } from "reicon-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Página pedida en la URL (desde 1); lo que no sea un número válido es la primera. */
export const pageParam = (value: string | string[] | undefined) => {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 && n < 100_000 ? n : 1;
};

/** «1–8 de 201» con anterior y siguiente. No aparece si entra todo en una página. */
export function Pagination({ page, pageSize, total, label, href, scroll = false }: { page: number; pageSize: number; total: number; label: string; href: (page: number) => string; /** Volver arriba al cambiar: para listas más altas que la pantalla. */ scroll?: boolean }) {
  const last = Math.max(1, Math.ceil(total / pageSize));
  if (last === 1) return null;
  const current = Math.min(page, last);
  const step = (to: number, text: string, icon: React.ReactNode) => {
    const style = cn(buttonVariants({ variant: "outline", size: "icon" }));
    return to < 1 || to > last ? (
      <span aria-hidden className={cn(style, "opacity-40")}>{icon}</span>
    ) : (
      <Link href={href(to)} scroll={scroll} aria-label={text} title={text} className={style}>{icon}</Link>
    );
  };
  return (
    <nav aria-label={label} className="flex items-center justify-between gap-3 border-t pt-3 text-sm">
      <span className="text-muted-foreground tabular-nums">
        {(current - 1) * pageSize + 1}–{Math.min(current * pageSize, total)} de {total}
      </span>
      <span className="flex gap-1.5">
        {step(current - 1, "Anteriores", <ChevronLeft aria-hidden />)}
        {step(current + 1, "Siguientes", <ChevronRight aria-hidden />)}
      </span>
    </nav>
  );
}
