"use client";

import type { Branch, City } from "@pedilo/api-client";
import { type FormState, initialFormState } from "@pedilo/web-utils";
import { useActionState } from "react";

import { LocationFields } from "@/components/location-fields";
import { SetupSubmit } from "@/components/setup/footer";
import { Alert, AlertDescription } from "@/components/ui/alert";

/** Dónde está el local. Cómo entrega se pregunta en el paso siguiente. */
export function AddressForm({
  action,
  cities,
  branch,
  backHref,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  cities: City[];
  branch?: Branch | undefined;
  backHref: string;
}) {
  const [state, formAction] = useActionState(action, initialFormState);
  return (
    // Sin el reseteo de React: si algo falla queda lo escrito, también el pin del mapa.
    <form action={formAction} onReset={(e) => e.preventDefault()} className="grid gap-4">
      {state.message && (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      )}
      <LocationFields cities={cities} branch={branch} errors={state.fieldErrors ?? {}} withDelivery={false} />
      <SetupSubmit backHref={backHref} />
    </form>
  );
}
