"use client";

import { formKey, type FormState, initialFormState } from "@pedilo/web-utils";
import type { DateRange } from "react-day-picker";
import { es } from "react-day-picker/locale";
import { Calendar as CalendarIcon, Trash6 as Trash2 } from "reicon-react";
import { useActionState, useState } from "react";

import { SubmitButton } from "@/components/submit-button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

type Closure = { id: string; startsOn: string; endsOn: string; reason: string };

const dateFormat = new Intl.DateTimeFormat("es-AR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const pretty = (d: string) => dateFormat.format(new Date(`${d}T12:00:00Z`));

const days = (from: string, to: string) => (from === to ? pretty(from) : `del ${pretty(from)} al ${pretty(to)}`);

/** Feriados y vacaciones (ADR 0018): días completos en los que el comercio no recibe pedidos. */
export function ClosuresEditor({
  closures,
  add,
  remove,
  disabled,
}: {
  closures: Closure[];
  add: (prev: FormState, formData: FormData) => Promise<FormState>;
  remove: (closureId: string) => Promise<FormState>;
  disabled?: boolean;
}) {
  const [state, addAction] = useActionState(async (prev: FormState, formData: FormData): Promise<FormState> => {
    // Los días viajan en campos ocultos, que el navegador no controla.
    if (!formData.get("startsOn")) return { message: "Elegí los días del cierre.", values: { reason: String(formData.get("reason") ?? "") } };
    return add(prev, formData);
  }, initialFormState);
  const v = state.values;

  return (
    <div className="grid gap-4">
      {closures.length === 0 ? (
        <p className="text-sm text-muted-foreground">No hay cierres cargados.</p>
      ) : (
        <ul className="grid gap-2">
          {closures.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm">
              <span>
                <span className="font-medium">{c.reason}</span> ·{" "}
                {days(c.startsOn, c.endsOn)}
              </span>
              {!disabled && (
                <form
                  action={async () => {
                    await remove(c.id);
                  }}
                >
                  <Button type="submit" size="sm" variant="ghost" aria-label={`Quitar cierre: ${c.reason}`}>
                    <Trash2 aria-hidden /> Quitar
                  </Button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}

      {!disabled && (
        // Al agregar uno, la lista crece y el formulario vuelve a empezar vacío.
        <form key={`${formKey(v)}-${closures.length}`} action={addAction} className="grid gap-3">
          {state.message && (
            <Alert variant="destructive">
              <AlertDescription>{state.message}</AlertDescription>
            </Alert>
          )}
          <div className="flex flex-wrap items-end gap-3">
            <div className="grid gap-1 text-sm">
              <span id="closure-days">Días</span>
              <DaysPicker labelledBy="closure-days" startsOn={v?.startsOn ?? ""} endsOn={v?.endsOn ?? ""} />
            </div>
            <label className="grid gap-1 text-sm">
              Motivo (lo ve el cliente)
              <Input name="reason" required minLength={2} maxLength={80} placeholder="Feriado" defaultValue={v?.reason ?? ""} className="w-48" />
            </label>
            <SubmitButton pendingText="Agregando…">Agregar cierre</SubmitButton>
          </div>
        </form>
      )}
    </div>
  );
}

const toDate = (iso: string) => new Date(`${iso}T00:00:00`);
const toIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Un día o varios seguidos, en un solo calendario. Viajan como `startsOn` y `endsOn`. */
function DaysPicker({ labelledBy, startsOn, endsOn }: { labelledBy: string; startsOn: string; endsOn: string }) {
  const [range, setRange] = useState({ from: startsOn, to: endsOn });
  const [open, setOpen] = useState(false);
  return (
    <>
      <input type="hidden" name="startsOn" value={range.from} />
      <input type="hidden" name="endsOn" value={range.to} />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger render={<Button type="button" variant="outline" aria-labelledby={labelledBy} aria-describedby="closure-days-value" className="min-w-48 justify-start font-normal" />}>
          <CalendarIcon className="text-muted-foreground" aria-hidden />
          <span id="closure-days-value" className={range.from ? undefined : "text-muted-foreground"}>
            {range.from ? days(range.from, range.to) : "Elegí uno o varios"}
          </span>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto">
          <DaysCalendar range={range} onChange={setRange} />
          <Button type="button" disabled={!range.from} onClick={() => setOpen(false)}>
            Listo
          </Button>
        </PopoverContent>
      </Popover>
    </>
  );
}

function DaysCalendar({ range, onChange }: { range: { from: string; to: string }; onChange: (range: { from: string; to: string }) => void }) {
  const [today] = useState(() => new Date());
  const selected: DateRange | undefined = range.from ? { from: toDate(range.from), to: toDate(range.to) } : undefined;
  return (
    <Calendar
      mode="range"
      locale={es}
      selected={selected}
      defaultMonth={selected?.from ?? today}
      disabled={{ before: today }}
      onSelect={(r: DateRange | undefined) => onChange(r?.from ? { from: toIso(r.from), to: toIso(r.to ?? r.from) } : { from: "", to: "" })}
    />
  );
}
