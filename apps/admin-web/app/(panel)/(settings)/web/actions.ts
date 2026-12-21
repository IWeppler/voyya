"use server";

import { errorToFormState, type FormState, formValues } from "@pedilo/web-utils";
import { revalidatePath } from "next/cache";

import { adminCall } from "@/lib/api";

export async function saveSiteInfo(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData);
  const read = (name: string) => String(formData.get(name) ?? "").trim() || null;
  const body = { contactEmail: read("contactEmail"), contactPhone: read("contactPhone"), playStoreUrl: read("playStoreUrl"), appStoreUrl: read("appStoreUrl") };
  const fieldErrors: Record<string, string> = {};
  if (body.contactEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(body.contactEmail)) fieldErrors.contactEmail = "Revisá el email.";
  if (body.contactPhone && !/^\+?[0-9 ()-]{6,30}$/.test(body.contactPhone)) fieldErrors.contactPhone = "Solo números, espacios y +.";
  for (const name of ["playStoreUrl", "appStoreUrl"] as const) {
    if (body[name] && !body[name].startsWith("https://")) fieldErrors[name] = "Pegá el link completo, con https://";
  }
  if (Object.keys(fieldErrors).length > 0) return { message: "Revisá los campos marcados.", fieldErrors, values };
  try {
    await adminCall((api) => api.PUT("/v1/admin/site-info", { body }));
  } catch (err) {
    return errorToFormState(err, values);
  }
  revalidatePath("/web");
  return { saved: true };
}
