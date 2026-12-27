"use client";

import type { AdPackage } from "@pedilo/api-client";
import { AD_MAX_PACKAGES, adDurationLabel, AdPlacement, adSavingPercent } from "@pedilo/domain";
import { type FormState, initialFormState, minorToPesosInput, parsePesosToMinor } from "@pedilo/web-utils";
import { Plus, Trash6 as Trash2 } from "reicon-react";
import { useActionState, useState } from "react";

import { NativeSelect } from "@/components/native-select";
import { SubmitButton } from "@/components/submit-button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import { saveAdSettings } from "./actions";

interface Row {
  key: number;
  amount: string;
  unit: "hours" | "days";
  price: string;
  recommended: boolean;
}

const PLACES = [
  {
    placement: AdPlacement.BANNER,
    title: "Banner en el inicio",
    hint: "Una imagen grande en el inicio, debajo de la campaña o de las sugerencias de la hora.",
    slots: { name: "maxPerCity", label: "Banners a la vez por ciudad", max: 50 },
  },
  {
    placement: AdPlacement.FEATURED,
    title: "Destacado en la lista",
    hint: "El comercio en los primeros lugares de su ciudad.",
    slots: { name: "maxFeaturedPerCity", label: "Destacados a la vez por ciudad", max: 5 },
  },
] as const;

const toRow = (p: AdPackage, key: number): Row => ({
  key,
  amount: String(p.hours >= 48 && p.hours % 24 === 0 ? p.hours / 24 : p.hours),
  unit: p.hours >= 48 && p.hours % 24 === 0 ? "days" : "hours",
  price: minorToPesosInput(p.priceMinor),
  recommended: p.recommended,
});

/** Lo que se entiende de la fila; null en lo que falta o está mal. */
const parse = (r: Row) => {
  const amount = /^\d+$/.test(r.amount.trim()) ? Number(r.amount) : 0;
  const price = parsePesosToMinor(r.price) ?? null;
  return { hours: amount > 0 ? amount * (r.unit === "days" ? 24 : 1) : null, priceMinor: price !== null && Number.isFinite(price) ? price : null };
};

/**
 * Qué publicidad se vende (ADR 0106): en cada lugar, los paquetes de duración y precio, y cuántos
 * entran a la vez. Es lo que ve el comercio al elegir. Lo ya enviado o comprado conserva su precio.
 */
export function AdSettingsForm({ settings }: { settings: { packages: AdPackage[]; maxBannersPerCity: number; maxFeaturedPerCity: number } }) {
  const [state, formAction] = useActionState<FormState, FormData>(saveAdSettings, initialFormState);
  const err = state.fieldErrors ?? {};
  const [rows, setRows] = useState(() => ({
    BANNER: settings.packages.filter((p) => p.placement === AdPlacement.BANNER).map(toRow),
    FEATURED: settings.packages.filter((p) => p.placement === AdPlacement.FEATURED).map(toRow),
  }));
  const [slots, setSlots] = useState({ maxPerCity: String(settings.maxBannersPerCity), maxFeaturedPerCity: String(settings.maxFeaturedPerCity) });
  const [nextKey, setNextKey] = useState(100);

  const edit = (placement: AdPlacement, change: (rows: Row[]) => Row[]) => setRows((all) => ({ ...all, [placement]: change(all[placement]) }));
  const packages = PLACES.flatMap(({ placement }) => rows[placement].map((r) => ({ placement, ...parse(r), recommended: r.recommended })));

  return (
    <form action={formAction} className="grid gap-6">
      <div className="grid items-start gap-8 xl:grid-cols-2">
        {PLACES.map(({ placement, title, hint, slots: slot }) => {
          const mine = rows[placement];
          const parsed = mine.map(parse);
          const valid = parsed.flatMap((p) => (p.hours !== null && p.priceMinor !== null ? [{ hours: p.hours, priceMinor: p.priceMinor }] : []));
          return (
            <fieldset key={placement} className="grid min-w-0 gap-3">
              <legend className="sr-only">{title}</legend>
              <div>
                <h3 className="font-medium">{title}</h3>
                <p className="text-sm text-muted-foreground">{hint}</p>
              </div>
              {mine.length === 0 ? (
                <p className="rounded-lg border border-dashed px-3 py-4 text-sm text-muted-foreground">Sin paquetes, los comercios no ven esta opción. Agregá uno para venderla.</p>
              ) : (
                <ul className="divide-y rounded-lg border">
                  {mine.map((r, i) => {
                    const p = parsed[i]!;
                    const repeated = p.hours !== null && parsed.some((o, j) => j < i && o.hours === p.hours);
                    const saving = p.hours !== null && p.priceMinor !== null ? adSavingPercent({ hours: p.hours, priceMinor: p.priceMinor }, valid) : 0;
                    const name = p.hours !== null ? adDurationLabel(p.hours) : "paquete nuevo";
                    const set = (patch: Partial<Row>) => edit(placement, (all) => all.map((x) => (x.key === r.key ? { ...x, ...patch } : x)));
                    return (
                      <li key={r.key} className="grid gap-2 p-3">
                        <div className="flex items-center gap-2">
                          <Input
                            aria-label="Duración"
                            inputMode="numeric"
                            value={r.amount}
                            onChange={(e) => set({ amount: e.target.value })}
                            aria-invalid={(state.message && p.hours === null) || repeated ? true : undefined}
                            className="w-14 shrink-0 sm:w-16"
                          />
                          <NativeSelect aria-label="Horas o días" value={r.unit} onChange={(e) => set({ unit: e.target.value as Row["unit"] })} className="w-[5.5rem] shrink-0 sm:w-24">
                            <option value="hours">horas</option>
                            <option value="days">días</option>
                          </NativeSelect>
                          <div className="relative min-w-0 flex-1 sm:max-w-32">
                            <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm text-muted-foreground" aria-hidden>
                              $
                            </span>
                            <Input
                              aria-label={`Precio de ${name}, en pesos`}
                              inputMode="decimal"
                              value={r.price}
                              onChange={(e) => set({ price: e.target.value })}
                              aria-invalid={state.message && p.priceMinor === null ? true : undefined}
                              className="pl-6 tabular-nums"
                            />
                          </div>
                          <Button type="button" variant="ghost" size="icon" className="ml-auto" aria-label={`Quitar ${name}`} onClick={() => edit(placement, (all) => all.filter((x) => x.key !== r.key))}>
                            <Trash2 />
                          </Button>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={r.recommended}
                              onChange={(e) => edit(placement, (all) => all.map((x) => ({ ...x, recommended: x.key === r.key && e.target.checked })))}
                              className="size-4 accent-primary"
                            />
                            Recomendado
                          </label>
                          <span className={cn("text-muted-foreground", repeated && "text-destructive")}>
                            {repeated ? "Ya hay uno con esa duración" : saving > 0 ? `El comercio ve «Ahorrás ${saving}%»` : ""}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
              <div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={mine.length >= AD_MAX_PACKAGES}
                  onClick={() => {
                    setNextKey((k) => k + 1);
                    edit(placement, (all) => [...all, { key: nextKey, amount: "", unit: "days", price: "", recommended: false }]);
                  }}
                >
                  <Plus /> Agregar paquete
                </Button>
              </div>
              <label className="flex flex-wrap items-center gap-2 text-sm">
                {slot.label}
                <Input
                  name={slot.name}
                  type="number"
                  min={1}
                  max={slot.max}
                  value={slots[slot.name]}
                  onChange={(e) => setSlots((s) => ({ ...s, [slot.name]: e.target.value }))}
                  aria-invalid={err[slot.name] ? true : undefined}
                  className="w-20"
                />
                {err[slot.name] && <span className="text-destructive">{err[slot.name]}</span>}
              </label>
            </fieldset>
          );
        })}
      </div>
      <input type="hidden" name="packages" value={JSON.stringify(packages)} />
      {state.message && (
        <Alert variant="destructive">
          <AlertDescription>{err.packages ?? state.message}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton>Guardar precios</SubmitButton>
        {state.saved && <p className="text-sm text-muted-foreground">Guardado: los comercios ya ven estos precios. Lo enviado o comprado antes conserva el suyo.</p>}
      </div>
    </form>
  );
}
