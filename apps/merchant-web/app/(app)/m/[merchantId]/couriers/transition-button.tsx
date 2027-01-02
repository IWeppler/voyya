"use client";

import type { OrderStatus } from "@pedilo/api-client";
import type { AdultPart } from "@pedilo/domain";
import { Loader as LoaderCircle } from "reicon-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";

import { useBoardAction } from "../order-alerts";
import { transitionOrder } from "../orders/actions";
import { AgeCheckForm } from "../orders/age-check";

/** Avanzar un pedido que lleva el comercio, sin ir al tablero. */
export function TransitionButton({
  merchantId,
  orderId,
  to,
  label,
  adult = null,
}: {
  merchantId: string;
  orderId: string;
  to: OrderStatus;
  label: string;
  /** Al entregar algo +18 se pregunta por el DNI. */
  adult?: AdultPart | null;
}) {
  const [checking, setChecking] = useState(false);
  const [state, action, pending] = useBoardAction(transitionOrder.bind(null, merchantId, orderId, to));
  if (adult && checking) return <AgeCheckForm merchantId={merchantId} orderId={orderId} to={to} adult={adult} onCancel={() => setChecking(false)} />;
  return (
    <form action={action} className="grid gap-1" aria-busy={pending}>
      <Button type={adult ? "button" : "submit"} onClick={adult ? () => setChecking(true) : undefined} variant="outline" disabled={pending} className="h-full min-h-9 w-full pointer-coarse:min-h-11">
        {pending && <LoaderCircle className="animate-spin" aria-hidden />}
        {label}
      </Button>
      {state.message && <p role="alert" className="text-xs text-destructive">{state.message}</p>}
    </form>
  );
}
