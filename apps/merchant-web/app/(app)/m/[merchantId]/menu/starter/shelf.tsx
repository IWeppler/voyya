"use client";

import { normalizeSearch } from "@pedilo/domain";
import { BoxSearch, Check, Search } from "reicon-react";
import { memo, type PointerEvent, type MouseEvent, type ReactNode, useCallback, useMemo, useRef, useState } from "react";

import { MoneyInput } from "@/components/money-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { brandKey, brandsOf, bySection, catalogThumb, type DraftRow, draftSummary, isAdultOnly } from "@/lib/starter";
import { cn } from "@/lib/utils";

const DAY = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "numeric", timeZone: "America/Argentina/Cordoba" });
const PRESS = "transition-[background-color,border-color,color,scale] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] motion-reduce:active:scale-100";
const FOCUS = "outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

type SetRows = (update: (rows: DraftRow[] | null) => DraftRow[] | null) => void;
type Edit = (key: string, patch: Partial<DraftRow>) => void;

/**
 * Revisar lo propuesto como una góndola (ADR 0133): una sección por vez, y cada producto se pone o se
 * saca tocándolo. Son cientos y muchos el comercio no los tiene, así que todo apunta a ir rápido.
 */
export function Shelf({ rows, setRows, importing, onLoad, pricesAt }: { rows: DraftRow[]; setRows: SetRows; importing: boolean; onLoad: () => void; pricesAt: string | null }) {
  const sections = useMemo(() => bySection(rows), [rows]);
  const summary = useMemo(() => draftSummary(rows), [rows]);
  const [current, setCurrent] = useState(sections[0]!.name);
  const [query, setQuery] = useState("");
  const [brand, setBrand] = useState<string | null>(null);
  /** Lo último que se cambió de a muchos, para volver atrás. */
  const [undo, setUndo] = useState<{ text: string; before: Map<string, boolean> } | null>(null);
  const top = useRef<HTMLDivElement>(null);

  const index = sections.findIndex((s) => s.name === current);
  const section = sections[index]!;
  const next = sections[index + 1];
  const brands = useMemo(() => brandsOf(section.rows), [section.rows]);
  const which = brands.find((b) => b.key === brand)?.name ?? "todos";
  const words = normalizeSearch(query);
  const visible = useMemo(
    () => section.rows.filter((r) => (!brand || brandKey(r.catalog?.brand) === brand) && (!words || normalizeSearch(r.name).includes(words))),
    [section.rows, brand, words],
  );
  const dishes = visible.filter((r) => !r.catalog);
  const packaged = visible.filter((r) => r.catalog);
  const sold = pricesAt ? packaged.filter((r) => r.referencePriceMinor !== null) : packaged;
  const doubtful = pricesAt ? packaged.filter((r) => r.referencePriceMinor === null) : [];

  const edit = useCallback<Edit>(
    (key, patch) => {
      setUndo(null);
      setRows((all) => all?.map((r) => (r.key === key ? { ...r, ...patch } : r)) ?? null);
    },
    [setRows],
  );
  const setMany = (list: DraftRow[], include: boolean) => {
    const changed = new Map(list.filter((r) => r.include !== include).map((r) => [r.key, r.include]));
    if (changed.size === 0) return;
    setRows((all) => all?.map((r) => (changed.has(r.key) ? { ...r, include } : r)) ?? null);
    setUndo({ text: include ? `Elegiste ${changed.size}.` : `Quitaste ${changed.size}.`, before: changed });
  };
  const goTo = (name: string) => {
    setCurrent(name);
    setQuery("");
    setBrand(null);
    setUndo(null);
    top.current?.scrollIntoView({ block: "start" });
  };

  const load = (
    <Button size="lg" variant={next ? "outline" : "default"} onClick={onLoad} disabled={importing || summary.total === 0 || summary.invalid > 0} className="max-sm:flex-1">
      {importing ? "Cargando…" : summary.total === 0 ? "No elegiste ninguno" : `Cargar ${summary.total}`}
    </Button>
  );

  return (
    <div ref={top} className="grid scroll-mt-16 gap-4">
      {/* Secciones: se recorren de a una, como pasillos. */}
      {sections.length > 1 && (
        <nav aria-label="Secciones" className="-mx-4 flex gap-1 overflow-x-auto border-b px-4 [scrollbar-width:none] md:mx-0 md:px-0">
          {sections.map((s) => {
            const on = s.name === current;
            return (
              <button
                key={s.name}
                type="button"
                aria-current={on ? "true" : undefined}
                onClick={() => goTo(s.name)}
                className={cn("-mb-px min-h-11 shrink-0 rounded-t-lg border-b-2 px-3 text-sm font-medium", FOCUS, on ? "border-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}
              >
                {s.name} <span className="font-normal text-muted-foreground tabular-nums">{s.rows.filter((r) => r.include).length}</span>
              </button>
            );
          })}
        </nav>
      )}

      <fieldset disabled={importing} className="grid min-w-0 gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {section.rows.length > 12 && (
            <div className="relative basis-full sm:max-w-xs sm:flex-1">
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Buscar en ${current.toLowerCase()}`} aria-label={`Buscar en ${current}`} className="pl-8" />
            </div>
          )}
          <Button variant="outline" onClick={() => setMany(visible, false)} disabled={!visible.some((r) => r.include)}>
            Quitar {which}
          </Button>
          <Button variant="outline" onClick={() => setMany([...dishes, ...sold], true)} disabled={![...dishes, ...sold].some((r) => !r.include)}>
            Elegir {which}
          </Button>
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            {undo && (
              <>
                {undo.text}
                <button
                  type="button"
                  className={cn("min-h-9 rounded-md font-medium text-foreground underline underline-offset-4", FOCUS)}
                  onClick={() => {
                    setRows((all) => all?.map((r) => (undo.before.has(r.key) ? { ...r, include: undo.before.get(r.key)! } : r)) ?? null);
                    setUndo(null);
                  }}
                >
                  Deshacer
                </button>
              </>
            )}
          </p>
        </div>

        {brands.length > 1 && (
          <div role="group" aria-label="Marcas" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0.5">
            {[{ key: null, name: "Todas las marcas", count: 0 }, ...brands].map((b) => (
              <button
                key={b.key ?? ""}
                type="button"
                aria-pressed={brand === b.key}
                onClick={() => setBrand(brand === b.key ? null : b.key)}
                className={cn("min-h-9 shrink-0 rounded-full border px-3 text-sm pointer-coarse:min-h-10", PRESS, FOCUS, brand === b.key ? "border-foreground bg-foreground text-background" : "hover:bg-muted")}
              >
                {b.name} {b.count > 0 && <span className="tabular-nums opacity-60">{b.count}</span>}
              </button>
            ))}
          </div>
        )}

        {visible.length === 0 && <p className="py-10 text-center text-muted-foreground">No hay ninguno con ese nombre en {current.toLowerCase()}.</p>}
        {dishes.length > 0 && (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-3">
            {dishes.map((r) => (
              <Dish key={r.key} row={r} edit={edit} />
            ))}
          </ul>
        )}
        {sold.length > 0 && <Tiles rows={sold} edit={edit} />}
        {doubtful.length > 0 && (
          <section className="grid gap-3 pt-4" aria-labelledby="doubtful">
            <div className="grid gap-0.5">
              <h2 id="doubtful" className="font-semibold">
                ¿Tenés alguno de estos?
              </h2>
              <p className="text-sm text-pretty text-muted-foreground">No los encontramos a la venta en supermercados: algunos ya no se fabrican. Tocá los que tengas.</p>
            </div>
            <Tiles rows={doubtful} edit={edit} />
          </section>
        )}
      </fieldset>

      <div className="sticky bottom-[var(--tabs,0px)] z-10 -mx-4 grid gap-2 border-t bg-background px-4 py-3 sm:flex sm:flex-wrap sm:items-center sm:gap-x-4 md:mx-0 md:px-0">
        <div className="flex gap-2">
          {next && (
            <Button size="lg" onClick={() => goTo(next.name)} disabled={importing} className="max-sm:flex-1">
              Siguiente: {next.name.toLowerCase()}
            </Button>
          )}
          {load}
        </div>
        <p className="text-xs text-pretty text-muted-foreground tabular-nums" aria-live="polite">
          {summary.invalid > 0 ? (
            "Hay precios que no se entienden."
          ) : (
            <Summary total={summary.total} priced={summary.priced}>
              {pricesAt && section.rows.some((r) => r.referencePriceMinor !== null) && ` Precios de supermercado (Precios Claros, ${DAY.format(new Date(pricesAt))}): cambiá los que quieras.`}
            </Summary>
          )}
        </p>
      </div>
    </div>
  );
}

function Summary({ total, priced, children }: { total: number; priced: number; children: ReactNode }) {
  const paused = total - priced;
  return (
    <>
      {paused > 0 && `${paused} sin precio: ${paused === 1 ? "queda pausado" : "quedan pausados"} hasta que se lo pongas.`}
      {children}
    </>
  );
}

/**
 * Un toque pone o saca. Con mouse, además, se arrastra por encima de varios: todos quedan como el
 * primero. Con el dedo no, porque arrastrar es desplazar la página.
 */
function Tiles({ rows, edit }: { rows: DraftRow[]; edit: Edit }) {
  const paint = useRef(false);
  const mouse = useRef(false);
  const tile = (e: { target: EventTarget }) => (e.target as Element).closest<HTMLElement>("[data-tile]");
  const down = (e: PointerEvent) => {
    mouse.current = e.pointerType === "mouse";
    const el = tile(e);
    if (!mouse.current || e.button !== 0 || !el) return;
    paint.current = el.getAttribute("aria-pressed") !== "true";
    edit(el.dataset.tile!, { include: paint.current });
  };
  const over = (e: PointerEvent) => {
    const el = tile(e);
    if (e.pointerType !== "mouse" || !(e.buttons & 1) || !mouse.current || !el) return;
    if ((el.getAttribute("aria-pressed") === "true") !== paint.current) edit(el.dataset.tile!, { include: paint.current });
  };
  const click = (e: MouseEvent) => {
    const el = tile(e);
    // Con mouse ya cambió al apretar; `detail` 0 es el teclado o un lector de pantalla.
    if (el && (!mouse.current || e.detail === 0)) edit(el.dataset.tile!, { include: el.getAttribute("aria-pressed") !== "true" });
  };
  return (
    <ul
      onPointerDown={(e) => (tile(e) ? down(e) : (mouse.current = false))}
      onPointerOver={over}
      onClick={click}
      className="grid grid-cols-3 gap-x-2 gap-y-5 sm:grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] sm:gap-x-3"
    >
      {rows.map((r) => (
        <Tile key={r.key} row={r} edit={edit} />
      ))}
    </ul>
  );
}

function Mark({ on }: { on: boolean }) {
  return (
    <span aria-hidden className={cn("flex size-6 items-center justify-center rounded-full border", on ? "border-foreground bg-foreground text-background" : "border-foreground/30 bg-background")}>
      {on && <Check className="size-3.5" strokeWidth={3} />}
    </span>
  );
}

const Tile = memo(function Tile({ row: r, edit }: { row: DraftRow; edit: Edit }) {
  const image = r.catalog?.imageUrl;
  return (
    <li className="flex min-w-0 flex-col gap-1.5">
      <button type="button" data-tile={r.key} aria-pressed={r.include} className={cn("grid flex-1 content-start gap-1.5 rounded-xl text-left select-none", FOCUS)}>
        {/* Siempre blanco: las fotos de las cadenas vienen con ese fondo. */}
        <span className={cn("relative block aspect-square overflow-hidden rounded-xl border bg-white", r.include && "border-foreground")}>
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element -- sugerencia externa, solo vista previa
            <img
              src={catalogThumb(image)}
              alt=""
              loading="lazy"
              draggable={false}
              onError={(e) => (e.currentTarget.style.visibility = "hidden")}
              referrerPolicy="no-referrer"
              className={cn("size-full object-contain p-2 transition-[opacity,filter] duration-150", !r.include && "opacity-40 grayscale")}
            />
          ) : (
            <BoxSearch className="absolute inset-0 m-auto size-6 text-neutral-400" aria-hidden />
          )}
          <span className="absolute top-1.5 right-1.5">
            <Mark on={r.include} />
          </span>
          {isAdultOnly(r) && <span className="absolute bottom-1.5 left-1.5 rounded bg-neutral-900 px-1 text-xs font-medium text-white">+18</span>}
        </span>
        <span className={cn("line-clamp-3 text-xs text-pretty sm:text-sm", !r.include && "text-muted-foreground")}>{r.name}</span>
      </button>
      <PriceTag row={r} edit={edit} />
    </li>
  );
});

/** Lo que propuso la IA no tiene foto, y el nombre y los ingredientes se corrigen acá. */
const Dish = memo(function Dish({ row: r, edit }: { row: DraftRow; edit: Edit }) {
  const plain = "border-transparent bg-transparent px-1.5 hover:border-input";
  return (
    <li className={cn("grid content-start gap-1 rounded-xl border p-2.5", r.include ? "border-foreground" : "text-muted-foreground")}>
      <div className="flex items-center gap-1">
        <Input value={r.name} onChange={(e) => edit(r.key, { name: e.target.value })} maxLength={80} aria-label="Nombre" className={cn(plain, "font-medium")} />
        <button type="button" aria-pressed={r.include} aria-label={`Cargar ${r.name}`} onClick={() => edit(r.key, { include: !r.include })} className={cn("flex size-11 shrink-0 items-center justify-center rounded-lg", PRESS, FOCUS)}>
          <Mark on={r.include} />
        </button>
      </div>
      <Input value={r.description ?? ""} onChange={(e) => edit(r.key, { description: e.target.value })} maxLength={500} placeholder="Ingredientes (opcional)" aria-label={`Ingredientes de ${r.name}`} className={cn(plain, "text-muted-foreground")} />
      <div className="mt-1 max-w-36">
        <PriceTag row={r} edit={edit} />
      </div>
    </li>
  );
});

/** Etiqueta de góndola. Escribir un precio también lo elige. */
function PriceTag({ row: r, edit }: { row: DraftRow; edit: Edit }) {
  return (
    <label
      className={cn(
        "flex h-9 items-center rounded-md border pl-2 text-base font-semibold tabular-nums focus-within:ring-3 focus-within:ring-ring/50 pointer-coarse:h-10",
        !r.include ? "border-transparent bg-muted text-muted-foreground" : r.price ? "border-transparent bg-[#ffe14d] text-neutral-950" : "border-dashed border-foreground/50",
      )}
    >
      <span aria-hidden>$</span>
      <MoneyInput
        value={r.price}
        onChange={(e) => {
          const price = e.target.value.replace(/\D/g, "");
          edit(r.key, { price, ...(price && { include: true }) });
        }}
        placeholder="Precio"
        aria-label={`Precio de ${r.name}`}
        className="h-full min-w-0 border-0 bg-transparent px-1 text-base font-semibold shadow-none placeholder:font-normal focus-visible:ring-0 md:text-base dark:bg-transparent"
      />
    </label>
  );
}
