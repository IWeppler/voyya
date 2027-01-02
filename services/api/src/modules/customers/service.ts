import { and, asc, eq } from "drizzle-orm";

import type { Db } from "../../db/client";
import { badRequest, notFound } from "../../lib/errors";
import { type Actor, recordAudit } from "../audit/service";
import { customerProfiles, users } from "../identity/schema";
import { merchants } from "../merchants/schema";
import { merchantListedCondition } from "../merchants/service";
import { customerFavorites } from "./schema";

/** El admin corrige el nombre o el celular de una cuenta, o la marca como de prueba (ADR 0110). */
export async function updateCustomer(db: Db, userId: string, input: { name: string; phone: string; isTest: boolean; resetBirthDate?: boolean | undefined }, actor: Actor): Promise<void> {
  if (input.phone.replace(/\D/g, "").length < 8) throw badRequest("Revisá el celular.", { reason: "INVALID_CONTACT" });
  await db.transaction(async (tx) => {
    const [profile] = await tx
      .update(customerProfiles)
      .set({ displayName: input.name, phone: input.phone, ...(input.resetBirthDate && { birthDate: null }), updatedAt: new Date() })
      .where(eq(customerProfiles.userId, userId))
      .returning({ userId: customerProfiles.userId });
    if (!profile) throw notFound("Cliente");
    await tx.update(users).set({ isTest: input.isTest, updatedAt: new Date() }).where(eq(users.id, userId));
    // La auditoría no guarda los datos de la persona.
    await recordAudit(tx, actor, { action: "customer.updated", entityType: "user", entityId: userId, after: { isTest: input.isTest, ...(input.resetBirthDate && { birthDateReset: true }) } });
  });
}

export async function listCustomerFavorites(db: Db, userId: string): Promise<{ merchantIds: string[] }> {
  const rows = await db
    .select({ merchantId: customerFavorites.merchantId })
    .from(customerFavorites)
    .where(eq(customerFavorites.userId, userId))
    .orderBy(asc(customerFavorites.createdAt));
  return { merchantIds: rows.map((row) => row.merchantId) };
}

export async function addCustomerFavorite(db: Db, userId: string, merchantId: string): Promise<void> {
  const [merchant] = await db
    .select({ id: merchants.id })
    .from(merchants)
    .where(and(eq(merchants.id, merchantId), await merchantListedCondition(db)));
  if (!merchant) throw notFound("Comercio");

  await db.insert(customerFavorites).values({ userId, merchantId }).onConflictDoNothing();
}

export async function removeCustomerFavorite(db: Db, userId: string, merchantId: string): Promise<void> {
  await db
    .delete(customerFavorites)
    .where(and(eq(customerFavorites.userId, userId), eq(customerFavorites.merchantId, merchantId)));
}
