import { and, gt, inArray, max, sql } from "drizzle-orm";

import type { Db, DbOrTx } from "../../db/client";
import { referencePrices } from "./schema";
import type { ReferencePrice } from "./sepa";

/** Con la inflación, un precio de hace más tiempo confunde más de lo que ayuda. */
const FRESH = sql`now() - interval '45 days'`;

/** Código de barras → precio típico en centavos. Los que no tienen referencia no están. */
export async function referencePricesFor(db: DbOrTx, barcodes: string[]): Promise<Map<string, number>> {
  if (barcodes.length === 0) return new Map();
  const rows = await db
    .select({ barcode: referencePrices.barcode, priceMinor: referencePrices.priceMinor })
    .from(referencePrices)
    .where(and(inArray(referencePrices.barcode, [...new Set(barcodes)]), gt(referencePrices.updatedAt, FRESH)));
  return new Map(rows.map((r) => [r.barcode, r.priceMinor]));
}

/** De cuándo son. null = nunca se cargaron, o ya no sirven. */
export async function referencePricesUpdatedAt(db: DbOrTx): Promise<Date | null> {
  const [row] = await db.select({ at: max(referencePrices.updatedAt) }).from(referencePrices).where(gt(referencePrices.updatedAt, FRESH));
  return row?.at ?? null;
}

const BATCH = 5000;

/** Reemplaza todos los precios de una vez: nadie ve la lista a medio cargar. */
export async function replaceReferencePrices(db: Db, prices: ReferencePrice[], at: Date): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.delete(referencePrices);
    for (let i = 0; i < prices.length; i += BATCH) await tx.insert(referencePrices).values(prices.slice(i, i + BATCH).map((p) => ({ ...p, updatedAt: at })));
  });
}
