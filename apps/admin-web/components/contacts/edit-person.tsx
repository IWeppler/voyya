"use client";

import { localArgentinePhone } from "@pedilo/domain";
import { formKey, type FormState, initialFormState } from "@pedilo/web-utils";
import { useActionState } from "react";

import { FormField, fieldA11y } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";

import { updateContact, updateCustomer } from "./actions";

/** Nombre y celular de una persona. En una cuenta de la app, además, si es de prueba. */
export function EditContact({ id, name, phone }: { id: string; name: string | null; phone: string | null }) {
  return <EditForm action={updateContact.bind(null, id)} name={name ?? ""} phone={phone ? localArgentinePhone(phone) || phone : ""} />;
}

export function EditCustomer({ userId, name, phone, isTest }: { userId: string; name: string; phone: string; isTest: boolean }) {
  return <EditForm action={updateCustomer.bind(null, userId)} name={name} phone={phone} isTest={isTest} />;
}

function EditForm({
  action,
  name,
  phone,
  isTest,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  name: string;
  phone: string;
  isTest?: boolean;
}) {
  const [state, submit] = useActionState(action, initialFormState);
  return (
    <form key={formKey(state.values)} action={submit} className="grid gap-3">
      <FormField id="name" label="Nombre">
        <Input {...fieldA11y("name")} defaultValue={state.values?.name ?? name} maxLength={80} required={isTest !== undefined} />
      </FormField>
      <FormField id="phone" label="Celular">
        <Input {...fieldA11y("phone")} type="tel" defaultValue={state.values?.phone ?? phone} maxLength={30} required={isTest !== undefined} />
      </FormField>
      {isTest !== undefined && (
        <label className="flex items-center gap-2">
          <input type="checkbox" name="isTest" defaultChecked={isTest} className="size-4 accent-(--primary)" />
          Es una cuenta de prueba
        </label>
      )}
      {isTest !== undefined && (
        <label className="flex items-center gap-2">
          <input type="checkbox" name="resetBirthDate" className="size-4 accent-(--primary)" />
          Borrar su fecha de nacimiento, para que la cargue bien en la app
        </label>
      )}
      {state.message && (
        <p role="alert" className="text-destructive">
          {state.message}
        </p>
      )}
      <div className="flex items-center gap-3">
        <SubmitButton>Guardar cambios</SubmitButton>
        {state.saved && (
          <p role="status" className="text-muted-foreground">
            Guardado
          </p>
        )}
      </div>
    </form>
  );
}
