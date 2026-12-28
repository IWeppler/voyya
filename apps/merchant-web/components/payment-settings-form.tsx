"use client";

import type { PaymentSettings } from "@pedilo/api-client";
import { formKey, type FormState, initialFormState } from "@pedilo/web-utils";
import { useActionState, useState } from "react";
import { Bank, Money } from "reicon-react";

import { FormField, fieldA11y } from "@/components/form-field";
import { PaymentIcon, paymentRowClass } from "@/components/payment-method-row";
import { SaveButton } from "@/components/save-button";
import { SetupSubmit } from "@/components/setup/footer";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

/** Efectivo, transferencia y los datos para transferir (ADR 0011). */
export function PaymentSettingsForm({
  action,
  payment,
  setupBackHref,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  payment: PaymentSettings;
  /** En el alta guiada: a dónde vuelve. Guardar pasa al paso siguiente. */
  setupBackHref?: string;
}) {
  const [state, formAction] = useActionState(action, initialFormState);
  const v = state.values;
  const err = state.fieldErrors ?? {};
  const [cash, setCash] = useState(payment.acceptsCash);
  const [transfer, setTransfer] = useState(payment.acceptsTransfer);
  const value = (key: string, fallback: string | null | undefined) => v?.[key] ?? fallback ?? "";

  return (
    // React resetea el formulario al terminar la acción y destildaba las casillas ya guardadas.
    <form key={formKey(v)} action={formAction} onReset={(e) => e.preventDefault()} className="grid gap-3">
      {state.message && (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      )}

      <div className="divide-y rounded-lg border">
        <label className={`${paymentRowClass} cursor-pointer`}>
          <PaymentIcon>
            <Money />
          </PaymentIcon>
          <span className="flex-1">Efectivo</span>
          <Switch name="acceptsCash" checked={cash} onCheckedChange={setCash} />
        </label>

        <div>
          <label className={`${paymentRowClass} cursor-pointer`}>
            <PaymentIcon>
              <Bank />
            </PaymentIcon>
            <span className="flex-1">Transferencia o billetera virtual</span>
            <Switch name="acceptsTransfer" checked={transfer} onCheckedChange={setTransfer} />
          </label>

          {transfer && (
            <div className="grid gap-3 px-4 pt-1 pb-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <FormField id="holder" label="Titular" error={err["transfer.holder"]}>
                  <Input
                    {...fieldA11y("holder", err["transfer.holder"])}
                    defaultValue={value("holder", payment.transfer?.holder)}
                    maxLength={120}
                    required
                    placeholder="José Pérez"
                  />
                </FormField>
              </div>
              <FormField id="alias" label="Alias" error={err["transfer.alias"]}>
                <Input
                  {...fieldA11y("alias", err["transfer.alias"])}
                  defaultValue={value("alias", payment.transfer?.alias)}
                  maxLength={40}
                  placeholder="don.pepe.mp"
                />
              </FormField>
              <FormField id="cbu" label="o CBU / CVU" error={err["transfer.cbu"]}>
                <Input
                  {...fieldA11y("cbu", err["transfer.cbu"])}
                  defaultValue={value("cbu", payment.transfer?.cbu)}
                  inputMode="numeric"
                  maxLength={30}
                  placeholder="22 dígitos"
                />
              </FormField>
            </div>
          )}
        </div>
      </div>

      {setupBackHref ? <SetupSubmit backHref={setupBackHref} /> : <SaveButton state={state} />}
    </form>
  );
}
