import { offerUnitPrice } from "@pedilo/domain";

type OfferTerms = Parameters<typeof offerUnitPrice>[0];

export interface IndexedProduct {
  productId: string;
  name: string;
  imageUrl: string | null;
  fromPriceMinor: number;
  /** Puede faltar: la API publicada antes que esta app todavía no lo manda. */
  categoryId?: string | null;
  merchant: { slug: string; name: string; openNow: boolean };
}
interface CityOffer {
  merchant: { slug: string };
  offer: OfferTerms & { label: string };
}
export interface Deal {
  label: string;
  /** Precio ya con el descuento. Null si depende del total del pedido. */
  priceMinor: number | null;
}
export type CategoryProduct<P> = P & { deal: Deal | null };

const LIMIT = 48;
/** Con menos ofertas no se arma una fila aparte, casi vacía: van primeras entre los productos. */
const MIN_DEALS = 3;

/** Lo que conviene mostrar de un producto: el menor precio con oferta o, si depende del pedido, su etiqueta. */
function dealOf(product: IndexedProduct, offers: CityOffer[]): Deal | null {
  let best: Deal | null = null;
  for (const { merchant, offer } of offers) {
    if (merchant.slug !== product.merchant.slug) continue;
    if (offer.productIds && !offer.productIds.includes(product.productId)) continue;
    const priceMinor = offerUnitPrice(offer, product.productId, product.fromPriceMinor);
    if (!best || (priceMinor !== null && (best.priceMinor === null || priceMinor < best.priceMinor))) best = { label: offer.label, priceMinor };
  }
  return best;
}

/** Una vuelta por comercio por ronda: uno con mil productos no tapa al resto. */
function interleave<P extends IndexedProduct>(products: P[]): P[] {
  const queues = new Map<string, P[]>();
  for (const p of products) queues.set(p.merchant.slug, [...(queues.get(p.merchant.slug) ?? []), p]);
  const out: P[] = [];
  for (let round = 0; out.length < products.length; round++) for (const queue of queues.values()) if (queue[round]) out.push(queue[round]!);
  return out;
}

/**
 * Productos de una categoría o subcategoría del inicio (ADR 0138): los que están en oferta y el resto.
 * Primero lo que se puede pedir ahora y, dentro de eso, lo que tiene foto.
 */
export function categoryProducts<P extends IndexedProduct>(
  products: P[],
  { typeIds, merchantSlugs, offers }: { typeIds: ReadonlySet<string>; merchantSlugs: ReadonlySet<string>; offers: CityOffer[] },
): { deals: CategoryProduct<P>[]; rest: CategoryProduct<P>[] } {
  const own = products.filter((p) => p.categoryId && typeIds.has(p.categoryId) && merchantSlugs.has(p.merchant.slug));
  const score = (p: P) => Number(p.merchant.openNow) * 2 + Number(p.imageUrl !== null);
  const ordered = [3, 2, 1, 0].flatMap((s) => interleave(own.filter((p) => score(p) === s))).map((p) => ({ ...p, deal: dealOf(p, offers) }));
  const deals = ordered.filter((p) => p.deal);
  const rest = ordered.filter((p) => !p.deal);
  return deals.length < MIN_DEALS ? { deals: [], rest: [...deals, ...rest].slice(0, LIMIT) } : { deals: deals.slice(0, LIMIT), rest: rest.slice(0, LIMIT) };
}

/** Foto de cada tipo: la de un producto que lo representa, de un comercio abierto si hay. */
export function typePhotos(products: IndexedProduct[]): Map<string, string> {
  const photos = new Map<string, string>();
  for (const open of [true, false])
    for (const p of products) if (p.merchant.openNow === open && p.categoryId && p.imageUrl && !photos.has(p.categoryId)) photos.set(p.categoryId, p.imageUrl);
  return photos;
}
