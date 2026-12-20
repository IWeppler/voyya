"use server";

import { errorToFormState, type FormState, formValues, optionalInt } from "@pedilo/web-utils";
import { revalidatePath } from "next/cache";

import { adminCall } from "@/lib/api";

/** Cupos diarios de IA por comercio: lecturas de carta (ADR 0075) y revisión de publicidad (ADR 0105). */
export async function saveAiSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData);
  const reads = optionalInt(formData, "menuReadsPerDay");
  const ads = optionalInt(formData, "adReviewsPerDay");
  const invalid = (n: number | undefined) => n === undefined || Number.isNaN(n) || n < 0 || n > 200;
  if (invalid(reads) || invalid(ads)) {
    const fieldErrors = { ...(invalid(reads) && { menuReadsPerDay: "Entre 0 y 200." }), ...(invalid(ads) && { adReviewsPerDay: "Entre 0 y 200." }) };
    return { message: "Revisá los campos marcados.", fieldErrors, values };
  }
  try {
    await adminCall((api) => api.PUT("/v1/admin/ai/settings", { body: { menuReadsPerDay: reads!, adReviewsPerDay: ads! } }));
  } catch (err) {
    return errorToFormState(err, values);
  }
  revalidatePath("/metrics");
  return { saved: true };
}
