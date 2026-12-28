"use server";

import { errorToFormState, type FormState, formValues, text } from "@pedilo/web-utils";
import { redirect, RedirectType } from "next/navigation";

import { merchantCall } from "@/lib/api";
import { setupPath } from "@/lib/setup";

/** Primer paso del alta (ADR 0121): crea el comercio en borrador. El resto se carga en `/alta/[merchantId]`. */
export async function registerMerchant(_prev: FormState, formData: FormData): Promise<FormState> {
  let merchantId: string;
  try {
    const merchant = await merchantCall((api) =>
      api.POST("/v1/merchants", {
        body: {
          displayName: text(formData, "displayName"),
          legalName: text(formData, "legalName"),
          taxId: text(formData, "taxId"),
          categoryId: text(formData, "categoryId"),
          contactPhone: text(formData, "contactPhone"),
          contactEmail: null,
        },
      }),
    );
    merchantId = merchant.id;
  } catch (err) {
    return errorToFormState(err, formValues(formData));
  }
  // «replace»: volver atrás no puede registrar el comercio de nuevo.
  redirect(setupPath(merchantId, "fotos"), RedirectType.replace);
}
