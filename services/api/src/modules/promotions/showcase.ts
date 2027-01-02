import type { DbOrTx } from "../../db/client";
import { type CityProductDto, listCityOrderableProducts } from "../menu/service";
import type { PublicOfferDto } from "./service";

export interface OfferShowcase {
  /** El producto, si la oferta alcanza a uno solo que se puede pedir: el toque lo abre. */
  product: CityProductDto | null;
  /** Foto de lo que está en oferta, si alguno de sus productos tiene. */
  photoUrl: string | null;
}

/** Qué mostrar de cada oferta en el inicio (ADR 0140), por id de oferta. */
export async function offerShowcase(
  db: DbOrTx,
  merchants: Array<{ id: string; slug: string; displayName: string; openNow: boolean }>,
  offers: PublicOfferDto[],
  adult = false,
): Promise<Map<string, OfferShowcase>> {
  const found = new Map(
    (await listCityOrderableProducts(db, merchants, [...new Set(offers.flatMap((o) => o.productIds ?? []))], adult)).map((p) => [p.productId, p]),
  );
  return new Map(
    offers.map((o) => {
      const items = (o.productIds ?? []).flatMap((id) => found.get(id) ?? []).sort((a, b) => a.name.localeCompare(b.name, "es"));
      return [o.id, { product: items.length === 1 ? items[0]! : null, photoUrl: items.find((p) => p.imageUrl)?.imageUrl ?? null }];
    }),
  );
}
