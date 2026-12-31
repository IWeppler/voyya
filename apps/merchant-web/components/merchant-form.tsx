"use client";

import type { Category, MerchantDetail } from "@pedilo/api-client";
import { formatTaxId, taxIdLabel } from "@pedilo/domain";
import { formKey, type FormState, initialFormState } from "@pedilo/web-utils";
import { posthog } from "@/lib/posthog";
import { useActionState } from "react";

import { FormField, fieldA11y } from "@/components/form-field";
import { FormSelect } from "@/components/form-select";
import { SaveButton } from "@/components/save-button";
import { SetupSubmit } from "@/components/setup/footer";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

/**
 * Datos del comercio. En alta y en borrador/rechazado se edita todo; aprobado solo nombre
 * visible y contacto (el resto aparece deshabilitado: no viaja en el FormData).
 * Con `setup` es el primer paso del alta guiada (ADR 0121): sin tarjeta y con «Continuar».
 */
export function MerchantForm({
  action,
  rubros,
  merchant,
  setup = false,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  rubros: Category[];
  merchant?: MerchantDetail;
  setup?: boolean;
}) {
  const [state, formAction] = useActionState(async (prev: FormState, formData: FormData) => {
    const result = await action(prev, formData);
    if (result.saved) {
      posthog.capture("merchant_profile_saved", {
        operation: merchant ? "updated" : "created",
      });
    }
    return result;
  }, initialFormState);
  const v = state.values;
  const err = state.fieldErrors ?? {};
  const value = (key: string, fallback: string) => v?.[key] ?? fallback;
  const fiscalLocked = merchant !== undefined && !["DRAFT", "REJECTED"].includes(merchant.status);

  const fields = (
    <>
      {state.message && (
        <Alert variant="destructive" className="sm:col-span-full">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      )}

      <FormField id="displayName" label="Nombre del comercio" error={err.displayName} hint={setup ? "Como lo van a ver los clientes." : undefined}>
        <Input
          {...fieldA11y("displayName", err.displayName, setup)}
          defaultValue={value("displayName", merchant?.displayName ?? "")}
          required
          minLength={2}
          maxLength={80}
          placeholder="Pizzería Don Pepe"
        />
      </FormField>

      <FormField id="categoryId" label="Rubro" error={err.categoryId}>
        <FormSelect
          {...fieldA11y("categoryId", err.categoryId)}
          options={rubros.map((r) => ({ value: r.id, label: r.name }))}
          defaultValue={value("categoryId", merchant?.categoryId ?? "")}
          placeholder="Elegí el rubro"
          required
          disabled={fiscalLocked}
        />
      </FormField>

      <FormField id="legalName" label="Razón social o nombre del titular" error={err.legalName}>
        <Input
          {...fieldA11y("legalName", err.legalName)}
          defaultValue={value("legalName", merchant?.legalName ?? "")}
          required
          minLength={2}
          maxLength={120}
          disabled={fiscalLocked}
        />
      </FormField>

      <FormField id="taxId" label={fiscalLocked && merchant ? taxIdLabel(merchant.taxId) : "CUIT o DNI"} error={err.taxId} hint={fiscalLocked ? undefined : "Si no tenés CUIT, poné tu DNI. Lo usamos para verificar el comercio."}>
        <Input
          {...fieldA11y("taxId", err.taxId, !fiscalLocked)}
          defaultValue={value("taxId", merchant ? formatTaxId(merchant.taxId) : "")}
          required
          inputMode="numeric"
          placeholder="20-12345678-6"
          disabled={fiscalLocked}
        />
      </FormField>

      <FormField id="contactPhone" label="Teléfono de contacto" error={err.contactPhone}>
        <Input
          {...fieldA11y("contactPhone", err.contactPhone)}
          type="tel"
          defaultValue={value("contactPhone", merchant?.contactPhone ?? "")}
          required
          minLength={6}
          maxLength={30}
          placeholder="3491 123456"
        />
      </FormField>

      {!setup && (
        <FormField id="contactEmail" label="Email de contacto (opcional)" error={err.contactEmail}>
          <Input
            {...fieldA11y("contactEmail", err.contactEmail)}
            type="email"
            defaultValue={value("contactEmail", merchant?.contactEmail ?? "")}
          />
        </FormField>
      )}

      {fiscalLocked && (
        <p className="text-xs text-muted-foreground sm:col-span-full">
          Rubro, titular y CUIT o DNI están verificados. Para cambiarlos, escribile a Voyya.
        </p>
      )}

      {setup ? (
        <SetupSubmit />
      ) : (
        <div className="flex gap-2 sm:col-span-full">
          <SaveButton state={state}>Guardar cambios</SaveButton>
        </div>
      )}
    </>
  );

  return (
    // React resetea el formulario al terminar la acción y el rubro volvía a lo que había antes.
    <form key={formKey(v)} action={formAction} onReset={(e) => e.preventDefault()} className={setup ? "grid gap-4" : undefined}>
      {setup ? (
        fields
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Tu comercio</CardTitle>
          </CardHeader>
          <CardContent className="grid max-w-xl gap-4 sm:grid-cols-2">{fields}</CardContent>
        </Card>
      )}
    </form>
  );
}
