"use client";

import { formatARS } from "@pedilo/domain";
import { minorToPesosInput, parsePesosToMinor } from "@pedilo/web-utils";
import { Loader as LoaderCircle } from "reicon-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import { useBoardAction } from "../order-alerts";

import { recordCourierPayment } from "./actions";

type Direction = "TO_COURIER" | "FROM_COURIER";

/**
 * Registrar un pago con un repartidor. Propone saldar la cuenta. Es de una sola persona: quien lo use
 * para otra lo tiene que montar de nuevo (`key`), así no arrastra el monto ni el sentido.
 */
export function SettleForm({
  merchantId,
  courierId,
  name,
  balanceMinor,
  full = false,
  onDone,
  onFailed,
}: {
  merchantId: string;
  courierId: string;
  name: string;
  balanceMinor: number;
  /** Con los dos sentidos y la nota: para lo que no es saldar. */
  full?: boolean;
  onDone: () => void;
  /** No se registró o no se sabe: la cuenta puede haber cambiado. */
  onFailed?: (message: string) => void;
}) {
  const [direction, setDirection] = useState<Direction>(balanceMinor < 0 ? "FROM_COURIER" : "TO_COURIER");
  const [amount, setAmount] = useState(balanceMinor !== 0 ? minorToPesosInput(Math.abs(balanceMinor)) : "");
  // El saldo de cuando se abrió: la página puede actualizarse sola con el formulario ya escrito.
  const [seenMinor] = useState(balanceMinor);
  const [state, action, pending] = useBoardAction(async (prev, formData) => {
    const result = await recordCourierPayment(merchantId, courierId, seenMinor, prev, formData);
    if (result.saved) onDone();
    else if (result.message) onFailed?.(result.message);
    return result;
  });
  const minor = parsePesosToMinor(amount);
  const valid = minor !== undefined && Number.isSafeInteger(minor) && minor > 0;

  return (
    <form action={action} className="grid gap-2.5 text-sm" aria-busy={pending}>
      <input type="hidden" name="direction" value={direction} />
      {full ? (
        <div className="grid grid-cols-2 rounded-lg bg-muted p-1" role="group" aria-label="Qué pasó">
          {(
            [
              ["TO_COURIER", "Le pagué"],
              ["FROM_COURIER", "Me entregó efectivo"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={direction === value}
              onClick={() => setDirection(value)}
              className={cn(
                "rounded-md px-2 py-1.5 font-medium pointer-coarse:py-2.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                direction === value ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      ) : (
        <p className="font-medium">{direction === "TO_COURIER" ? `¿Cuánto le pagaste a ${name}?` : `¿Cuánto te entregó ${name}?`}</p>
      )}
      <label className="flex items-center gap-2">
        <span aria-hidden>$</span>
        <Input name="amount" inputMode="decimal" autoComplete="off" required aria-label="Monto en pesos" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </label>
      {full && <Input name="note" maxLength={200} placeholder="Nota (opcional)" aria-label="Nota" />}
      <Button type="submit" disabled={pending || !valid}>
        {pending && <LoaderCircle className="animate-spin" aria-hidden />}
        {valid ? `Registrar ${formatARS(minor)}` : "Registrar"}
      </Button>
      {state.message && !onFailed ? (
        <p role="alert" className="text-xs text-destructive">{state.message}</p>
      ) : (
        <p className="text-xs text-muted-foreground">Le llega un aviso. No se puede editar.</p>
      )}
    </form>
  );
}
