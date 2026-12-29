"use client";

import type { Branch } from "@pedilo/api-client";
import { formatARS } from "@pedilo/domain";
import { type FormState, initialFormState } from "@pedilo/web-utils";
import { Bicycle, Store } from "reicon-react";
import { useActionState, useState } from "react";

import { FormField, fieldA11y } from "@/components/form-field";
import { MoneyInput } from "@/components/money-input";
import { OrderModeFields } from "@/components/order-mode-fields";
import { SetupSubmit } from "@/components/setup/footer";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Switch } from "@/components/ui/switch";

/**
 * El envío va siempre (ADR 0121); el retiro se suma si quieren. Se carga acá mismo la primera zona, que
 * es toda la ciudad: es lo que la API pide para poder entregar.
 */
export function DeliveryForm({
  action,
  branch,
  backHref,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  branch: Branch;
  backHref: string;
}) {
  const [state, formAction] = useActionState(action, initialFormState);
  // La primera vez viene prendido: el local se crea sin ninguna forma de entrega.
  const [pickup, setPickup] = useState(branch.acceptsPickup || !branch.acceptsDelivery);
  const err = state.fieldErrors ?? {};
  const zones = branch.zones.filter((z) => z.active);

  return (
    <form action={formAction} onReset={(e) => e.preventDefault()} className="grid gap-4">
      {state.message && (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      )}

      <OrderModeFields scheduling={branch.scheduling} errors={state.fieldErrors} unanswered={!branch.acceptsDelivery} />

      <p className="-mb-2 pt-2 text-sm font-medium">¿Cómo los entregás?</p>
      <div className="divide-y rounded-xl border">
        <div className="flex items-center gap-4 p-4">
          <Bicycle className="size-6 shrink-0" aria-hidden />
          <div className="grid flex-1 gap-0.5">
            <p className="font-medium">Envío a domicilio</p>
            <p className="text-sm text-muted-foreground">Con tus repartidores o con los de Voyya.</p>
          </div>
          <span className="text-sm text-muted-foreground">Incluido</span>
        </div>
        <label className="flex cursor-pointer items-center gap-4 p-4">
          <Store className="size-6 shrink-0" aria-hidden />
          <span className="grid flex-1 gap-0.5">
            <span className="font-medium">Retiro en el local</span>
            <span className="text-sm text-muted-foreground">Opcional. El cliente pasa a buscar el pedido.</span>
          </span>
          <Switch name="acceptsPickup" checked={pickup} onCheckedChange={setPickup} />
        </label>
      </div>

      {zones.length > 0 ? (
        <ul className="grid gap-2" aria-label="Zonas de envío">
          {zones.map((z) => (
            <li key={z.id} className="flex flex-wrap justify-between gap-x-3 rounded-lg border px-4 py-3 text-sm">
              <span className="font-medium">{z.name}</span>
              <span className="text-muted-foreground">
                Envío {formatARS(z.feeMinor)}
                {z.minOrderMinor > 0 && ` · Mínimo ${formatARS(z.minOrderMinor)}`}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <FormField id="fee" label="Costo de envío ($)" error={err.fee} hint="0 si el envío es gratis.">
            <MoneyInput {...fieldA11y("fee", err.fee, true)} required placeholder="1500" />
          </FormField>
          <FormField id="minOrder" label="Pedido mínimo ($, opcional)" error={err.minOrder}>
            <MoneyInput {...fieldA11y("minOrder", err.minOrder)} placeholder="Sin mínimo" />
          </FormField>
        </div>
      )}

      <SetupSubmit backHref={backHref} />
    </form>
  );
}
