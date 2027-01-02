"use client";

import { Filter, HierarchySquare as ListTree } from "reicon-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export interface FilterOption {
  value: string;
  label: string;
}

/** Estado y sección, en un solo botón junto al buscador. Desde acá también se arman las secciones. */
export function CatalogFilters<S extends string>({
  statuses,
  status,
  onStatus,
  sections,
  section,
  onSection,
  results,
  onClear,
  onEditSections,
}: {
  statuses: Array<{ id: S; label: string; count: number }>;
  status: S;
  onStatus: (status: S) => void;
  /** La primera es «Todas las secciones». */
  sections: FilterOption[];
  section: string;
  onSection: (section: string) => void;
  results: number;
  /** Sin filtros puestos no hay nada que limpiar. */
  onClear: (() => void) | null;
  onEditSections: (() => void) | null;
}) {
  const [open, setOpen] = useState(false);
  const active = Number(status !== statuses[0]?.id) + Number(section !== sections[0]?.value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button type="button" variant="outline" aria-label={active > 0 ? `Filtros: ${active} en uso` : "Filtros"} />}>
        <Filter aria-hidden /> Filtros
        {active > 0 && (
          <span className="flex size-5 items-center justify-center rounded-full bg-foreground text-xs text-background tabular-nums" aria-hidden>
            {active}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] gap-4 p-4">
        <PopoverTitle className="sr-only">Filtros</PopoverTitle>
        <div className="grid gap-2">
          <p id="filtro-estado" className="font-medium">
            Estado
          </p>
          <div role="radiogroup" aria-labelledby="filtro-estado" className="flex flex-wrap gap-1.5">
            {statuses.map((s) => (
              <button
                key={s.id}
                type="button"
                role="radio"
                aria-checked={status === s.id}
                onClick={() => onStatus(s.id)}
                className={cn(
                  "rounded-full border px-3 py-1 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:py-2",
                  status === s.id ? "border-foreground bg-foreground text-background" : "hover:bg-muted",
                )}
              >
                {s.label} <span className="tabular-nums opacity-70">{s.count}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-2">
          <p className="font-medium">Sección</p>
          <Select items={sections} value={section} onValueChange={(v) => v && onSection(v)}>
            <SelectTrigger aria-label="Filtrar por sección" className="w-full data-[size=default]:h-9 pointer-coarse:data-[size=default]:h-11">
              <SelectValue />
            </SelectTrigger>
            <SectionItems options={sections} />
          </Select>
          {onEditSections && (
            <Button
              type="button"
              variant="ghost"
              className="justify-self-start px-2"
              onClick={() => {
                setOpen(false);
                onEditSections();
              }}
            >
              <ListTree aria-hidden /> Organizar secciones
            </Button>
          )}
        </div>
        <div className="flex gap-2 border-t pt-3">
          <Button type="button" variant="outline" disabled={!onClear} onClick={() => onClear?.()}>
            Limpiar
          </Button>
          <Button type="button" className="flex-1" onClick={() => setOpen(false)}>
            Ver {results} {results === 1 ? "producto" : "productos"}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function SectionItems({ options }: { options: FilterOption[] }) {
  return (
    <SelectContent align="start" alignItemWithTrigger={false} className="w-auto max-w-[min(20rem,calc(100vw-2rem))]">
      {options.map((o) => (
        <SelectItem key={o.value} value={o.value} className="py-1.5 pointer-coarse:py-2.5">
          {o.label}
        </SelectItem>
      ))}
    </SelectContent>
  );
}
