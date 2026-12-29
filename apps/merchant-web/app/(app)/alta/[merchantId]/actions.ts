"use server";

import {
  checkbox,
  errorToFormState,
  type FormState,
  formValues,
  optionalMoney,
  optionalText,
  parsePoint,
  type SetupSlug,
  slugAfter,
  text,
} from "@pedilo/web-utils";
import { ApiError, type ProductBody } from "@pedilo/api-client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getMyMerchant, getProductTypes, merchantCall, merchantUpload } from "@/lib/api";
import { schedulingBody } from "@/lib/order-mode";
import { mainLocation } from "@/lib/location";
import { setupPath } from "@/lib/setup";

import { saveHours, savePaymentSettings, updateProfile, uploadMerchantImage } from "../../m/[merchantId]/actions";
import { bulkProducts } from "../../m/[merchantId]/menu/actions";

/** Los pasos marcados están en el layout: se refresca entero. */
const refresh = (merchantId: string) => revalidatePath(setupPath(merchantId), "layout");

function advance(merchantId: string, from: SetupSlug): never {
  refresh(merchantId);
  redirect(setupPath(merchantId, slugAfter(from)));
}

export async function saveBusinessStep(merchantId: string, prev: FormState, formData: FormData): Promise<FormState> {
  const state = await updateProfile(merchantId, prev, formData);
  return state.saved ? advance(merchantId, "negocio") : state;
}

export async function uploadStorePhoto(merchantId: string, kind: "logo" | "cover", formData: FormData): Promise<FormState> {
  const state = await uploadMerchantImage(merchantId, kind, {}, formData);
  if (state.saved) refresh(merchantId);
  return state;
}

export async function saveAddressStep(merchantId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const coords = parsePoint(text(formData, "coords"));
  if (coords === undefined) {
    return { fieldErrors: { coords: "Pegá latitud y longitud separadas por coma, como las copia Google Maps." } };
  }
  try {
    // Se vuelve a leer: si ya había local (doble toque, otra pestaña) se corrige ese, no se crea otro.
    const merchant = await getMyMerchant(merchantId);
    const branch = mainLocation(merchant);
    const body = {
      cityId: text(formData, "cityId"),
      addressLine: text(formData, "addressLine"),
      addressNotes: optionalText(formData, "addressNotes") ?? null,
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
      active: true,
    };
    if (branch) {
      await merchantCall((api) =>
        api.PATCH("/v1/merchants/{merchantId}/branches/{branchId}", { params: { path: { merchantId, branchId: branch.id } }, body }),
      );
    } else {
      // Sin formas de entrega todavía: se eligen en el paso siguiente.
      await merchantCall((api) =>
        api.POST("/v1/merchants/{merchantId}/branches", {
          params: { path: { merchantId } },
          body: { ...body, name: merchant.displayName, acceptsPickup: false, acceptsDelivery: false },
        }),
      );
    }
  } catch (err) {
    return errorToFormState(err, formValues(formData));
  }
  advance(merchantId, "local");
}

export async function saveDeliveryStep(merchantId: string, branchId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const acceptsPickup = checkbox(formData, "acceptsPickup");
  if (!text(formData, "orderMode")) return { message: "Elegí cómo recibís pedidos." };

  const path = { merchantId, branchId };
  try {
    // Primero la zona: si algo está mal, no queda «con envío» y sin ninguna zona.
    const branch = (await getMyMerchant(merchantId)).branches.find((b) => b.id === branchId);
    if (!branch?.zones.some((z) => z.active)) {
      await merchantCall((api) =>
        api.POST("/v1/merchants/{merchantId}/branches/{branchId}/zones", {
          params: { path },
          body: {
            name: "Toda la ciudad",
            feeMinor: optionalMoney(formData, "fee") ?? Number.NaN,
            minOrderMinor: optionalMoney(formData, "minOrder") ?? 0,
          },
        }),
      );
    }
    await merchantCall((api) =>
      api.PATCH("/v1/merchants/{merchantId}/branches/{branchId}", { params: { path }, body: { acceptsPickup, acceptsDelivery: true, scheduling: schedulingBody(formData) } }),
    );
  } catch (err) {
    const state = errorToFormState(err, formValues(formData));
    const { feeMinor, minOrderMinor } = state.fieldErrors ?? {};
    return {
      ...state,
      fieldErrors: {
        ...(feeMinor && { fee: "Monto inválido" }),
        ...(minOrderMinor && { minOrder: "Monto inválido" }),
      },
    };
  }
  advance(merchantId, "entregas");
}

export async function saveHoursStep(merchantId: string, branchId: string, prev: FormState, formData: FormData): Promise<FormState> {
  if (text(formData, "ranges") === "[]") return { message: "Marcá al menos un día en que abrís." };
  const state = await saveHours(merchantId, branchId, prev, formData);
  return state.saved ? advance(merchantId, "horario") : state;
}

/** Alta mínima: nombre, precio, tipo y foto. El tipo se pide: sin él no sale en los filtros de la app (ADR 0027). Si la foto falla, el producto ya quedó y se avisa. */
export async function addProduct(merchantId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const name = text(formData, "name");
  const categoryId = optionalText(formData, "categoryId") ?? null;
  if (!categoryId && (await getProductTypes()).length > 0) {
    return { fieldErrors: { categoryId: "Elegí el tipo de producto. Si no está, el más parecido." } };
  }
  let productId: string;
  try {
    const product = await merchantCall((api) =>
      api.POST("/v1/merchants/{merchantId}/menu/products", {
        params: { path: { merchantId } },
        body: { name, categoryId, priceMinor: optionalMoney(formData, "price") ?? Number.NaN, variants: [], modifierGroups: [] },
      }),
    );
    productId = product.id;
  } catch (err) {
    const state = errorToFormState(err, {});
    return state.fieldErrors?.priceMinor ? { ...state, fieldErrors: { ...state.fieldErrors, priceMinor: "Monto inválido" } } : state;
  }

  const file = formData.get("file");
  let message: string | undefined;
  if (file instanceof File && file.size > 0) {
    try {
      await merchantUpload(`/v1/merchants/${merchantId}/menu/products/${productId}/image`, file);
    } catch (err) {
      const reason = errorToFormState(err, {}).message;
      message = `«${name}» quedó cargado, pero sin foto: ${reason ?? "no se pudo subir."} La podés sumar después desde Catálogo.`;
    }
  }
  refresh(merchantId);
  return { saved: true, ...(message && { message }) };
}

/** Tipo de un producto que llegó sin él (de la carta o la planilla). La API reemplaza el producto entero. */
export async function setProductType(merchantId: string, productId: string, categoryId: string): Promise<string | null> {
  const path = { merchantId };
  try {
    const menu = await merchantCall((api) => api.GET("/v1/merchants/{merchantId}/menu", { params: { path } }));
    const p = menu.products.find((x) => x.id === productId);
    if (!p) return "Ese producto ya no está.";
    const body: ProductBody = {
      name: p.name,
      description: p.description,
      sectionId: p.sectionId,
      categoryId,
      priceMinor: p.priceMinor,
      available: p.available,
      ageRestricted: p.ageRestricted,
      active: p.active,
      sortOrder: p.sortOrder,
      barcode: p.barcode,
      variants: p.variants,
      modifierGroups: p.modifierGroups,
      comboItems: p.comboItems.map((c) => ({ productId: c.productId, quantity: c.quantity })),
    };
    await merchantCall((api) =>
      api.PUT("/v1/merchants/{merchantId}/menu/products/{productId}", { params: { path: { merchantId, productId } }, body }),
    );
  } catch (err) {
    return errorToFormState(err, {}).message ?? "No se pudo guardar. Probá de nuevo.";
  }
  refresh(merchantId);
  return null;
}

/** Se archiva, como desde el catálogo. Devuelve el error para mostrar, o null. */
export async function removeProduct(merchantId: string, productId: string): Promise<string | null> {
  const result = await bulkProducts(merchantId, [productId], "archive");
  if (result) return result.error;
  refresh(merchantId);
  return null;
}

export async function savePaymentsStep(merchantId: string, prev: FormState, formData: FormData): Promise<FormState> {
  const state = await savePaymentSettings(merchantId, prev, formData);
  return state.saved ? advance(merchantId, "cobros") : state;
}

/** Va a Mercado Pago. Si no se pudo empezar, se avisa en el mismo paso. */
export async function connectMercadoPagoStep(merchantId: string): Promise<void> {
  let url: string;
  try {
    ({ url } = await merchantCall((api) =>
      api.POST("/v1/merchants/{merchantId}/mercadopago/connect", { params: { path: { merchantId } } }),
    ));
  } catch (err) {
    if (err instanceof ApiError) redirect(`${setupPath(merchantId, "cobros")}?mp=error`);
    throw err;
  }
  redirect(url);
}
