import { type ClaimReason, claimTodo, type ClaimTodo, ClaimStatus } from "@pedilo/domain";
import { and, desc, eq, inArray, max, notInArray } from "drizzle-orm";

import type { DbOrTx } from "../../db/client";
import { claimEvents, claims } from "./schema";

export interface PendingClaim {
  id: string;
  code: string;
  reason: ClaimReason;
  todo: ClaimTodo;
  /** Hasta cuándo puede proponer; null si ya propuso. */
  dueAt: string | null;
  /** Última novedad que no es del comercio: cambia con cada una, así se avisa una sola vez por novedad. */
  eventAt: string;
}

/**
 * Reclamos que esperan al comercio, para el pulso del panel (ADR 0117). `version` cambia con
 * cualquier novedad: todo cambio de un reclamo deja un evento. No revisa permisos: los revisa el pulso.
 */
export async function claimsPulse(db: DbOrTx, merchantId: string): Promise<{ version: string; pending: PendingClaim[] }> {
  const [[last], open] = await Promise.all([
    db.select({ at: max(claimEvents.createdAt) }).from(claimEvents).innerJoin(claims, eq(claims.id, claimEvents.claimId)).where(eq(claims.merchantId, merchantId)),
    db
      .select()
      .from(claims)
      .where(and(eq(claims.merchantId, merchantId), notInArray(claims.status, [ClaimStatus.RESOLVED, ClaimStatus.CLOSED]))),
  ]);
  const events = open.length
    ? await db
        .select({ claimId: claimEvents.claimId, actor: claimEvents.actor, kind: claimEvents.kind, createdAt: claimEvents.createdAt })
        .from(claimEvents)
        .where(inArray(claimEvents.claimId, open.map((c) => c.id)))
        .orderBy(desc(claimEvents.createdAt))
    : [];
  const pending = open.flatMap((c): PendingClaim[] => {
    const mine = events.filter((e) => e.claimId === c.id);
    const todo = claimTodo(c.status, mine[0]);
    if (!todo) return [];
    const news = mine.find((e) => e.actor !== "MERCHANT")?.createdAt ?? c.createdAt;
    return [{ id: c.id, code: c.orderCode, reason: c.reason, todo, dueAt: todo === "RESPOND" ? c.merchantDueAt.toISOString() : null, eventAt: news.toISOString() }];
  });
  // Primero lo que vence.
  pending.sort((a, b) => (a.dueAt ?? "9").localeCompare(b.dueAt ?? "9") || a.eventAt.localeCompare(b.eventAt));
  return { version: last?.at?.toISOString() ?? "0", pending };
}
