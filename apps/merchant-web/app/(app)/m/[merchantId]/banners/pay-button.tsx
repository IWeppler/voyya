"use client";

import { initialFormState } from "@pedilo/web-utils";
import { useActionState } from "react";

import { SubmitButton } from "@/components/submit-button";

import { payBanner, payFeatured } from "./actions";

/** Va a Mercado Pago a pagar un banner aprobado (ADR 0105) o un destacado (ADR 0106). Al acreditarse sale solo. */
export function PayButton({ merchantId, id, featured, label, size }: { merchantId: string; id: string; featured?: boolean; label: string; size?: "sm" }) {
  const [state, formAction] = useActionState((featured ? payFeatured : payBanner).bind(null, merchantId, id), initialFormState);
  return (
    <form action={formAction} className="grid gap-2">
      <div>
        <SubmitButton size={size} pendingText="Abriendo Mercado Pago…">
          {label}
        </SubmitButton>
      </div>
      {state.message && (
        <p role="alert" className="text-sm text-destructive">
          {state.message}
        </p>
      )}
    </form>
  );
}
