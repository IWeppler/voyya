import { bestPromotion, type PromotionRule } from "@pedilo/domain";

type Offer = PromotionRule & { title: string };
export interface CartDiscount {
  title: string;
  discountMinor: number;
  /** El comercio regala el envío: se ve en la fila del envío y no como otro descuento. */
  freeDelivery: boolean;
}

/**
 * La oferta del comercio sobre el pedido, con la misma regla que la API: una sola, la que más descuenta.
 * La cotización exacta (con cupones y promos de Voyya) pide cuenta; hasta tenerla, quien arma el pedido
 * sin ingresar tiene que ver igual el precio que le mostró la ficha (ADR 0140).
 */
export function cartDiscount(offers: readonly Offer[], lines: readonly { productId: string; unitPriceMinor: number; quantity: number }[], deliveryFeeMinor = 0): CartDiscount | null {
  const best = bestPromotion(offers, lines.map((l) => ({ productId: l.productId, totalMinor: l.unitPriceMinor * l.quantity, quantity: l.quantity })), { deliveryFeeMinor });
  return best && { title: best.rule.title, discountMinor: best.discountMinor, freeDelivery: best.rule.discountType === "FREE_DELIVERY" };
}
