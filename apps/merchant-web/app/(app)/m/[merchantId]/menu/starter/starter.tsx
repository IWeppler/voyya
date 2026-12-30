"use client";

import type { MenuStarterStatus } from "@pedilo/api-client";
import { Check, Loader as LoaderCircle } from "reicon-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { posthog } from "@/lib/posthog";
import { draftPrice, type DraftRow, toDraftRows, toImportRow } from "@/lib/starter";
import { cn } from "@/lib/utils";

import { importStarter, starterCatalog, starterIdeas } from "../actions";
import { Shelf } from "./shelf";

const FAILED = "Se cortó la conexión. Probá de nuevo.";
/** La API importa hasta 2000 por vez. */
const IMPORT_BATCH = 1000;
const GROUP_BATCH = 3;
const PER_TYPE = [3, 5, 8, 12];

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Armar el catálogo inicial (ADR 0133): elegir qué vende → revisar lo propuesto → cargarlo. Lo que
 * queda sin precio se carga pausado y sale a la venta al ponérselo, desde la tabla del catálogo.
 */
export function Starter({
  merchantId,
  status,
  doneHref,
}: {
  merchantId: string;
  status: MenuStarterStatus;
  /** Adónde ir al terminar. */
  doneHref: string;
}) {
  const { ideas } = status;
  const [types, setTypes] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [perType, setPerType] = useState(5);
  const [groups, setGroups] = useState<string[]>(() => status.groups.filter((g) => g.suggested).map((g) => g.key));
  const [left, setLeft] = useState(ideas?.left ?? 0);
  const [progress, setProgress] = useState<string | null>(null);
  const [rows, setRows] = useState<DraftRow[] | null>(null);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ created: number; paused: number; skipped: number; photos: boolean } | null>(null);
  const top = useRef<HTMLDivElement>(null);

  const dirty = done === null && (rows !== null || progress !== null);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [dirty]);

  const wantsIdeas = ideas !== null && (types.length > 0 || notes.trim().length > 0);
  const nothingChosen = !wantsIdeas && groups.length === 0;

  const build = async () => {
    setError(null);
    const found: DraftRow[] = [];
    const failed: string[] = [];
    let message: string | null = null;
    if (wantsIdeas) {
      setProgress("Pensando tu carta…");
      const res = await starterIdeas(merchantId, { types, notes: notes.trim() || null, perType }).catch(() => ({ error: FAILED }));
      if ("error" in res) message = res.error;
      else {
        setLeft(res.left);
        found.push(...toDraftRows(res.rows, "idea", () => true));
      }
    }
    const chosen = status.groups.filter((g) => groups.includes(g.key));
    for (let i = 0; i < chosen.length; i += GROUP_BATCH) {
      const batch = chosen.slice(i, i + GROUP_BATCH);
      setProgress(`Buscando ${batch.map((g) => g.name.toLowerCase()).join(", ")}…`);
      const res = await starterCatalog(merchantId, batch.map((g) => g.key)).catch(() => []);
      for (const g of batch) {
        const rows = res.find((r) => r.group === g.key)?.rows;
        // Un kiosco arranca con lo que hoy se vende en supermercados; un bar elige sus pocas bebidas.
        if (rows) found.push(...toDraftRows(rows, g.key, (r) => status.packaged && (r.referencePriceMinor !== null || !status.referencePricesAt)));
        else failed.push(g.name);
      }
    }
    setProgress(null);
    if (failed.length > 0) message = [message, `No pudimos traer: ${failed.join(", ")}.`].filter(Boolean).join(" ");
    if (found.length === 0) return setError(message ?? "No encontramos productos nuevos: lo que elegiste ya está en tu catálogo.");
    setError(message);
    setRows(found);
    posthog.capture("menu_starter_built", { type_count: types.length, group_count: chosen.length, has_notes: notes.trim() !== "", row_count: found.length });
    top.current?.scrollIntoView({ block: "start" });
  };

  const load = async () => {
    if (!rows) return;
    const chosen = rows.filter((r) => r.include);
    setError(null);
    setImporting(true);
    const total = { created: 0, paused: 0, skipped: 0, photos: false };
    for (let i = 0; i < chosen.length; i += IMPORT_BATCH) {
      const batch = chosen.slice(i, i + IMPORT_BATCH);
      const res = await importStarter(merchantId, batch.map(toImportRow)).catch(() => ({ error: FAILED }));
      if ("error" in res) {
        setImporting(false);
        // Volver a intentar no duplica: la importación reconoce lo que ya se cargó.
        return setError(total.created > 0 ? `Se cargaron ${total.created}, pero faltan. ${res.error}` : res.error);
      }
      for (const r of res.result.rows) {
        const row = batch[r.index]!;
        if (r.action !== "create" || !r.productId) {
          total.skipped++;
          continue;
        }
        total.created++;
        if (draftPrice(row) === null) total.paused++;
        else if (row.catalog?.imageUrl) total.photos = true;
      }
    }
    setImporting(false);
    setDone(total);
    posthog.capture("menu_starter_imported", { created_count: total.created, paused_count: total.paused, excluded_count: rows.length - chosen.length });
  };

  if (done) {
    return (
      <div className="grid justify-items-start gap-4">
        <div className="grid gap-1">
          <h2 className="text-lg font-semibold tracking-tight">{done.created > 0 ? `Listo: ${plural(done.created, "producto cargado", "productos cargados")}` : "No había nada nuevo para cargar"}</h2>
          {done.paused > 0 && (
            <p className="text-pretty text-muted-foreground">
              {plural(done.paused, "quedó pausado porque no tiene", "quedaron pausados porque no tienen")} precio. En el catálogo tocá «Sin precio», completalo y sale a la venta en el momento.
            </p>
          )}
          {done.photos && <p className="text-muted-foreground">Las fotos se van poniendo solas en unos minutos. Podés seguir con otra cosa.</p>}
          {done.skipped > 0 && <p className="text-muted-foreground">{plural(done.skipped, "ya estaba en tu catálogo o tenía", "ya estaban en tu catálogo o tenían")} un dato inválido.</p>}
        </div>
        <Link href={doneHref} className={buttonVariants({ size: "lg" })}>
          {doneHref.startsWith("/alta") ? "Seguir con el alta" : "Ver el catálogo"}
        </Link>
      </div>
    );
  }

  return (
    <div ref={top} className="grid min-w-0 scroll-mt-16 gap-8">
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {rows ? (
        <Shelf rows={rows} setRows={setRows} importing={importing} onLoad={() => void load()} pricesAt={status.referencePricesAt} />
      ) : (
        <>
          {ideas && (
            <fieldset disabled={progress !== null} className="grid gap-4">
              <legend className="mb-1 text-base font-semibold">¿Qué comidas vendés?</legend>
              <Chips options={ideas.types.map((t) => ({ value: t.slug, label: t.name }))} value={types} onChange={setTypes} max={ideas.maxTypes} />
              {types.length >= ideas.maxTypes && <p className="text-muted-foreground">Hasta {ideas.maxTypes} por vez. Después podés armar más.</p>}
              <div className="grid max-w-prose gap-1.5">
                <Label htmlFor="starter-notes">
                  Contanos con tus palabras <span className="font-normal text-muted-foreground">(opcional)</span>
                </Label>
                <textarea
                  id="starter-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  maxLength={300}
                  rows={2}
                  placeholder="Hamburguesería con opciones vegetarianas y papas con cheddar"
                  className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:text-base"
                />
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2" role="group" aria-label="Cuántos productos de cada uno">
                <span className="font-medium">¿Cuántos de cada uno?</span>
                <div className="flex gap-1.5">
                  {PER_TYPE.filter((n) => n >= ideas.minPerType && n <= ideas.maxPerType).map((n) => (
                    <Chip key={n} on={perType === n} onClick={() => setPerType(n)} label={String(n)} mark={false} />
                  ))}
                </div>
              </div>
              {left < 1 && <p className="text-muted-foreground">Ya usaste todas las propuestas de comida de hoy. Mañana se renuevan.</p>}
            </fieldset>
          )}
          {status.groups.length > 0 && (
            <fieldset disabled={progress !== null} className="grid gap-3">
              <legend className="mb-1 text-base font-semibold">{status.packaged ? "¿Qué vendés?" : "¿Y bebidas?"}</legend>
              <p className="text-muted-foreground">
                {status.packaged
                  ? "Traemos del catálogo de Voyya los productos de cada grupo, con su foto y su código."
                  : "Las traemos del catálogo de Voyya, con su foto."}
              </p>
              <Chips options={status.groups.map((g) => ({ value: g.key, label: g.name }))} value={groups} onChange={setGroups} />
            </fieldset>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Button size="lg" onClick={() => void build()} disabled={progress !== null || nothingChosen || (wantsIdeas && left < 1)}>
              {progress ? "Armando…" : "Ver los productos"}
            </Button>
            {progress ? (
              <p role="status" className="flex items-center gap-2 text-muted-foreground">
                <LoaderCircle className="size-4 animate-spin" aria-hidden /> {progress}
              </p>
            ) : (
              <p className="text-muted-foreground">Los revisás antes de cargarlos.</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function Chip({ on, onClick, label, disabled, mark = true }: { on: boolean; onClick: () => void; label: string; disabled?: boolean; mark?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex min-h-12 items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-left text-sm font-medium transition-[background-color,border-color,color,scale] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.97] disabled:opacity-50 motion-reduce:active:scale-100",
        on ? "border-foreground bg-foreground text-background" : "hover:bg-muted",
      )}
    >
      {label}
      {mark && <Check aria-hidden strokeWidth={3} className={cn("size-4 shrink-0", !on && "invisible")} />}
    </button>
  );
}

function Chips({ options, value, onChange, max = Infinity }: { options: Array<{ value: string; label: string }>; value: string[]; onChange: (value: string[]) => void; max?: number }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))]">
      {options.map((o) => {
        const on = value.includes(o.value);
        return <Chip key={o.value} on={on} label={o.label} disabled={!on && value.length >= max} onClick={() => onChange(on ? value.filter((v) => v !== o.value) : [...value, o.value])} />;
      })}
    </div>
  );
}
