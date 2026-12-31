"use server";

import { errorToFormState, type FormState, formValues } from "@pedilo/web-utils";
import { revalidatePath } from "next/cache";

import { adminCall } from "@/lib/api";

/** Desde qué build funcionan las apps (ADR 0114). Vacío: todas. */
export async function saveAppVersions(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData);
  const fieldErrors: Record<string, string> = {};
  const read = (name: string) => {
    const raw = String(formData.get(name) ?? "").trim();
    if (!raw) return null;
    if (!/^[1-9]\d{0,8}$/.test(raw)) fieldErrors[name] = "Poné solo el número de build, por ejemplo 12.";
    return Number(raw);
  };
  const body = { minCustomerBuild: read("minCustomerBuild"), minCourierBuild: read("minCourierBuild") };
  if (Object.keys(fieldErrors).length > 0) return { message: "Revisá los campos marcados.", fieldErrors, values };
  try {
    await adminCall((api) => api.PUT("/v1/admin/app-versions", { body }));
  } catch (err) {
    return errorToFormState(err, values);
  }
  revalidatePath("/web");
  return { saved: true };
}

/** Abrir la web o volver a «Muy pronto» (ADR 0136). */
export async function setSiteOpen(open: boolean): Promise<{ message?: string | undefined }> {
  try {
    await adminCall((api) => api.PUT("/v1/admin/site-opening", { body: { open } }));
  } catch (err) {
    return { message: errorToFormState(err, {}).message };
  }
  revalidatePath("/web");
  return {};
}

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
