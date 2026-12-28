"use client";

import { cashTotals, type CourierCash, formatARS } from "@pedilo/domain";
import { minorToPesosInput, parsePesosToMinor } from "@pedilo/web-utils";
import { Loader as LoaderCircle, Phone } from "reicon-react";
import { startTransition, useState } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

import { useBoardAction } from "../order-alerts";
import { receiveCash } from "./actions";

/**
 * El repartidor volvió con la plata (ADR 0118). Se abre desde cualquiera de sus pedidos y los trae a
 * todos: quien vuelve con tres entregas trae todo junto.
 */
export function ReceiveCash({ merchantId, group }: { merchantId: string; group: CourierCash }) {
  const [open, setOpen] = useState(false);
  const { courier, orders } = group;
  return (
    <div className="flex items-center gap-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger render={<Button type="button" size="lg" className="min-h-11 flex-1" aria-label={`Recibí el efectivo de ${courier.name}`} />}>Recibí</PopoverTrigger>
        <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] p-3">
          {/* Si mientras está abierto entrega otro pedido, arranca de nuevo con el total al día. */}
          <ReceiveForm key={orders.map((o) => o.id).join()} merchantId={merchantId} group={group} />
        </PopoverContent>
      </Popover>
      <a
        href={`tel:${courier.phone.replace(/[^\d+]/g, "")}`}
        className={cn(buttonVariants({ variant: "outline", size: "icon" }), "size-11")}
        aria-label={`Llamar a ${courier.name}`}
        title={courier.phone}
      >
        <Phone aria-hidden />
      </a>
    </div>
  );
}

const WIDE = "h-auto min-h-11 w-full justify-between whitespace-normal py-2 text-left";

/** ¿Cuánto te dio? Las dos respuestas de siempre en un toque, y otro monto para el resto. */
function ReceiveForm({ merchantId, group: { courier, orders } }: { merchantId: string; group: CourierCash }) {
  const [skipped, setSkipped] = useState<string[]>([]);
  const [other, setOther] = useState<string | null>(null);
  const [state, action, pending] = useBoardAction(receiveCash.bind(null, merchantId, courier.id));
  const chosen = orders.filter((o) => !skipped.includes(o.id));
  const { cashMinor, netMinor } = cashTotals(chosen);
  const otherMinor = other === null ? undefined : parsePesosToMinor(other);
  const otherValid = otherMinor !== undefined && Number.isSafeInteger(otherMinor) && otherMinor >= 0 && otherMinor <= cashMinor;
  const none = chosen.length === 0;

  const register = (amountMinor: number) => {
    const data = new FormData();
    for (const o of chosen) data.append("orderId", o.id);
    data.set("amount", minorToPesosInput(amountMinor));
    startTransition(() => action(data));
  };

  return (
    <div className="grid gap-2.5 text-sm" aria-busy={pending}>
      <p className="font-medium">¿Cuánto te dio {courier.name}?</p>
      {orders.length > 1 && (
        <div className="grid gap-1" role="group" aria-label="De qué pedidos">
          {orders.map((o) => (
            <label key={o.id} className="flex items-center gap-2 pointer-coarse:py-1.5">
              <input
                type="checkbox"
                className="size-4 accent-foreground"
                checked={!skipped.includes(o.id)}
                disabled={pending}
                onChange={(e) => setSkipped((s) => (e.target.checked ? s.filter((id) => id !== o.id) : [...s, o.id]))}
              />
              <span className="flex-1 font-mono">{o.code}</span>
              <span className="tabular-nums">{formatARS(o.cashMinor)}</span>
            </label>
          ))}
        </div>
      )}
      <Button type="button" className={WIDE} disabled={pending || none} onClick={() => register(cashMinor)}>
        Todo
        <span className="flex items-center gap-2 tabular-nums">
          {pending && <LoaderCircle className="animate-spin" aria-hidden />}
          {formatARS(cashMinor)}
        </span>
      </Button>
      {netMinor !== null && (
        <Button type="button" variant="outline" className={WIDE} disabled={pending} onClick={() => register(netMinor)}>
          {chosen.length === 1 ? "Se quedó con su envío" : "Se quedó con sus envíos"}
          <span className="tabular-nums">{formatARS(netMinor)}</span>
        </Button>
      )}
      {other === null ? (
        <Button type="button" variant="ghost" disabled={pending || none} onClick={() => setOther("")}>
          Otro monto
        </Button>
      ) : (
        <form
          className="grid gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (otherValid && !none) register(otherMinor);
          }}
        >
          <div className="flex items-center gap-2">
            <span aria-hidden>$</span>
            <Input autoFocus inputMode="decimal" autoComplete="off" aria-label="Monto en pesos" value={other} onChange={(e) => setOther(e.target.value)} />
            <Button type="submit" variant="outline" disabled={pending || !otherValid || none}>
              Registrar
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">La diferencia queda en su cuenta, en Repartidores.</p>
        </form>
      )}
      {state.message && (
        <p role="alert" className="text-xs text-destructive">
          {state.message}
        </p>
      )}
    </div>
  );
}
