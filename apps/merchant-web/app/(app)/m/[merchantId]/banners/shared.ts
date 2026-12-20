import { getMyMerchant, getReferenceData, merchantCall } from "@/lib/api";

/** Lo que necesita el editor de publicidad: ciudades del comercio, qué puede promocionar y los paquetes (ADR 0106). */
export async function adEditorData(merchantId: string) {
  const path = { merchantId };
  const [merchant, { cities }, specs, subjects] = await Promise.all([
    getMyMerchant(merchantId),
    getReferenceData(),
    merchantCall((api) => api.GET("/v1/merchants/{merchantId}/banners/specs", { params: { path } })),
    merchantCall((api) => api.GET("/v1/merchants/{merchantId}/banners/subjects", { params: { path } })),
  ]);
  const mine = new Set(merchant.branches.map((b) => b.cityId));
  return {
    merchantId,
    merchantName: merchant.displayName,
    cities: cities.filter((c) => mine.has(c.id)).map((c) => ({ id: c.id, name: c.name })),
    specs,
    subjects,
  };
}
