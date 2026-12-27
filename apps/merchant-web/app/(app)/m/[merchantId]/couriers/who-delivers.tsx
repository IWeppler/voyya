"use client";

import { DELIVERY_COURIERS, DELIVERY_COURIERS_LABELS, type DeliveryCouriers } from "@pedilo/domain";
import { Check, ChevronDown } from "reicon-react";
import { useOptimistic, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

import { setDeliveryCouriers } from "../actions";
import { useRunAction } from "../order-alerts";

import type { BoardResult } from "./actions";

/** Quién reparte (ADR 0101): la elección siempre a la vista; se cambia con un toque, sin «Guardar». */
export function WhoDelivers({ merchantId, value, editable }: { merchantId: string; value: DeliveryCouriers | null; editable: boolean }) {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useOptimistic(value);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const runAction = useRunAction();
  const title = shown ? DELIVERY_COURIERS_LABELS[shown].title : null;

  if (!editable) return title ? <span className="text-sm text-muted-foreground">Reparten: {title}</span> : null;

  const choose = (choice: DeliveryCouriers) => {
    setError(null);
    start(async () => {
      setShown(choice);
      const data = new FormData();
      data.set("couriers", choice);
      const result = await runAction<BoardResult>(() => setDeliveryCouriers(merchantId, {}, data));
      const message = ("fieldErrors" in result ? result.fieldErrors?.couriers : undefined) ?? result.message;
      if (message) setError(message);
      else setOpen(false);
    });
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button type="button" variant="outline" />}>
        {title ? (
          <>
            <span className="font-normal text-muted-foreground max-sm:sr-only">Reparten:</span> {title}
          </>
        ) : (
          "Elegí quién reparte"
        )}
        <ChevronDown aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 gap-0.5 p-1" aria-busy={pending}>
        <PopoverTitle className="px-3 pt-2 pb-1">Al marcar listo un envío</PopoverTitle>
        {DELIVERY_COURIERS.map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={shown === key}
            disabled={pending}
            onClick={() => (key === value ? setOpen(false) : choose(key))}
            className={cn(
              "flex items-start gap-2 rounded-lg px-3 py-2 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              shown === key && "bg-muted",
            )}
          >
            <Check className={cn("mt-0.5 size-4 shrink-0", shown !== key && "invisible")} aria-hidden />
            <span className="grid gap-0.5">
              <span className="font-medium">{DELIVERY_COURIERS_LABELS[key].title}</span>
              <span className="text-xs text-muted-foreground">{SHORT[key]}</span>
            </span>
          </button>
        ))}
        {error && <p role="alert" className="px-3 py-2 text-xs text-destructive">{error}</p>}
      </PopoverContent>
    </Popover>
  );
}

const SHORT: Record<DeliveryCouriers, string> = {
  OWN: "Le llega solo a tu equipo.",
  BOTH: "Primero a tu equipo; a los 90 segundos, a todos.",
  VOYYA: "Le llega a los repartidores de la ciudad.",
};
