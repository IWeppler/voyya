"use client";

import { formKey, initialFormState } from "@pedilo/web-utils";
import { useActionState } from "react";

import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";

import { resolveReport } from "./actions";

export function ResolveForm({ reportId }: { reportId: string }) {
  const [state, action] = useActionState(resolveReport.bind(null, reportId), initialFormState);
  return (
    <form key={formKey(state.values)} action={action} className="flex flex-wrap items-center gap-2 text-sm">
      <Input
        name="resolution"
        required
        minLength={5}
        maxLength={500}
        defaultValue={state.values?.resolution ?? ""}
        placeholder="Qué hiciste (solo lo ve el equipo)"
        aria-label="Qué hiciste"
        className="w-96 max-w-full"
      />
      <SubmitButton pendingText="Guardando…">Marcar resuelta</SubmitButton>
      {state.message && <p className="w-full text-xs text-destructive">{state.message}</p>}
    </form>
  );
}
