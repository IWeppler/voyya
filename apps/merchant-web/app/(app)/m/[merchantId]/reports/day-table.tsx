"use client";

import { formatARS } from "@pedilo/domain";

import { useShowMore } from "@/components/show-more";

export interface DayRow {
  date: string;
  label: string;
  orders: number;
  salesMinor: number;
  commissionMinor: number;
  netMinor: number;
  cumulativeNetMinor: number;
}

/** Día por día, del más nuevo al más viejo: los últimos a la vista y el resto con «Ver más». */
export function DayTable({ days }: { days: DayRow[] }) {
  const { shown, button } = useShowMore(days.length);
  return (
    <div className="grid gap-2">
      <div className="overflow-x-auto">
        <table className="w-full text-sm whitespace-nowrap">
          <thead className="text-muted-foreground">
            <tr>
              {["Día", "Pedidos", "Ventas", "Cargos", "Neto", "Acumulado"].map((h, i) => (
                <th key={h} scope="col" className={i === 0 ? "py-2 pr-4 text-left font-medium" : "py-2 pl-4 text-right font-medium"}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {days.slice(0, shown).map((d) => (
              <tr key={d.date} className="border-t">
                <td className="py-2 pr-4">{d.label}</td>
                <td className="py-2 pl-4 text-right">{d.orders}</td>
                <td className="py-2 pl-4 text-right">{formatARS(d.salesMinor)}</td>
                <td className="py-2 pl-4 text-right">{formatARS(d.commissionMinor)}</td>
                <td className="py-2 pl-4 text-right font-medium">{formatARS(d.netMinor)}</td>
                <td className="py-2 pl-4 text-right text-muted-foreground">{formatARS(d.cumulativeNetMinor)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {button}
    </div>
  );
}
