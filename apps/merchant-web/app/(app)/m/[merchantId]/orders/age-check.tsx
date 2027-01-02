"use client";

import type { OrderStatus } from "@pedilo/api-client";
import { AGE_CHECK_LABELS, AGE_REFUSALS, type AdultPart, type AgeCheckResult, formatARS } from "@pedilo/domain";
import { useState } from "react";

import { Button } from "@/components/ui/button";

import { useBoardAction } from "../order-alerts";
import { transitionOrder } from "./actions";

/** Entregar en mano un pedido con algo +18: antes de cerrarlo, qué pasó con el DNI (spec 001). */
export function AgeCheckForm({
  merchantId,
  orderId,
  to,
  adult,
  onCancel,
}: {
  merchantId: string;
  orderId: string;
  to: OrderStatus;
  adult: AdultPart;
  onCancel: () => void;
}) {
  const [refusing, setRefusing] = useState(false);
  const [state, formAction, pending] = useBoardAction((prev, formData) => transitionOrder(merchantId, orderId, to, prev, formData));
  const answer = (result: AgeCheckResult, variant: "default" | "outline") => (
    <Button key={result} type="submit" name="ageCheck" value={result} variant={variant} disabled={pending} className="h-auto min-h-11 w-full py-2 whitespace-normal">
      {AGE_CHECK_LABELS[result]}
    </Button>
  );
  return (
    <form action={formAction} className="grid gap-2 text-sm" aria-busy={pending}>
      <p className="font-medium">{refusing ? "¿Por qué no lo entregaste?" : "Tiene productos +18. Pedí el DNI a quien lo recibe."}</p>
      {refusing ? (
        <>
          {AGE_REFUSALS.map((r) => answer(r, "outline"))}
          <p className="text-muted-foreground">
            {adult.everything
              ? "Todo el pedido es +18: queda sin entregar."
              : `Entregá el resto y quedate con lo +18${adult.amountMinor > 0 ? ` (${formatARS(adult.amountMinor)})` : ""}. No cobres esa parte o devolvésela.`}
          </p>
        </>
      ) : (
        <>
          {answer("VERIFIED", "default")}
          <Button type="button" variant="outline" disabled={pending} onClick={() => setRefusing(true)} className="h-auto min-h-11 w-full py-2 whitespace-normal">
            No pude entregar lo +18
          </Button>
        </>
      )}
      <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={refusing ? () => setRefusing(false) : onCancel}>
        Volver
      </Button>
      {state.message && (
        <p role="alert" className="text-xs text-destructive">
          {state.message}
        </p>
      )}
    </form>
  );
}
