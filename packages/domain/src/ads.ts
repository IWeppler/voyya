import { formatARSWhole } from "./money";
import { dealPrice, DiscountType, offerDeal, offerScope, type PromotionRule } from "./promotions";

/**
 * Publicidad de los comercios (ADR 0106): dónde aparece, qué promociona y cuánto dura. El precio
 * sale de un paquete (lugar + duración) que arma el admin.
 */
export const AdPlacement = {
  /** Banner en el inicio de la app (ADR 0048). */
  BANNER: "BANNER",
  /** Primeros lugares de la lista de comercios (ADR 0073). */
  FEATURED: "FEATURED",
} as const;
export type AdPlacement = (typeof AdPlacement)[keyof typeof AdPlacement];

/** Qué promociona un banner: define a dónde lleva el toque. */
export const AdTarget = { MERCHANT: "MERCHANT", PRODUCT: "PRODUCT", OFFER: "OFFER" } as const;
export type AdTarget = (typeof AdTarget)[keyof typeof AdTarget];

/** Hasta 90 días. */
export const AD_MAX_HOURS = 90 * 24;
export const AD_MAX_PACKAGES = 8;

/** «24 horas», «36 horas», «3 días». */
export function adDurationLabel(hours: number): string {
  if (hours > 24 && hours % 24 === 0) return `${hours / 24} días`;
  return hours === 1 ? "1 hora" : `${hours} horas`;
}

/**
 * Cuánto se ahorra por hora, en porcentaje entero, contra el paquete más corto. 0 si no conviene
 * o no hay con qué comparar.
 */
export function adSavingPercent(pkg: { hours: number; priceMinor: number }, all: ReadonlyArray<{ hours: number; priceMinor: number }>): number {
  const base = all.reduce<{ hours: number; priceMinor: number } | null>((min, p) => (!min || p.hours < min.hours ? p : min), null);
  if (!base || base.priceMinor === 0 || base.hours >= pkg.hours) return 0;
  return Math.max(0, Math.floor((1 - pkg.priceMinor / pkg.hours / (base.priceMinor / base.hours)) * 100 + 1e-9));
}

/**
 * Foto de un banner (ADR 0140): la app la muestra a la derecha, cortada en diagonal, y escribe el
 * texto al lado. Casi cuadrada: es lo que se ve de ella en un celular (1,12) y en una computadora (1,33).
 */
export const AD_IMAGE = { aspect: 1.2, minWidth: 480, minHeight: 400, width: 960, height: 800, maxBytes: 2 * 1024 * 1024 } as const;

/** Lo que dice un banner. Lo arma Voyya con los datos del comercio, así el precio siempre es el de hoy (ADR 0140). */
export interface AdCopy {
  title: string;
  /** «$ 18.500», «2 por $ 4.200». */
  price: string | null;
  /** El comercio o, si se promociona el comercio, su rubro. */
  detail: string;
  /** Mínimo de compra y tope de la oferta. */
  terms: string | null;
  cta: "Pedir" | "Ver tienda";
  /** Promociona una oferta: va en coral. */
  offer: boolean;
}

type AdProduct = { productId: string; name: string; fromPriceMinor: number; /** El precio depende de lo que elija. */ priceFrom: boolean };
type AdOffer = PromotionRule & { label: string; productNames: readonly string[] | null };

export type AdSubjectData =
  | { target: typeof AdTarget.MERCHANT; merchantName: string; category: string }
  | { target: typeof AdTarget.PRODUCT; merchantName: string; product: AdProduct; offers: readonly AdOffer[] }
  | { target: typeof AdTarget.OFFER; merchantName: string; offer: AdOffer; /** Si alcanza a uno solo. */ product: AdProduct | null };

export function adCopy(s: AdSubjectData): AdCopy {
  if (s.target === AdTarget.MERCHANT) return { title: s.merchantName, price: null, detail: s.category, terms: null, cta: "Ver tienda", offer: false };
  const base = { detail: s.merchantName, cta: "Pedir" as const };
  if (s.target === AdTarget.PRODUCT) {
    const { productId, name, fromPriceMinor, priceFrom } = s.product;
    // Con una oferta que lo rebaja, el precio es ese: es el que va a ver al abrirlo.
    const deals = s.offers.flatMap((o) => offerDeal(o, productId, fromPriceMinor) ?? []).filter((d) => d.quantity === 1);
    return { ...base, title: name, price: dealPrice({ quantity: 1, priceMinor: Math.min(fromPriceMinor, ...deals.map((d) => d.priceMinor)) }, priceFrom), terms: null, offer: false };
  }
  const { offer, product } = s;
  const deal = product && offerDeal(offer, product.productId, product.fromPriceMinor);
  const scope = product ? `en ${product.name}` : offerScope(offer.productNames).replace(/^E/, "e");
  const terms = [
    offer.minSubtotalMinor > 0 ? `Comprando desde ${formatARSWhole(offer.minSubtotalMinor)}` : null,
    offer.maxDiscountMinor ? `tope ${formatARSWhole(offer.maxDiscountMinor)}` : null,
  ].filter(Boolean);
  return {
    ...base,
    title: offer.discountType === DiscountType.FREE_DELIVERY ? offer.label : `${offer.label} ${scope}`,
    price: deal ? dealPrice(deal, product!.priceFrom) : null,
    terms: terms.length > 0 ? terms.join(", ").replace(/^t/, "T") : null,
    offer: true,
  };
}
