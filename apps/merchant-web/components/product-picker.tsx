"use client";

import { formatARS, thumbnailUrl } from "@pedilo/domain";
import { Check, Search } from "reicon-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface PickerProduct {
  id: string;
  name: string;
  priceMinor: number;
  imageUrl: string | null;
}

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Elegir varios productos con foto y precio, buscando por nombre. Los elegidos quedan a la vista arriba. */
export function ProductPicker({ products, value, onChange, max }: { products: PickerProduct[]; value: ReadonlySet<string>; onChange: (ids: Set<string>) => void; max: number }) {
  const [query, setQuery] = useState("");
  // Los que ya estaban elegidos al abrir van primero; no se reordena mientras elige.
  const [first] = useState(value);
  const ordered = useMemo(() => [...products.filter((p) => first.has(p.id)), ...products.filter((p) => !first.has(p.id))], [products, first]);
  const q = plain(query.trim());
  const shown = q ? ordered.filter((p) => plain(p.name).includes(q)) : ordered;
  const allShown = shown.length > 0 && shown.every((p) => value.has(p.id));

  const toggle = (id: string) => {
    const next = new Set(value);
    if (!next.delete(id) && next.size < max) next.add(id);
    onChange(next);
  };
  const toggleShown = () => {
    const next = new Set(value);
    for (const p of shown) {
      if (allShown) next.delete(p.id);
      else if (next.size < max) next.add(p.id);
    }
    onChange(next);
  };

  if (products.length === 0) return <p className="rounded-xl border border-dashed px-4 py-5 text-sm text-muted-foreground">Todavía no cargaste productos.</p>;
  return (
    <div className="overflow-hidden rounded-xl border">
      <div className="flex flex-wrap items-center gap-2 border-b p-2">
        <div className="relative min-w-40 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            aria-label="Buscar un producto"
            placeholder="Buscar un producto"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            // Enter busca, no envía el formulario.
            onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
            className="pl-9"
          />
        </div>
        <Button type="button" variant="ghost" disabled={shown.length === 0} onClick={toggleShown}>
          {allShown ? "Quitar todos" : q ? "Elegir estos" : "Elegir todos"}
        </Button>
      </div>
      <ul className="max-h-80 overflow-y-auto overscroll-contain p-1" aria-label="Productos">
        {shown.map((p) => {
          const selected = value.has(p.id);
          return (
            <li key={p.id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={selected}
                onClick={() => toggle(p.id)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-lg p-2 text-left text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset [@media(hover:hover)]:hover:bg-muted/60",
                  selected && "bg-primary/5",
                )}
              >
                <span className={cn("grid size-5 shrink-0 place-items-center rounded-md border", selected && "border-primary bg-primary text-primary-foreground")}>
                  {selected && <Check className="size-3.5" aria-hidden />}
                </span>
                <span className="size-10 shrink-0 overflow-hidden rounded-lg bg-muted">
                  {/* eslint-disable-next-line @next/next/no-img-element -- imagen de la API */}
                  {p.imageUrl && <img src={thumbnailUrl(p.imageUrl)} alt="" loading="lazy" className="size-full object-cover" />}
                </span>
                <span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
                <span className="shrink-0 text-muted-foreground tabular-nums">{formatARS(p.priceMinor)}</span>
              </button>
            </li>
          );
        })}
        {shown.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">No encontramos nada con «{query.trim()}».</li>}
      </ul>
      <p className="border-t px-4 py-2.5 text-sm text-muted-foreground tabular-nums" aria-live="polite">
        {value.size === 0 ? "Ninguno elegido" : value.size === 1 ? "1 elegido" : `${value.size} elegidos`}
        {value.size >= max && ` · es el máximo`}
      </p>
    </div>
  );
}
