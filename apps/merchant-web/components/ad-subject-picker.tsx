"use client";

import type { AdSubject } from "@pedilo/api-client";
import { AdTarget, formatARS } from "@pedilo/domain";
import { Package, Search, Store, TicketPercent } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Tarjeta para elegir una opción: responde al toque, sin mover nada alrededor. */
export const choiceCard = (selected: boolean) =>
  cn(
    "rounded-xl border px-4 py-3 text-left transition-[background-color,border-color,box-shadow,transform] duration-150 ease-out focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none motion-safe:active:scale-[0.98] [@media(hover:hover)]:hover:bg-muted/50",
    selected && "border-primary bg-primary/5 ring-1 ring-primary",
  );

const KINDS = [
  { target: AdTarget.MERCHANT, icon: Store, label: "Mi comercio", hint: "Para que te conozcan. Abre tu carta." },
  { target: AdTarget.PRODUCT, icon: Package, label: "Un producto", hint: "Abre directo ese producto." },
  { target: AdTarget.OFFER, icon: TicketPercent, label: "Una oferta", hint: "Un descuento que ya tenés activo." },
] as const;

/** Cuántos se muestran sin buscar: para el resto está el buscador. */
const SHOWN = 8;
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export const sameSubject = (a: AdSubject, b: AdSubject) => a.target === b.target && a.id === b.id;

/** Primer paso de una publicidad (ADR 0106): qué querés promocionar. */
export function AdSubjectPicker({
  subjects,
  value,
  target,
  onTarget,
  onChange,
  merchantId,
}: {
  subjects: AdSubject[];
  value: AdSubject | null;
  target: AdTarget;
  onTarget: (target: AdTarget) => void;
  onChange: (subject: AdSubject) => void;
  merchantId: string;
}) {
  const [query, setQuery] = useState("");
  const all = subjects.filter((s) => s.target === target);
  const found = query.trim() ? all.filter((s) => plain(s.title).includes(plain(query.trim()))) : all;
  // El elegido siempre a la vista, aunque no esté entre los primeros.
  const shown = found.slice(0, SHOWN);
  const picked = value?.target === target && !shown.some((s) => sameSubject(s, value)) ? [value, ...shown] : shown;

  return (
    <div className="grid gap-5">
      <div role="group" aria-label="Qué querés promocionar" className="grid gap-2 sm:grid-cols-3">
        {KINDS.map(({ target: kind, icon: Icon, label, hint }) => (
          <button
            key={kind}
            type="button"
            aria-pressed={target === kind}
            onClick={() => {
              setQuery("");
              onTarget(kind);
            }}
            className={cn(choiceCard(target === kind), "flex items-start gap-3 sm:flex-col sm:gap-2")}
          >
            <Icon className={cn("mt-0.5 size-5 shrink-0", target === kind ? "text-primary" : "text-muted-foreground")} aria-hidden />
            <span className="grid gap-0.5">
              <span className="font-medium">{label}</span>
              <span className="text-sm text-pretty text-muted-foreground">{hint}</span>
            </span>
          </button>
        ))}
      </div>

      {target !== AdTarget.MERCHANT && all.length === 0 && (
        <div className="grid justify-items-start gap-3 rounded-xl border border-dashed px-4 py-5 text-sm">
          <p className="text-muted-foreground">
            {target === AdTarget.OFFER ? "No tenés ofertas activas. Creá una y volvé para promocionarla." : "No tenés productos disponibles en tu catálogo."}
          </p>
          <Link
            href={target === AdTarget.OFFER ? `/m/${merchantId}/promotions/new` : `/m/${merchantId}/menu`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            {target === AdTarget.OFFER ? "Crear una oferta" : "Ir al catálogo"}
          </Link>
        </div>
      )}

      {target !== AdTarget.MERCHANT && all.length > 0 && (
        <div className="grid gap-3">
          {all.length > SHOWN && (
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                type="search"
                aria-label={target === AdTarget.OFFER ? "Buscar una oferta" : "Buscar un producto"}
                placeholder={target === AdTarget.OFFER ? "Buscar una oferta" : "Buscar un producto"}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                // Enter busca, no envía el formulario.
                onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
                className="pl-9"
              />
            </div>
          )}
          <div role="group" aria-label={target === AdTarget.OFFER ? "Tus ofertas" : "Tus productos"} className="grid gap-2 sm:grid-cols-2">
            {picked.map((s) => {
              const selected = value !== null && sameSubject(s, value);
              return (
                <button key={s.id} type="button" aria-pressed={selected} onClick={() => onChange(s)} className={cn(choiceCard(selected), "flex min-w-0 items-center gap-3 p-2")}>
                  <span className="size-12 shrink-0 overflow-hidden rounded-lg bg-muted">
                    {/* eslint-disable-next-line @next/next/no-img-element -- imagen de la API */}
                    {s.imageUrl && <img src={s.imageUrl} alt="" loading="lazy" className="size-full object-cover" />}
                  </span>
                  <span className="grid min-w-0 gap-0.5">
                    <span className="truncate font-medium">{s.title}</span>
                    <span className="truncate text-sm text-muted-foreground tabular-nums">{s.detail ?? (s.priceMinor !== null ? formatARS(s.priceMinor) : "")}</span>
                  </span>
                </button>
              );
            })}
          </div>
          {found.length === 0 && <p className="text-sm text-muted-foreground">No encontramos nada con «{query.trim()}».</p>}
          {found.length > SHOWN && <p className="text-sm text-muted-foreground">Hay {found.length - SHOWN} más: buscalo por nombre.</p>}
        </div>
      )}
    </div>
  );
}
