"use server";

import { errorToFormState, type FormState, formValues, text } from "@pedilo/web-utils";
import { revalidatePath } from "next/cache";

import { adminCall } from "@/lib/api";

/** Los anotados se ven en clientes, en comercios y en Etapas. */
function refreshPeople(): FormState {
  revalidatePath("/customers");
  revalidatePath("/merchants", "layout");
  revalidatePath("/stages");
  return { saved: true };
}

export async function updateContact(id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  try {
    await adminCall((api) =>
      api.PATCH("/v1/admin/interest/{id}", { params: { path: { id } }, body: { name: text(formData, "name") || null, phone: text(formData, "phone") || null } }),
    );
  } catch (err) {
    return errorToFormState(err, formValues(formData));
  }
  return refreshPeople();
}

export async function updateCustomer(userId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  try {
    await adminCall((api) =>
      api.PATCH("/v1/admin/customers/{userId}", {
        params: { path: { userId } },
        body: { name: text(formData, "name"), phone: text(formData, "phone"), isTest: formData.has("isTest"), resetBirthDate: formData.has("resetBirthDate") },
      }),
    );
  } catch (err) {
    return errorToFormState(err, formValues(formData));
  }
  return refreshPeople();
}

export async function deleteContact(id: string): Promise<{ error: string | null }> {
  try {
    await adminCall((api) => api.DELETE("/v1/admin/interest/{id}", { params: { path: { id } } }));
  } catch (error) {
    return { error: error instanceof Error ? error.message : "No pudimos eliminar los datos." };
  }
  revalidatePath("/customers");
  revalidatePath("/merchants", "layout");
  return { error: null };
}
