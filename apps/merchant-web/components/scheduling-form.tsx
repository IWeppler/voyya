"use client";

import type { BranchScheduling } from "@pedilo/api-client";
import { type FormState, initialFormState } from "@pedilo/web-utils";
import { useActionState } from "react";

import { OrderModeFields } from "@/components/order-mode-fields";
import { SubmitButton } from "@/components/submit-button";
import { Alert, AlertDescription } from "@/components/ui/alert";

/** En el momento, por encargo o las dos cosas, con sus límites (ADR 0011 y 0122). */
export function SchedulingForm({
  action,
  scheduling,
  disabled,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  scheduling: BranchScheduling;
  disabled?: boolean;
}) {
  const [state, formAction] = useActionState(action, initialFormState);

  return (
    // Sin el reseteo de React 19: lo elegido queda a la vista después de guardar.
    <form action={formAction} onReset={(e) => e.preventDefault()} className="grid max-w-xl gap-4">
      {state.message && (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      )}
      {state.saved && !state.message && <p className="text-sm text-emerald-700">Guardado.</p>}

      <OrderModeFields scheduling={scheduling} errors={state.fieldErrors} limits disabled={disabled ?? false} />

      <p className="text-xs text-muted-foreground">
        Los encargos te avisan al instante. Respondé lo antes posible: si pasan 12 horas sin respuesta, el pedido se cancela solo. Si estabas cerrado, tenés al menos 2 horas desde que abrís.
      </p>

      {!disabled && (
        <div>
          <SubmitButton>Guardar</SubmitButton>
        </div>
      )}
    </form>
  );
}
