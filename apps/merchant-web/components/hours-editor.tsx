"use client";

import type { OpeningRange } from "@pedilo/api-client";
import { type FormState, initialFormState, WEEKDAYS_MONDAY_FIRST, weekdayLabel } from "@pedilo/web-utils";
import { Plus, X } from "reicon-react";
import { Fragment, startTransition, useActionState, useState } from "react";

import { SetupSubmit } from "@/components/setup/footer";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

interface DayState {
  open: boolean;
  split: boolean;
  r1: [string, string];
  r2: [string, string];
}

type Week = Record<number, DayState>;

const DEFAULT_DAY: DayState = { open: false, split: false, r1: ["09:00", "13:00"], r2: ["17:00", "21:00"] };

function toWeek(hours: OpeningRange[]): Week {
  const week: Week = {};
  for (const wd of WEEKDAYS_MONDAY_FIRST) {
    const ranges = hours.filter((h) => h.weekday === wd).sort((a, b) => a.opensAt.localeCompare(b.opensAt));
    const [first, second] = ranges;
    week[wd] = {
      open: ranges.length > 0,
      split: ranges.length > 1,
      r1: first ? [first.opensAt, first.closesAt] : DEFAULT_DAY.r1,
      r2: second ? [second.opensAt, second.closesAt] : DEFAULT_DAY.r2,
    };
  }
  return week;
}

function toRanges(week: Week): OpeningRange[] {
  return WEEKDAYS_MONDAY_FIRST.flatMap((wd) => {
    const d = week[wd]!;
    if (!d.open) return [];
    const ranges = [{ weekday: wd, opensAt: d.r1[0], closesAt: d.r1[1] }];
    if (d.split) ranges.push({ weekday: wd, opensAt: d.r2[0], closesAt: d.r2[1] });
    return ranges;
  });
}

/**
 * Horario semanal: por día, abierto/cerrado, un rango o horario cortado (dos rangos).
 * Un cierre anterior a la apertura (p. ej. 20:00–01:00) significa que cierra después de medianoche.
 */
export function HoursEditor({
  action,
  hours,
  disabled,
  setupBackHref,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  hours: OpeningRange[];
  disabled?: boolean;
  /** En el alta guiada: a dónde vuelve. Cambia los botones y propone copiar el lunes apenas se carga. */
  setupBackHref?: string;
}) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const [week, setWeek] = useState<Week>(() => toWeek(hours));
  const [dirty, setDirty] = useState(false);

  const update = (wd: number, patch: Partial<DayState>) => {
    setWeek((w) => ({ ...w, [wd]: { ...w[wd]!, ...patch } }));
    setDirty(true);
  };
  const copyMondayTo = (days: readonly number[]) => {
    setWeek((w) => {
      const next = { ...w };
      for (const wd of days) next[wd] = { ...w[1]!, r1: [...w[1]!.r1], r2: [...w[1]!.r2] };
      return next;
    });
    setDirty(true);
  };

  const copyButtons = (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => copyMondayTo([2, 3, 4, 5])}>
        Copiar lunes a martes–viernes
      </Button>
      <Button type="button" variant="outline" size="sm" onClick={() => copyMondayTo([2, 3, 4, 5, 6, 0])}>
        Copiar lunes a todos los días
      </Button>
    </>
  );

  return (
    // Se envía desde onSubmit (no con `action`) para evitar el reseteo automático del form de React 19,
    // que desmarca los checkboxes controlados aunque el estado diga lo contrario.
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        setDirty(false);
        startTransition(() => formAction(data));
      }}
      className="grid gap-4"
    >
      <input type="hidden" name="ranges" value={JSON.stringify(toRanges(week))} />
      {state.message && !(setupBackHref && dirty) && (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      )}
      {state.saved && !dirty && (
        <Alert>
          <AlertDescription>Horario guardado.</AlertDescription>
        </Alert>
      )}

      <fieldset disabled={disabled} className="divide-y border-y">
        <legend className="sr-only">Horario semanal</legend>
        {WEEKDAYS_MONDAY_FIRST.map((wd) => {
          const d = week[wd]!;
          const label = weekdayLabel(wd);
          return (
            <Fragment key={wd}>
              <div className="grid gap-x-4 gap-y-2 py-3 sm:min-h-16 sm:grid-cols-[9.5rem_1fr]">
                <label className="flex h-9 cursor-pointer items-center gap-3 justify-self-start text-sm font-medium pointer-coarse:h-11">
                  <Switch checked={d.open} onCheckedChange={(open) => update(wd, { open })} disabled={disabled} />
                  {label}
                </label>
                {d.open ? (
                  <div className="grid gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <TimeRange label={label} value={d.r1} onChange={(r1) => update(wd, { r1 })} disabled={disabled} />
                      {!d.split && !disabled && (
                        <Button type="button" variant="ghost" aria-label={`${label}: agregar segundo turno`} className="px-2 text-muted-foreground" onClick={() => update(wd, { split: true })}>
                          <Plus aria-hidden /> Otro turno
                        </Button>
                      )}
                    </div>
                    {d.split && (
                      <div className="flex flex-wrap items-center gap-2">
                        <TimeRange label={`${label}, segundo turno`} value={d.r2} onChange={(r2) => update(wd, { r2 })} disabled={disabled} />
                        {!disabled && (
                          <Button type="button" variant="ghost" size="icon" aria-label={`${label}: quitar segundo turno`} className="text-muted-foreground" onClick={() => update(wd, { split: false })}>
                            <X aria-hidden />
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <span className="flex items-center text-sm text-muted-foreground max-sm:hidden">Cerrado</span>
                )}
              </div>
              {setupBackHref && wd === 1 && d.open && <div className="flex flex-wrap gap-2 py-3">{copyButtons}</div>}
            </Fragment>
          );
        })}
      </fieldset>

      {!disabled && !setupBackHref && (
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pending}>
            {pending ? "Guardando…" : "Guardar horario"}
          </Button>
          {copyButtons}
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Si cerrás después de medianoche, poné la hora de cierre tal cual (por ejemplo 20:00 a 01:00).
      </p>
      {setupBackHref && <SetupSubmit backHref={setupBackHref} pending={pending} />}
    </form>
  );
}

/** Cada quince minutos. Una hora ya guardada que no caiga justo (23:59) se suma a la lista. */
const TIMES = Array.from({ length: 96 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`);
/** Con 24:00 se puede abrir el día entero: de 00:00 a 00:00 no es un horario válido. */
const CLOSING_TIMES = [...TIMES, "24:00"];

function TimeRange({
  label,
  value: [opens, closes],
  onChange,
  disabled,
}: {
  label: string;
  value: [string, string];
  onChange: (v: [string, string]) => void;
  disabled?: boolean | undefined;
}) {
  return (
    <div className="flex items-center gap-2">
      <TimeSelect times={TIMES} label={`${label}: abre`} value={opens} onChange={(t) => onChange([t, closes])} disabled={disabled} />
      <span className="text-sm text-muted-foreground">a</span>
      <TimeSelect times={CLOSING_TIMES} label={`${label}: cierra`} value={closes} onChange={(t) => onChange([opens, t])} disabled={disabled} />
    </div>
  );
}

function TimeSelect({ times, label, value, onChange, disabled }: { times: string[]; label: string; value: string; onChange: (t: string) => void; disabled?: boolean | undefined }) {
  const options = times.includes(value) ? times : [...times, value].sort();
  return (
    <Select value={value} onValueChange={(t: string | null) => t && onChange(t)} disabled={disabled}>
      <SelectTrigger aria-label={label} className="w-24 tabular-nums data-[size=default]:h-9 pointer-coarse:data-[size=default]:h-11">
        <SelectValue />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false} className="max-h-72 min-w-24 tabular-nums">
        {options.map((t) => (
          <SelectItem key={t} value={t} className="py-1.5 pointer-coarse:py-2.5">
            {t}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
