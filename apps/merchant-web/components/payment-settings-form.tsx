"use client";

import type { PaymentSettings } from "@pedilo/api-client";
import { formKey, type FormState, initialFormState } from "@pedilo/web-utils";
import { useActionState, useState } from "react";
import { Bank, Money } from "reicon-react";

import { FormField, fieldA11y } from "@/components/form-field";
import { PaymentIcon, paymentRowClass } from "@/components/payment-method-row";
import { SaveButton } from "@/components/save-button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";

/** Efectivo, transferencia y los datos para transferir (ADR 0011). */
export function PaymentSettingsForm({
  action,
  payment,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  payment: PaymentSettings;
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
          <Switch name="acceptsCash" checked={cash} onChange={setCash} />
        </label>

        <div>
          <label className={`${paymentRowClass} cursor-pointer`}>
            <PaymentIcon>
              <Bank />
            </PaymentIcon>
            <span className="flex-1">Transferencia o billetera virtual</span>
            <Switch name="acceptsTransfer" checked={transfer} onChange={setTransfer} />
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

      <SaveButton state={state} />
    </form>
  );
}

function Switch({ name, checked, onChange }: { name: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <input
      type="checkbox"
      role="switch"
      name={name}
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      className="relative h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-muted-foreground/30 transition-colors before:absolute before:top-0.5 before:left-0.5 before:size-4 before:rounded-full before:bg-background before:transition-transform checked:bg-primary checked:before:translate-x-4 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none motion-reduce:transition-none motion-reduce:before:transition-none"
    />
  );
}
