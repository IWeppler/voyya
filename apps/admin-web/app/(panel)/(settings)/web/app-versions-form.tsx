"use client";

import { formKey, type FormState, initialFormState } from "@pedilo/web-utils";
import { useActionState } from "react";

import { FormField, fieldA11y } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";

import { saveAppVersions } from "./actions";

const FIELDS = [
  { name: "minCustomerBuild", label: "App de clientes: build mínimo" },
  { name: "minCourierBuild", label: "App de repartidores: build mínimo" },
] as const;

export function AppVersionsForm({ versions }: { versions: Record<(typeof FIELDS)[number]["name"], number | null> }) {
  const [state, formAction] = useActionState<FormState, FormData>(saveAppVersions, initialFormState);
  const v = state.values;
  const err = state.fieldErrors ?? {};
  return (
    <form key={formKey(v)} action={formAction} className="grid max-w-xl gap-4">
      {FIELDS.map((f) => (
        <FormField key={f.name} id={f.name} label={f.label} error={err[f.name]}>
          <Input {...fieldA11y(f.name, err[f.name])} inputMode="numeric" placeholder="Vacío: funcionan todas" defaultValue={v?.[f.name] ?? versions[f.name] ?? ""} />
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
