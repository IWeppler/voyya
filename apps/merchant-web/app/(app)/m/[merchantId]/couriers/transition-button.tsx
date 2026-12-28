"use client";

import type { OrderStatus } from "@pedilo/api-client";
import { Loader as LoaderCircle } from "reicon-react";

import { Button } from "@/components/ui/button";

import { useBoardAction } from "../order-alerts";
import { transitionOrder } from "../orders/actions";

/** Avanzar un pedido que lleva el comercio, sin ir al tablero. */
export function TransitionButton({ merchantId, orderId, to, label }: { merchantId: string; orderId: string; to: OrderStatus; label: string }) {
  const [state, action, pending] = useBoardAction(transitionOrder.bind(null, merchantId, orderId, to));
  return (
    <form action={action} className="grid gap-1" aria-busy={pending}>
      <Button type="submit" variant="outline" disabled={pending} className="h-full min-h-9 w-full pointer-coarse:min-h-11">
        {pending && <LoaderCircle className="animate-spin" aria-hidden />}
        {label}
      </Button>
      {state.message && <p role="alert" className="text-xs text-destructive">{state.message}</p>}
    </form>
  );
}
