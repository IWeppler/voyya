"use client";

import { formatARS } from "@pedilo/domain";
import { COMMISSION_ENTRY_LABELS, formatDay } from "@pedilo/web-utils";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface Entry {
  id: string;
  kind: string;
  amountMinor: number;
  description: string;
  createdAt: string;
}

const PAGE = 10;
const time = new Intl.DateTimeFormat("es-AR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "America/Argentina/Buenos_Aires" });

/** Comisión, tarifa y promo ya se nombran en la descripción («Comisión pedido P-12»). */
const kindLabel = (kind: string) => (kind === "ADJUSTMENT" || kind === "AD_FEE" ? COMMISSION_ENTRY_LABELS[kind] : null);

/** Movimientos de la cuenta, por día, el más nuevo primero. Arranca con los últimos y el resto se pide. */
export function EntryList({ entries }: { entries: Entry[] }) {
  const [visible, setVisible] = useState(PAGE);
  const days: { day: string; entries: Entry[] }[] = [];
  for (const e of entries.slice(0, visible)) {
    const day = formatDay(e.createdAt);
    const last = days.at(-1);
    if (last?.day === day) last.entries.push(e);
    else days.push({ day, entries: [e] });
  }
  return (
    <div className="grid gap-5">
      {days.map((d) => (
        <section key={d.entries[0]!.id} className="grid gap-1">
          <h3 className="text-xs font-medium text-muted-foreground first-letter:uppercase">{d.day}</h3>
          <ul className="divide-y">
            {d.entries.map((e) => (
              <li key={e.id} className="flex items-baseline justify-between gap-4 py-2.5">
                <span className="grid min-w-0 gap-0.5">
                  <span>{e.description}</span>
                  <span className="text-xs text-muted-foreground">
                    {[time.format(new Date(e.createdAt)), kindLabel(e.kind)].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span className={cn("shrink-0 tabular-nums", e.amountMinor < 0 && "font-medium text-emerald-700")}>
                  {formatARS(e.amountMinor)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {entries.length > visible && (
        <Button type="button" variant="outline" className="justify-self-start" onClick={() => setVisible(entries.length)}>
          Ver los {entries.length - visible} anteriores
        </Button>
      )}
    </div>
  );
}
