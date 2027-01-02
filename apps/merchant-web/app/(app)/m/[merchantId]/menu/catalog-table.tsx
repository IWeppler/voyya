"use client";

import type { Category, MenuProduct, MenuSection } from "@pedilo/api-client";
import { formatARS, needsPrice, thumbnailUrl } from "@pedilo/domain";
import { minorToPesosInput, parsePesosToMinor, withConnection } from "@pedilo/web-utils";
import { Copy, GallerySlash as ImageOff, Pen as Pencil, Search, Trash6 as Trash2, Undo as Undo2, X } from "reicon-react";
import Link from "next/link";
import { Fragment, useEffect, useMemo, useOptimistic, useRef, useState, useTransition } from "react";

import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

import { type BulkAction, bulkProducts, duplicateProduct, setProductPrice, toggleAvailability, applyReferencePrices } from "./actions";
import { CatalogFilters, SectionItems } from "./catalog-filters";
import { SectionsPanel } from "./sections-panel";

type Status = "all" | "active" | "unpriced" | "paused" | "archived";
/** Con el catálogo inicial (ADR 0133) puede haber más de mil: se dibujan de a tandas. */
const PAGE = 150;
const NO_SECTION = "none";

type TableAction = () => Promise<{ error: string } | null>;
/** Cambio de una fila que se ve al instante y se guarda de fondo. */
type QuickChange = { id: string } & Partial<Pick<MenuProduct, "available" | "priceMinor">>;

const STATUS_TABS: Array<{ id: Status; label: string }> = [
  { id: "all", label: "Todos" },
  { id: "active", label: "A la venta" },
  { id: "unpriced", label: "Sin precio" },
  { id: "paused", label: "Pausados" },
  { id: "archived", label: "Eliminados" },
];

function matchesStatus(p: MenuProduct, status: Status) {
  if (status === "archived") return !p.active;
  if (!p.active) return false;
  if (status === "active") return p.available;
  if (status === "unpriced") return needsPrice(p);
  if (status === "paused") return !p.available && !needsPrice(p);
  return true;
}

/** «2 variantes»; vacío si no hay. */
const plural = (n: number, one: string, many: string) => (n === 0 ? "" : `${n} ${n === 1 ? one : many}`);

/** Sin tildes ni mayúsculas, para que «cafe» encuentre «Café». */
const normalize = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Catálogo del comercio como tabla (ADR 0040): buscar, filtrar por sección y estado, elegir
 * varios para pausar / mover / eliminar juntos, y editar el precio sin entrar al producto.
 */
export function CatalogTable({
  merchantId,
  sections,
  products: savedProducts,
  productTypes,
  editable,
  priceable,
}: {
  merchantId: string;
  sections: MenuSection[];
  products: MenuProduct[];
  productTypes: Category[];
  editable: boolean;
  /** A cuántos sin precio se les puede poner el de supermercado (ADR 0134). */
  priceable: number;
}) {
  const [query, setQuery] = useState("");
  const [section, setSection] = useState<string>("all");
  const [status, setStatus] = useState<Status>("all");
  const [sectionsOpen, setSectionsOpen] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [, startQuick] = useTransition();
  const [products, applyQuick] = useOptimistic(savedProducts, (list, { id, ...change }: QuickChange) =>
    list.map((p) => (p.id === id ? { ...p, ...change } : p)),
  );

  const typeName = useMemo(() => new Map(productTypes.map((t) => [t.id, t.name])), [productTypes]);
  const sectionById = useMemo(() => new Map(sections.map((s) => [s.id, s])), [sections]);

  const sectionFilter = [
    { value: "all", label: "Todas las secciones" },
    ...sections.map((s) => ({ value: s.id, label: `${s.name}${s.active ? "" : " (oculta)"}` })),
    { value: NO_SECTION, label: "Sin sección" },
  ];

  const counts = useMemo(() => {
    const c: Record<Status, number> = { all: 0, active: 0, unpriced: 0, paused: 0, archived: 0 };
    for (const p of products) for (const t of STATUS_TABS) if (matchesStatus(p, t.id)) c[t.id]++;
    return c;
  }, [products]);

  const countBySection = useMemo(() => {
    const c: Record<string, number> = {};
    for (const p of products) if (p.active && p.sectionId) c[p.sectionId] = (c[p.sectionId] ?? 0) + 1;
    return c;
  }, [products]);
  const clearFilters = () => {
    setStatus("all");
    setSection("all");
  };

  const visible = useMemo(() => {
    const q = normalize(query.trim());
    return products.filter(
      (p) =>
        matchesStatus(p, status) &&
        (section === "all" || (section === NO_SECTION ? p.sectionId === null : p.sectionId === section)) &&
        (!q || normalize(p.name).includes(q) || normalize(p.description ?? "").includes(q) || (p.barcode ?? "").includes(q)),
    );
  }, [products, query, section, status]);

  // Agrupado por sección (en el orden del menú) cuando se ven todas; «Sin sección» al final.
  const groups = useMemo(() => {
    if (section !== "all") return [{ key: section, title: null as string | null, total: visible.length, rows: visible.slice(0, limit) }];
    const order = [...sections.map((s) => s.id), null];
    let room = limit;
    return order
      .map((id) => {
        const all = visible.filter((p) => p.sectionId === id);
        const rows = all.slice(0, room);
        room -= rows.length;
        return { key: id ?? NO_SECTION, title: id ? (sectionById.get(id)?.name ?? "") : "Sin sección", total: all.length, rows };
      })
      .filter((g) => g.rows.length > 0);
  }, [section, sections, sectionById, visible, limit]);

  // La selección solo cuenta lo que se ve: al filtrar no se actúa sobre filas ocultas.
  const visibleIds = useMemo(() => new Set(visible.map((p) => p.id)), [visible]);
  const chosen = [...selected].filter((id) => visibleIds.has(id));
  const allChosen = visible.length > 0 && chosen.length === visible.length;

  const toggleOne = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleAll = () => setSelected(allChosen ? new Set() : new Set(visible.map((p) => p.id)));

  const save = async (fn: TableAction): Promise<boolean> => {
    const { message } = await withConnection(async () => ({ message: (await fn())?.error }));
    if (message) setError(message);
    return !message;
  };
  const run = (fn: TableAction, after?: () => void) => {
    setError(null);
    startTransition(async () => {
      if (await save(fn)) after?.();
    });
  };
  /** Pausar y cambiar el precio: se ve ya, sin trabar las otras filas; si falla, vuelve atrás. */
  const quick = (change: QuickChange, fn: TableAction) => {
    setError(null);
    startQuick(async () => {
      applyQuick(change);
      await save(fn);
    });
  };
  const bulk = (action: BulkAction, sectionId?: string | null) =>
    run(() => bulkProducts(merchantId, chosen, action, sectionId), () => setSelected(new Set()));

  const [pricing, startPricing] = useTransition();
  const [priced, setPriced] = useState<string | null>(null);
  const canUseReference = priceable > 0 && !priced;
  const priceAll = () =>
    startPricing(async () => {
      setError(null);
      const res = await applyReferencePrices(merchantId).catch(() => ({ error: "Se cortó la conexión. Probá de nuevo." }));
      if ("error" in res) return setError(res.error);
      setPriced(
        res.updated === 0
          ? "Ninguno de los que faltan tiene precio de referencia: ponelos a mano."
          : `${res.updated === 1 ? "1 producto salió" : `${res.updated} productos salieron`} a la venta con precio de supermercado. Revisalos y cambiá los que quieras.`,
      );
    });

  const archivedView = status === "archived";

  return (
    <div className="grid gap-3">
      {/* Filtros */}
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nombre o código…"
            aria-label="Buscar producto"
            className="pl-8"
          />
        </div>
        <CatalogFilters
          statuses={STATUS_TABS.filter((t) => t.id !== "unpriced" || counts.unpriced > 0 || status === "unpriced").map((t) => ({ ...t, count: counts[t.id] }))}
          status={status}
          onStatus={setStatus}
          sections={sectionFilter}
          section={section}
          onSection={setSection}
          results={visible.length}
          onClear={status !== "all" || section !== "all" ? clearFilters : null}
          onEditSections={editable ? () => setSectionsOpen(true) : null}
        />
      </div>
      {editable && (
        <SectionsPanel merchantId={merchantId} sections={sections} counts={countBySection} open={sectionsOpen} onOpenChange={setSectionsOpen} />
      )}

      {/* Lo que está filtrado queda a la vista: si no, parece que faltan productos. */}
      {(status !== "all" || section !== "all") && (
        <div className="flex flex-wrap gap-1.5">
          {status !== "all" && <FilterChip label={STATUS_TABS.find((t) => t.id === status)!.label} onRemove={() => setStatus("all")} />}
          {section !== "all" && <FilterChip label={sectionFilter.find((s) => s.value === section)?.label ?? "Sección"} onRemove={() => setSection("all")} />}
        </div>
      )}

      {editable && counts.unpriced > 0 && status !== "unpriced" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted px-4 py-3 text-sm">
          <p className="text-pretty">
            <span className="font-medium">
              {counts.unpriced === 1 ? "Hay 1 producto sin precio." : `Hay ${counts.unpriced} productos sin precio.`}
            </span>{" "}
            No se ven en la app: al ponérselo salen a la venta.
          </p>
          <div className="flex flex-wrap gap-2">
            {canUseReference && (
              <Button size="sm" onClick={priceAll} disabled={pricing}>
                {pricing ? "Poniendo precios…" : "Usar precios de referencia"}
              </Button>
            )}
            <Button size="sm" variant={canUseReference ? "outline" : "default"} onClick={() => setStatus("unpriced")}>
              Ponerlos a mano
            </Button>
          </div>
        </div>
      )}
      {priced && (
        <p role="status" className="text-sm text-muted-foreground">
          {priced}
        </p>
      )}
      {editable && status === "unpriced" && counts.unpriced > 0 && (
        <p className="text-sm text-muted-foreground">Escribí el precio y apretá Enter: sale a la venta y pasás al siguiente.</p>
      )}

      {/* Barra de acciones masivas */}
      {editable && chosen.length > 0 && (
        <div className="sticky top-[calc(4rem+var(--strip,0px))] z-10 flex flex-wrap items-center gap-2 rounded-lg border bg-background p-2 text-sm shadow-sm">
          <span className="px-1 font-medium tabular-nums">
            {chosen.length} {chosen.length === 1 ? "seleccionado" : "seleccionados"}
          </span>
          {archivedView ? (
            <Button size="sm" variant="outline" disabled={pending} onClick={() => bulk("restore")}>
              <Undo2 /> Restaurar
            </Button>
          ) : (
            <>
              <Button size="sm" variant="outline" disabled={pending} onClick={() => bulk("pause")}>
                Pausar
              </Button>
              <Button size="sm" variant="outline" disabled={pending} onClick={() => bulk("resume")}>
                Reanudar
              </Button>
              <Select items={sectionFilter} value={null} disabled={pending} onValueChange={(v: string | null) => v && bulk("move", v === NO_SECTION ? null : v)}>
                <SelectTrigger aria-label="Mover a la sección" className="min-w-32 data-[size=default]:h-9 pointer-coarse:data-[size=default]:h-11">
                  <SelectValue placeholder="Mover a…" />
                </SelectTrigger>
                <SectionItems options={sectionFilter.slice(1)} />
              </Select>
              <ConfirmButton
                disabled={pending}
                label={<><Trash2 /> Eliminar</>}
                confirmLabel={`¿Eliminar ${chosen.length}?`}
                onConfirm={() => bulk("archive")}
              />
            </>
          )}
          <Button
            size="icon-sm"
            variant="ghost"
            className="ml-auto"
            aria-label="Quitar selección"
            onClick={() => setSelected(new Set())}
          >
            <X />
          </Button>
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {/* Tabla */}
      <div className="rounded-lg border md:overflow-x-auto">
        {editable && visible.length > 0 && (
          <label className="flex items-center gap-3 px-3 py-2.5 text-sm text-muted-foreground md:hidden">
            <Checkbox checked={allChosen} indeterminate={chosen.length > 0 && !allChosen} onChange={toggleAll} label="Elegir todos" />
            Elegir todos
          </label>
        )}
        {/* En el celular cada producto es una fila de dos renglones: nombre e interruptor, precio y acciones. */}
        <table className="block w-full text-sm md:table">
          <thead className="hidden bg-muted/50 md:table-header-group text-left text-xs text-muted-foreground">
            <tr>
              {editable && (
                <th className="w-10 px-3 py-2">
                  <Checkbox
                    checked={allChosen}
                    indeterminate={chosen.length > 0 && !allChosen}
                    onChange={toggleAll}
                    label="Elegir todos"
                    disabled={visible.length === 0}
                  />
                </th>
              )}
              <th className="w-14 px-2 py-2">
                <span className="sr-only">Imagen</span>
              </th>
              <th className="px-2 py-2 font-medium">Nombre</th>
              <th className="hidden px-2 py-2 font-medium md:table-cell">Categorías</th>
              <th className="px-2 py-2 font-medium">Precio de venta</th>
              {editable && <th className="px-2 py-2 text-center font-medium">{archivedView ? "" : "A la venta"}</th>}
              {editable && (
                <th className="px-2 py-2">
                  <span className="sr-only">Acciones</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody className="block md:table-row-group">
            {visible.length === 0 && (
              <tr className="block md:table-row">
                <td colSpan={7} className="block px-3 py-10 md:table-cell text-center text-muted-foreground">
                  {products.length === 0
                    ? "Todavía no hay productos. Creá el primero con «Nuevo producto»."
                    : status === "unpriced" && counts.unpriced === 0
                      ? "Listo: todos tus productos tienen precio."
                      : "No hay productos con estos filtros."}
                </td>
              </tr>
            )}
            {groups.map((g) => (
              <Fragment key={g.key}>
                {g.title !== null && (
                  <tr className="block border-t bg-muted/30 md:table-row">
                    <td colSpan={7} className="block px-3 py-1.5 md:table-cell text-xs font-medium text-muted-foreground">
                      {g.title} · {g.total}
                    </td>
                  </tr>
                )}
                {g.rows.map((p) => (
                  <ProductRow
                    key={p.id}
                    product={p}
                    merchantId={merchantId}
                    editable={editable}
                    selected={selected.has(p.id)}
                    onSelect={() => toggleOne(p.id)}
                    sectionName={p.sectionId ? sectionById.get(p.sectionId)?.name : undefined}
                    sectionHidden={p.sectionId ? sectionById.get(p.sectionId)?.active === false : false}
                    typeName={p.categoryId && typeName.get(p.categoryId) !== sectionById.get(p.sectionId ?? "")?.name ? typeName.get(p.categoryId) : undefined}
                    run={run}
                    quick={quick}
                    busy={pending}
                  />
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
        {visible.length > limit && (
          <div className="border-t p-2">
            <Button variant="ghost" className="w-full" onClick={() => setLimit(limit + PAGE)}>
              Ver más ({visible.length - limit})
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <button
      type="button"
      onClick={onRemove}
      aria-label={`Quitar filtro: ${label}`}
      className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-sm outline-none hover:bg-muted/70 focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:py-2"
    >
      {label} <X className="size-3.5" aria-hidden />
    </button>
  );
}

function ProductRow({
  product: p,
  merchantId,
  editable,
  selected,
  onSelect,
  sectionName,
  sectionHidden,
  typeName,
  run,
  quick,
  busy,
}: {
  product: MenuProduct;
  merchantId: string;
  editable: boolean;
  selected: boolean;
  onSelect: () => void;
  sectionName: string | undefined;
  sectionHidden: boolean;
  typeName: string | undefined;
  run: (fn: TableAction, after?: () => void) => void;
  quick: (change: QuickChange, fn: TableAction) => void;
  busy: boolean;
}) {
  const editHref = `/m/${merchantId}/menu/products/${p.id}`;
  const unpriced = needsPrice(p);
  const details = [plural(p.variants.length, "variante", "variantes"), plural(p.modifierGroups.length, "grupo de opciones", "grupos de opciones")]
    .filter(Boolean)
    .join(" · ");
  return (
    <tr
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-1 border-t px-3 py-2 align-middle md:table-row",
        selected && "bg-primary/5",
        !p.active && "opacity-60",
      )}
    >
      {editable && (
        <td className="md:px-3 md:py-2">
          <Checkbox checked={selected} onChange={onSelect} label={`Elegir ${p.name}`} />
        </td>
      )}
      <td className="md:px-2 md:py-2">
        <Link href={editHref} tabIndex={-1} aria-hidden>
          {p.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- ya viene optimizada (WebP) desde la API
            <img src={thumbnailUrl(p.imageUrl)} alt="" loading="lazy" className="size-10 rounded-md object-cover" />
          ) : (
            <div className="grid size-10 place-items-center rounded-md bg-muted text-muted-foreground">
              <ImageOff className="size-4" />
            </div>
          )}
        </Link>
      </td>
      <td className="min-w-0 grow basis-[calc(100%-10rem)] md:max-w-72 md:px-2 md:py-2">
        <Link href={editHref} className="text-base font-medium hover:underline md:text-sm pointer-coarse:-my-2 pointer-coarse:py-2">
          {p.name}
        </Link>
        <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
          {details && <span>{details}</span>}
          {p.ageRestricted && <Badge variant="outline">+18</Badge>}
          {!p.imageUrl && p.active && !unpriced && <span className="text-amber-600 dark:text-amber-500">Sin foto</span>}
        </div>
      </td>
      <td className="hidden px-2 py-2 md:table-cell">
        <div className="flex flex-wrap gap-1">
          {sectionName ? (
            <Badge variant="secondary">
              {sectionName}
              {sectionHidden && " (oculta)"}
            </Badge>
          ) : (
            <span className="text-xs text-muted-foreground">Sin sección</span>
          )}
          {typeName && <Badge variant="outline">{typeName}</Badge>}
        </div>
      </td>
      <td className="max-md:order-1 md:px-2 md:py-2">
        {p.variants.length > 0 || !editable || !p.active ? (
          <span className="tabular-nums">
            {p.variants.length > 0 ? `desde ${formatARS(p.fromPriceMinor)}` : formatARS(p.priceMinor)}
          </span>
        ) : (
          <PriceInput
            key={p.priceMinor}
            name={p.name}
            priceMinor={p.priceMinor}
            onSave={(minor) =>
              unpriced && !p.available
                ? quick({ id: p.id, priceMinor: minor, available: true }, () => setProductPrice(merchantId, p.id, minor))
                : quick({ id: p.id, priceMinor: minor }, () => setProductPrice(merchantId, p.id, minor))
            }
            unpriced={unpriced && !p.available}
          />
        )}
      </td>
      {editable && (
        <td className={cn("text-center md:px-2 md:py-2", !p.active && "max-md:hidden")}>
          {p.active && (
            <Switch
              checked={p.available}
              disabled={busy || (unpriced && !p.available)}
              title={unpriced && !p.available ? "Ponele un precio para sacarlo a la venta" : undefined}
              label={p.available ? `Pausar ${p.name}` : `Reanudar ${p.name}`}
              onChange={() => quick({ id: p.id, available: !p.available }, () => toggleAvailability(merchantId, p.id, !p.available))}
            />
          )}
        </td>
      )}
      {editable && (
        <td className="max-md:order-2 max-md:ml-auto md:px-2 md:py-2">
          <div className="flex justify-end gap-0.5">
            {p.active ? (
              <>
                <Link
                  href={editHref}
                  className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
                  aria-label={`Editar ${p.name}`}
                  title="Editar"
                >
                  <Pencil />
                </Link>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  // En el celular no está: se duplica desde la edición del producto.
                  className="max-md:hidden"
                  disabled={busy}
                  aria-label={`Duplicar ${p.name}`}
                  title="Duplicar"
                  onClick={() => run(() => duplicateProduct(merchantId, p.id))}
                >
                  <Copy />
                </Button>
                <ConfirmButton
                  icon
                  disabled={busy}
                  label={<Trash2 />}
                  ariaLabel={`Eliminar ${p.name}`}
                  confirmLabel="¿Eliminar?"
                  onConfirm={() => run(() => bulkProducts(merchantId, [p.id], "archive"))}
                />
              </>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => run(() => bulkProducts(merchantId, [p.id], "restore"))}
              >
                <Undo2 /> Restaurar
              </Button>
            )}
          </div>
        </td>
      )}
    </tr>
  );
}

/** Precio editable en la fila: se guarda al salir del campo o con Enter (que pasa al siguiente sin precio); Escape lo deshace. */
function PriceInput({ name, priceMinor, unpriced, onSave }: { name: string; priceMinor: number; unpriced: boolean; onSave: (minor: number) => void }) {
  const initial = unpriced ? "" : minorToPesosInput(priceMinor);
  const [value, setValue] = useState(initial);
  const parsed = parsePesosToMinor(value);
  const invalid = parsed === undefined || Number.isNaN(parsed);

  const commit = () => {
    if (invalid) return setValue(initial);
    if (parsed !== priceMinor) onSave(parsed);
  };

  return (
    <div className="relative w-32">
      <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground">$</span>
      <Input
        inputMode="decimal"
        value={value}
        aria-label={`Precio de ${name}`}
        aria-invalid={(invalid && value !== initial) || undefined}
        placeholder={unpriced ? "Precio" : undefined}
        data-unpriced={unpriced || undefined}
        onChange={(e) => setValue(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            // Se busca antes de guardar: al tener precio, esta fila se va de «Sin precio».
            const waiting = unpriced ? [...document.querySelectorAll<HTMLInputElement>("input[data-unpriced]")] : [];
            const next = waiting[waiting.indexOf(e.currentTarget) + 1];
            e.currentTarget.blur();
            next?.focus();
          }
          if (e.key === "Escape") {
            setValue(initial);
            requestAnimationFrame(() => (e.target as HTMLInputElement).blur());
          }
        }}
        className="pl-6 tabular-nums"
      />
    </div>
  );
}

function Checkbox({
  checked,
  indeterminate = false,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  indeterminate?: boolean;
  onChange: () => void;
  label: string;
  disabled?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    <input
      ref={ref}
      type="checkbox"
      checked={checked}
      onChange={onChange}
      aria-label={label}
      disabled={disabled}
      className="size-4 cursor-pointer accent-foreground align-middle pointer-coarse:size-6"
    />
  );
}

function Switch({
  checked,
  onChange,
  label,
  title,
  disabled,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
  title?: string | undefined;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={title ?? (checked ? "A la venta · tocá para pausar" : "Pausado · tocá para reanudar")}
      disabled={disabled}
      onClick={onChange}
      className={cn(
        "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors after:absolute after:-inset-3 disabled:opacity-50 pointer-coarse:h-7 pointer-coarse:w-12",
        checked ? "bg-emerald-600" : "bg-muted-foreground/30",
      )}
    >
      <span
        className={cn(
          "inline-block size-4 rounded-full bg-white shadow transition-transform pointer-coarse:size-6",
          checked ? "translate-x-4.5 pointer-coarse:translate-x-5.5" : "translate-x-0.5",
        )}
      />
    </button>
  );
}

/** Dos toques para eliminar: el primero pide confirmación y se desarma solo a los 3 segundos. */
function ConfirmButton({
  label,
  confirmLabel,
  ariaLabel,
  onConfirm,
  disabled,
  icon = false,
}: {
  label: React.ReactNode;
  confirmLabel: string;
  ariaLabel?: string;
  onConfirm: () => void;
  disabled?: boolean;
  icon?: boolean;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(t);
  }, [armed]);
  return armed ? (
    <Button
      size="sm"
      variant="destructive"
      disabled={disabled}
      onClick={() => {
        setArmed(false);
        onConfirm();
      }}
    >
      {confirmLabel}
    </Button>
  ) : (
    <Button
      size={icon ? "icon-sm" : "sm"}
      variant={icon ? "ghost" : "outline"}
      disabled={disabled}
      aria-label={ariaLabel}
      title={icon ? "Eliminar" : undefined}
      onClick={() => setArmed(true)}
      className={icon ? "text-muted-foreground hover:text-destructive" : undefined}
    >
      {label}
    </Button>
  );
}
