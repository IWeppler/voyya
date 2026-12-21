"use client";

import { formKey, type FormState, initialFormState } from "@pedilo/web-utils";
import { useActionState } from "react";

import { FormField, fieldA11y } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";

import { saveSiteInfo } from "./actions";

const FIELDS = [
  { name: "contactEmail", label: "Email de contacto", type: "email" },
  { name: "contactPhone", label: "Celular de contacto", type: "tel" },
  { name: "playStoreUrl", label: "Link de Google Play", type: "url" },
  { name: "appStoreUrl", label: "Link de App Store (vacío: «Muy pronto en iPhone»)", type: "url" },
] as const;

export function SiteInfoForm({ info }: { info: Record<(typeof FIELDS)[number]["name"], string | null> }) {
  const [state, formAction] = useActionState<FormState, FormData>(saveSiteInfo, initialFormState);
  const v = state.values;
  const err = state.fieldErrors ?? {};
  return (
    <form key={formKey(v)} action={formAction} className="grid max-w-xl gap-4">
      {FIELDS.map((f) => (
        <FormField key={f.name} id={f.name} label={f.label} error={err[f.name]}>
          <Input {...fieldA11y(f.name, err[f.name])} type={f.type} defaultValue={v?.[f.name] ?? info[f.name] ?? ""} />
        </FormField>
      ))}
      <div>
        <SubmitButton>Guardar</SubmitButton>
      </div>
      {state.message && (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      )}
      {state.saved && <p className="text-sm text-muted-foreground">Guardado.</p>}
    </form>
  );
}
