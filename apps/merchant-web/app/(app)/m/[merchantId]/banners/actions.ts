"use server";

import type { Banner } from "@pedilo/api-client";
import { AdPlacement, AdTarget } from "@pedilo/domain";
import { errorToFormState, type FormState, formValues, optionalText, text } from "@pedilo/web-utils";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { merchantCall, merchantUpload } from "@/lib/api";
import { localInputToIso } from "@/lib/datetime";

const list = (merchantId: string) => `/m/${merchantId}/banners`;
const status = (merchantId: string, bannerId: string) => `${list(merchantId)}/${bannerId}/status`;

/**
 * Crea la publicidad elegida (ADR 0106). Un destacado va directo a pagar. Un banner guarda el
 * borrador (o el rechazado) con la foto de lo que promociona o una propia, encuadrada. Salvo con «Guardar borrador», lo envía a revisión y sigue en la pantalla de estado,
 * donde se paga (ADR 0105).
 */
export async function saveAd(merchantId: string, editingId: string | null, prev: FormState, formData: FormData): Promise<FormState> {
  // Si el borrador se guardó pero falló la foto o el envío, se sigue con el mismo: sin duplicados.
  let bannerId = editingId ?? prev.values?.savedId ?? null;
  const values: Record<string, string> = { ...formValues(formData), ...(bannerId && { savedId: bannerId }) };
  const later = text(formData, "later") === "1";
  const startsAt = later ? localInputToIso(optionalText(formData, "startsAt")) : null;
  const when = { cityId: text(formData, "cityId"), hours: Number(text(formData, "hours")), ...(startsAt && { startsAt }) };
  const fieldErrors: Record<string, string> = {};
  if (later && !startsAt) fieldErrors.startsAt = "Elegí cuándo empieza.";
  if (text(formData, "placement") === AdPlacement.FEATURED && !fieldErrors.startsAt) return buyFeatured(merchantId, when, values);

  const source = text(formData, "imageSource");
  const file = formData.get("file");
  const hasFile = source === "own" && file instanceof File && file.size > 0;
  if (source === "own" && !hasFile) fieldErrors.file = "Subí la imagen del banner.";
  if (Object.keys(fieldErrors).length > 0) return { message: "Revisá los campos marcados.", fieldErrors, values };

  const asDraft = text(formData, "intent") === "draft";
  const target = text(formData, "target") as AdTarget;
  const body = { ...when, target, targetId: target === AdTarget.MERCHANT ? null : (optionalText(formData, "targetId") ?? null) };
  try {
    const existing = bannerId;
    const saved = await merchantCall((api) =>
      existing
        ? api.PUT("/v1/merchants/{merchantId}/banners/{bannerId}", { params: { path: { merchantId, bannerId: existing } }, body })
        : api.POST("/v1/merchants/{merchantId}/banners", { params: { path: { merchantId } }, body }),
    );
    bannerId = saved.id;
    values.savedId = saved.id;
    // 0 es un encuadre válido (el borde).
    const focusOf = (key: string) => Number(optionalText(formData, key) ?? 50);
    const focusX = focusOf("focusX");
    const focusY = focusOf("focusY");
    if (source === "subject") {
      await merchantCall((api) =>
        api.PUT("/v1/merchants/{merchantId}/banners/{bannerId}/image/from-subject", {
          params: { path: { merchantId, bannerId: saved.id } },
          body: { focusX, focusY },
        }),
      );
    } else if (hasFile) {
      await merchantUpload<Banner>(`/v1/merchants/${merchantId}/banners/${saved.id}/image?focusX=${focusX}&focusY=${focusY}`, file);
    }
    if (!asDraft) {
      await merchantCall((api) => api.POST("/v1/merchants/{merchantId}/banners/{bannerId}/submit", { params: { path: { merchantId, bannerId: saved.id } } }));
    }
  } catch (err) {
    return errorToFormState(err, values);
  }
  revalidatePath(list(merchantId), "layout");
  redirect(asDraft ? list(merchantId) : status(merchantId, bannerId));
}

/** Destaca el comercio y sigue en su pantalla: ahí se paga, con Mercado Pago o transferencia; si no se cobra en el momento, ya salió. */
async function buyFeatured(merchantId: string, body: { cityId: string; hours: number; startsAt?: string }, values: Record<string, string>): Promise<FormState> {
  let url: string;
  try {
    const featured = await merchantCall((api) => api.POST("/v1/merchants/{merchantId}/featured", { params: { path: { merchantId } }, body }));
    url = `${list(merchantId)}/featured/${featured.id}`;
  } catch (err) {
    return errorToFormState(err, values);
  }
  revalidatePath(list(merchantId), "layout");
  redirect(url);
}

/** Pide el link de Mercado Pago de un destacado que quedó sin pagar. */
export async function payFeatured(merchantId: string, featuredId: string): Promise<FormState> {
  let url: string;
  try {
    ({ url } = await merchantCall((api) =>
      api.POST("/v1/merchants/{merchantId}/featured/{featuredId}/checkout", { params: { path: { merchantId, featuredId } } }),
    ));
  } catch (err) {
    return errorToFormState(err, {});
  }
  redirect(url);
}

/** Pide el link de Mercado Pago de un banner aprobado y lleva al comercio a pagar. */
export async function payBanner(merchantId: string, bannerId: string): Promise<FormState> {
  let url: string;
  try {
    ({ url } = await merchantCall((api) => api.POST("/v1/merchants/{merchantId}/banners/{bannerId}/checkout", { params: { path: { merchantId, bannerId } } })));
  } catch (err) {
    return errorToFormState(err, {});
  }
  redirect(url);
}

/** Arma un borrador igual al que terminó y abre el editor para revisarlo antes de enviarlo. */
export async function repeatBanner(merchantId: string, bannerId: string): Promise<FormState> {
  let id: string;
  try {
    ({ id } = await merchantCall((api) => api.POST("/v1/merchants/{merchantId}/banners/{bannerId}/repeat", { params: { path: { merchantId, bannerId } } })));
  } catch (err) {
    return errorToFormState(err, {});
  }
  revalidatePath(list(merchantId), "layout");
  redirect(`${list(merchantId)}/${id}`);
}

export async function submitBanner(merchantId: string, bannerId: string): Promise<FormState> {
  try {
    await merchantCall((api) => api.POST("/v1/merchants/{merchantId}/banners/{bannerId}/submit", { params: { path: { merchantId, bannerId } } }));
  } catch (err) {
    return errorToFormState(err, {});
  }
  revalidatePath(list(merchantId), "layout");
  redirect(status(merchantId, bannerId));
}

export async function pauseBanner(merchantId: string, bannerId: string, paused: boolean): Promise<FormState> {
  try {
    await merchantCall((api) =>
      api.POST("/v1/merchants/{merchantId}/banners/{bannerId}/pause", { params: { path: { merchantId, bannerId } }, body: { paused } }),
    );
  } catch (err) {
    return errorToFormState(err, {});
  }
  revalidatePath(list(merchantId), "layout");
  return { saved: true };
}
