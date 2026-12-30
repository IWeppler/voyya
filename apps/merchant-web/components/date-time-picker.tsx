"use client";

import { format, parse } from "date-fns";
import { es as esDateFns } from "date-fns/locale";
import { Calendar as CalendarIcon } from "reicon-react";
import { useState } from "react";
import { es } from "react-day-picker/locale";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** Cada media hora, y el último minuto del día para «hasta el domingo». */
const TIMES = [...Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`), "23:59"];
/** El día como fecha local del calendario, sin zona horaria de por medio. */
const toDay = (value: string) => parse(value.slice(0, 10), "yyyy-MM-dd", new Date());

/**
 * Fecha y hora con el calendario de shadcn. El valor es el de un `datetime-local`, `YYYY-MM-DDTHH:mm`
 * en hora de Argentina (lib/datetime.ts), y con `name` viaja en el formulario.
 */
export function DateTimePicker({
  id,
  name,
  value,
  onChange,
  min,
  "aria-invalid": invalid,
  "aria-describedby": describedBy,
}: {
  id: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  /** Con el mismo formato: los días anteriores no se pueden elegir. */
  min?: string;
  "aria-invalid"?: boolean | undefined;
  "aria-describedby"?: string | undefined;
}) {
  const [open, setOpen] = useState(false);
  const day = value.slice(0, 10);
  const time = value.slice(11, 16);
  const times = TIMES.includes(time) ? TIMES : [...TIMES, time].sort();
  return (
    <div className="flex flex-wrap gap-2">
      {name && <input type="hidden" name={name} value={value} />}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={<Button type="button" id={id} variant="outline" className="min-w-48 flex-1 justify-start font-normal sm:flex-none" aria-invalid={invalid} aria-describedby={describedBy} />}
        >
          <CalendarIcon className="text-muted-foreground" aria-hidden />
          <span className="first-letter:uppercase">{format(toDay(value), "EEE d 'de' MMM yyyy", { locale: esDateFns })}</span>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto">
          <Calendar
            mode="single"
            locale={es}
            required
            selected={toDay(value)}
            defaultMonth={toDay(value)}
            {...(min && { disabled: { before: toDay(min) } })}
            onSelect={(d: Date) => {
              onChange(`${format(d, "yyyy-MM-dd")}T${time}`);
              setOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
      <Select value={time} onValueChange={(t: string | null) => t && onChange(`${day}T${t}`)}>
        <SelectTrigger aria-label="Hora" className="w-28 tabular-nums data-[size=default]:h-9 pointer-coarse:data-[size=default]:h-11">
          <SelectValue />
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false} className="max-h-72 tabular-nums">
          {times.map((t) => (
            <SelectItem key={t} value={t} className="py-1.5 pointer-coarse:py-2.5">
              {t}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
