import { bestPromotion, type DiscountLine, formatARSWhole, offerDeal, type PromotionRule } from "@pedilo/domain";

export type ProductOffer = PromotionRule & { label: string };

/** Lo que dice el talonario de la ficha de un producto (ADR 0140). */
export interface ProductTicket {
  label: string;
  title: string;
  detail: string | null;
}

const covers = (o: PromotionRule, productId: string) => o.productIds === null || o.productIds.includes(productId);
const isFree = (o: PromotionRule) => o.discountType === "FREE_DELIVERY";

/**
 * Cuánto menos se paga por agregar esta línea a lo que ya hay en el carrito. Las ofertas no se suman:
 * el pedido lleva la que más descuenta. Por eso se compara el carrito con la línea y sin ella.
 */
export function addedDiscount(offers: readonly ProductOffer[], inCart: readonly DiscountLine[], line: DiscountLine): { offer: ProductOffer | null; discountMinor: number } {
  const rules = offers.filter((o) => !isFree(o));
  const after = bestPromotion(rules, [...inCart, line]);
  const before = bestPromotion(rules, inCart);
  const discountMinor = Math.max(0, (after?.discountMinor ?? 0) - (before?.discountMinor ?? 0));
  return { offer: discountMinor > 0 ? after!.rule : null, discountMinor: Math.min(discountMinor, line.totalMinor) };
}

/** La oferta que se le muestra a este producto: la que ya descuenta o, si no, la que está más cerca de hacerlo. */
export function productTicket(offers: readonly ProductOffer[], productId: string, unitPriceMinor: number, inCart: readonly DiscountLine[], quantity: number): ProductTicket | null {
  const mine = offers.filter((o) => covers(o, productId));
  if (mine.length === 0) return null;
  const applied = addedDiscount(offers, inCart, { productId, totalMinor: unitPriceMinor * quantity, quantity }).offer;
  if (applied && covers(applied, productId)) {
    const detail =
      applied.discountType === "FIXED" ? "Uno por pedido" : applied.maxDiscountMinor ? `Hasta ${formatARSWhole(applied.maxDiscountMinor)} por pedido` : null;
    return { label: applied.label, title: "Ya está aplicado", detail };
  }
  const alone = mine.find((o) => bestPromotion([o], inCart) === null && o.discountType === "NXM" && o.minSubtotalMinor === 0);
  const deal = alone && offerDeal(alone, productId, unitPriceMinor);
  if (alone && deal) return { label: alone.label, title: `Llevando ${deal.quantity}`, detail: `Pagás ${formatARSWhole(deal.priceMinor)} por los ${deal.quantity}` };
  const next = mine.find((o) => !isFree(o)) ?? mine[0]!;
  if (next.minSubtotalMinor > 0) return { label: next.label, title: isFree(next) ? "En tu pedido" : "Se descuenta solo", detail: `Comprando desde ${formatARSWhole(next.minSubtotalMinor)}` };
  if (isFree(next)) return { label: next.label, title: "En tu pedido", detail: "Si te lo llevan a tu casa" };
  return { label: next.label, title: "Ya la usás en tu carrito", detail: "Las ofertas no se suman" };
}
