"use client";

import { initialFormState } from "@pedilo/web-utils";
import { useActionState } from "react";

import { SubmitButton } from "@/components/submit-button";

import { retryRefund } from "./actions";

export function RetryRefund({ paymentId }: { paymentId: string }) {
  const [state, action] = useActionState(retryRefund.bind(null, paymentId), initialFormState);
  return (
    <form action={action} className="grid justify-items-end gap-1">
      <SubmitButton pendingText="Reintentando…">Reintentar</SubmitButton>
      {state.message && <p className="max-w-56 text-xs whitespace-normal text-destructive">{state.message}</p>}
    </form>
  );
}
