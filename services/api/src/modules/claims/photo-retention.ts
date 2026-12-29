import { isClaimOpen, ClaimStatus, PRIVATE_PHOTO_RETENTION_DAYS } from "@pedilo/domain";
import { and, eq, inArray, isNotNull, isNull, lt, ne, notExists, sql } from "drizzle-orm";

import type { Db, DbOrTx } from "../../db/client";
import { forEachConcurrent } from "../../lib/for-each-concurrent";
import { media } from "../../lib/media";
import { orders } from "../orders/schema";
import { DELETED_CUSTOMER_NAME } from "../orders/service";
import { claimEvents, claimEvidence, claims } from "./schema";

const BATCH = 50;
const OPEN = Object.values(ClaimStatus).filter(isClaimOpen);
const CLOSED = [ClaimStatus.RESOLVED, ClaimStatus.CLOSED];

export const DELETED_CLAIM_TEXT = "Texto eliminado";

/**
 * Lo que escribió en sus reclamos quien eliminó su cuenta (ADR 0125). Un reclamo abierto lo conserva
 * hasta cerrarse, para poder resolverlo: de ese se ocupa el ciclo de limpieza.
 */
export async function forgetClaimTexts(db: DbOrTx): Promise<void> {
  const rows = await db
    .select({ id: claims.id })
    .from(claims)
    .innerJoin(orders, eq(orders.id, claims.orderId))
    .where(
      and(
        inArray(claims.status, CLOSED),
        ne(claims.description, DELETED_CLAIM_TEXT),
        isNull(orders.customerUserId),
        eq(orders.customerName, DELETED_CUSTOMER_NAME),
      ),
    );
  const ids = rows.map((r) => r.id);
  if (ids.length === 0) return;
  await db.update(claimEvents).set({ body: null }).where(and(inArray(claimEvents.claimId, ids), eq(claimEvents.actor, "CUSTOMER")));
  // `updatedAt` igual: de ahí se cuenta el plazo de las fotos.
  await db.update(claims).set({ description: DELETED_CLAIM_TEXT, updatedAt: sql`${claims.updatedAt}` }).where(inArray(claims.id, ids));
}

/**
 * Borra los comprobantes de transferencia y las fotos de reclamos que ya cumplieron su plazo
 * (ADR 0095). Con un reclamo abierto no se borra nada de ese pedido. Primero el archivo y después
 * la base: si el almacenamiento falla, se reintenta en el próximo ciclo.
 */
export async function purgeOldPrivatePhotos(db: Db, now = new Date()): Promise<number> {
  await forgetClaimTexts(db);
  const cutoff = new Date(now.getTime() - PRIVATE_PHOTO_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const openClaim = db.select({ one: sql`1` }).from(claims).where(and(eq(claims.orderId, orders.id), inArray(claims.status, OPEN)));
  const [receipts, evidence] = await Promise.all([
    db
      .select({ id: orders.id, path: orders.transferReceiptPath })
      .from(orders)
      .where(and(isNotNull(orders.transferReceiptPath), lt(orders.transferReceiptAt, cutoff), notExists(openClaim)))
      .limit(BATCH),
    db
      .select({ id: claimEvidence.id, path: claimEvidence.imagePath })
      .from(claimEvidence)
      .innerJoin(claims, eq(claims.id, claimEvidence.claimId))
      .where(
        and(
          inArray(claims.status, CLOSED),
          // Cerrado sin solución no guarda `resolvedAt`: vale el último cambio.
          lt(sql`coalesce(${claims.resolvedAt}, ${claims.updatedAt})`, sql`${cutoff.toISOString()}::timestamptz`),
        ),
      )
      .limit(BATCH),
  ]);
  await forEachConcurrent(receipts, 5, async ({ id, path }) => {
    await media.remove(path!);
    // Con la ruta: si justo subieron otro, ese queda.
    await db
      .update(orders)
      .set({ transferReceiptPath: null, transferReceiptAt: null })
      .where(and(eq(orders.id, id), eq(orders.transferReceiptPath, path!)));
  });
  await forEachConcurrent(evidence, 5, async ({ id, path }) => {
    await media.remove(path);
    await db.delete(claimEvidence).where(eq(claimEvidence.id, id));
  });
  return receipts.length + evidence.length;
}
