"use server";

import { errorToFormState, type FormState } from "@pedilo/web-utils";
import { revalidatePath } from "next/cache";

import { adminCall } from "@/lib/api";

/** Vuelve a mandar una devolución que Mercado Pago no completó (ADR 0114). */
export async function retryRefund(paymentId: string): Promise<FormState> {
  try {
    await adminCall((api) => api.POST("/v1/admin/payments/{paymentId}/retry-refund", { params: { path: { paymentId } } }));
  } catch (err) {
    return errorToFormState(err, {});
  }
  revalidatePath("/live");
  return { saved: true };
}
