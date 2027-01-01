/**
 * Revisión de las imágenes que suben los comercios: banners y la imagen de una oferta (ADR 0105).
 * Lo que puede observar la IA, con el motivo listo para mandarle al comercio. Los mismos motivos
 * son los frecuentes del admin: el rechazo tiene que decir qué corregir.
 */
export const AdReviewKind = { BANNER: "BANNER", PROMO_IMAGE: "PROMO_IMAGE" } as const;
export type AdReviewKind = (typeof AdReviewKind)[keyof typeof AdReviewKind];

export const AD_ISSUES = [
  "CONTACT",
  "UNREADABLE",
  "LOW_QUALITY",
  "NOT_BUSINESS",
  "PRICE_CLAIM",
  "ALCOHOL_NOTICE",
  "PROHIBITED",
  "DISCOUNT_TEXT",
  "BOTTOM_ZONE",
  "OTHER",
] as const;
export type AdIssue = (typeof AD_ISSUES)[number];

/** `label`: lo que ve el admin. `reason`: lo que lee el comercio; null = lo escribe el admin. */
export const AD_ISSUE_TEXT: Record<AdIssue, { label: string; reason: string | null; only?: AdReviewKind }> = {
  CONTACT: { label: "Teléfono, WhatsApp o links", reason: "Tiene teléfonos, WhatsApp o links. Sacalos: los pedidos se hacen por Voyya." },
  UNREADABLE: { label: "No se lee el texto", reason: "El texto no se lee bien en un celular. Usá menos texto y más grande." },
  LOW_QUALITY: {
    label: "Se ve mal",
    reason: "La imagen tiene poca resolución o se ve pixelada. Subí una foto más nítida.",
  },
  NOT_BUSINESS: {
    label: "No parece del comercio",
    reason: "La foto no es de tu comercio o tus productos, o tiene marcas de agua de otros.",
  },
  PRICE_CLAIM: {
    label: "Precio o descuento dudoso",
    reason: "La imagen escribe un precio o un descuento: no lo pongas, lo agrega Voyya al lado de la foto y siempre es el de tu menú.",
    only: "BANNER",
  },
  ALCOHOL_NOTICE: {
    label: "Alcohol sin la leyenda",
    reason: "Promociona alcohol sin la leyenda «Beber con moderación. Prohibida su venta a menores de 18 años».",
  },
  PROHIBITED: { label: "Contenido no permitido", reason: "Muestra contenido que no podemos publicar en la app. Subí otra imagen." },
  DISCOUNT_TEXT: {
    label: "Escribe un descuento",
    reason: "La imagen escribe un descuento o un precio: no lo pongas, lo agrega Voyya y siempre coincide con lo que se cobra.",
    only: "PROMO_IMAGE",
  },
  // El nombre quedó de cuando el descuento iba abajo (ADR 0140): está guardado en las revisiones hechas.
  BOTTOM_ZONE: {
    label: "La etiqueta del descuento tapa algo",
    reason: "Hay texto o algo importante arriba a la izquierda, donde va la etiqueta del descuento. Dejá esa esquina libre.",
    only: "PROMO_IMAGE",
  },
  OTHER: { label: "Otra duda", reason: null },
};

/** Motivos listos para rechazar, según qué se revisa. */
export const adRejectionReasons = (kind: AdReviewKind): string[] =>
  AD_ISSUES.flatMap((i) => {
    const t = AD_ISSUE_TEXT[i];
    return t.reason && (!t.only || t.only === kind) ? [t.reason] : [];
  });
