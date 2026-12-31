import { and, asc, eq, isNull, sql } from "drizzle-orm";

import type { Db } from "../../db/client";
import { media, photoPath, processPhoto } from "../../lib/media";
import type { MasterCatalog } from "../master-catalog/client";
import { catalogPhotoQueue, products } from "./schema";

const BATCH = 4;
const MAX_ATTEMPTS = 5;

/**
 * Pone la foto del catálogo maestro a unos pocos productos que la esperan (ADR 0134). Solo a los que
 * están a la venta: así no se guardan fotos de lo que nunca se vende. Devuelve cuántos resolvió.
 */
export async function fillCatalogPhotos(db: Db, catalog: MasterCatalog, onError: (err: unknown, productId: string) => void = () => {}): Promise<number> {
  const waiting = await db
    .select({ id: products.id, merchantId: products.merchantId, barcode: products.barcode, imagePath: products.imagePath, attempts: catalogPhotoQueue.attempts })
    .from(catalogPhotoQueue)
    .innerJoin(products, eq(products.id, catalogPhotoQueue.productId))
    .where(and(eq(products.available, true), eq(products.active, true)))
    .orderBy(asc(catalogPhotoQueue.attempts), asc(catalogPhotoQueue.createdAt))
    .limit(BATCH);
  const results = await Promise.all(
    waiting.map(async (p) => {
      try {
        if (!p.imagePath && p.barcode) await fill(db, catalog, { ...p, barcode: p.barcode });
        await db.delete(catalogPhotoQueue).where(eq(catalogPhotoQueue.productId, p.id));
        return true;
      } catch (err) {
        onError(err, p.id);
        if (p.attempts + 1 >= MAX_ATTEMPTS) await db.delete(catalogPhotoQueue).where(eq(catalogPhotoQueue.productId, p.id));
        else await db.update(catalogPhotoQueue).set({ attempts: sql`${catalogPhotoQueue.attempts} + 1` }).where(eq(catalogPhotoQueue.productId, p.id));
        return false;
      }
    }),
  );
  return results.filter(Boolean).length;
}

async function fill(db: Db, catalog: MasterCatalog, p: { id: string; merchantId: string; barcode: string }) {
  const item = await catalog.byCode(p.barcode);
  if (!item?.imageUrl) return;
  const image = await processPhoto(await catalog.fetchImage(item.imageUrl), "product");
  const path = photoPath(p.merchantId, `product-${p.id}`);
  await media.putPhoto(path, image);
  // Si mientras tanto el comercio subió la suya, gana la suya.
  const saved = await db
    .update(products)
    .set({ imagePath: path })
    .where(and(eq(products.id, p.id), isNull(products.imagePath)))
    .returning({ id: products.id });
  if (saved.length === 0) await media.remove(path).catch(() => undefined);
}
