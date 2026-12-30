import { adDurationLabel, AdPlacement, formatARSWhole } from "@pedilo/domain";
import { and, desc, eq, gt, inArray, isNull, lte, or, sql } from "drizzle-orm";

import type { Db, DbOrTx } from "../../db/client";
import { badRequest, conflict, notFound } from "../../lib/errors";
import { type Actor, recordAudit } from "../audit/service";
import { chargeAdFee } from "../billing/service";
import { findActiveCityBySlug, getCity } from "../geography/service";
import { getMerchantAccess, getMerchantNames, merchantCityIds, merchantHiddenReason } from "../merchants/service";
import { enqueueAdNotification } from "../notifications/service";
import type { EventChannel } from "../../lib/event-channel";
import { type FeaturedPlacementRow, featuredPlacements, featuredPlacementStats } from "./schema";
import { nextFreeStart, peakOverlap } from "./slots";
import { adDates, assertMerchantVisible, getAdSettings, hoursOf, priceOf, shortWhen } from "./service";

/**
 * «Destacado» en la lista de comercios (ADR 0073). Se vende por paquete (ADR 0106): lo compra el
 * comercio y sale al acreditarse el pago, o lo carga el admin y se cobra en la liquidación.
 */

/** Uno sin pagar se deja de mostrar a los 3 días: da tiempo a confirmar una transferencia (ADR 0132). */
const UNPAID_MS = 3 * 24 * 60 * 60 * 1000;

/** Los que salieron o van a salir, y los que todavía esperan el pago. */
const notAbandoned = (now: Date) => or(eq(featuredPlacements.status, "ACTIVE"), gt(featuredPlacements.createdAt, new Date(now.getTime() - UNPAID_MS)));

export type FeaturedPhase = "AWAITING_PAYMENT" | "SCHEDULED" | "LIVE" | "ENDED" | "CANCELLED";

export interface FeaturedDto {
  id: string;
  merchantId: string;
  merchantName: string;
  cityId: string;
  startsAt: string;
  endsAt: string;
  hours: number;
  priceMinor: number;
  phase: FeaturedPhase;
  cancelledAt: string | null;
  /** Veces que se mostró y que lo tocaron, entre el inicio y la lista. */
  impressions: number;

  webImpressions: number;

  webClicks: number;
  clicks: number;
}

function phaseOf(row: FeaturedPlacementRow, now: Date): FeaturedPhase {
  if (row.cancelledAt) return "CANCELLED";
  if (row.status === "AWAITING_PAYMENT") return "AWAITING_PAYMENT";
  if (row.endsAt <= now) return "ENDED";
  return row.startsAt <= now ? "LIVE" : "SCHEDULED";
}

export const featuredDto = async (db: DbOrTx, row: FeaturedPlacementRow): Promise<FeaturedDto> => (await toDtos(db, [row]))[0]!;

async function toDtos(db: DbOrTx, rows: FeaturedPlacementRow[], now = new Date()): Promise<FeaturedDto[]> {
  const names = await getMerchantNames(db, [...new Set(rows.map((r) => r.merchantId))]);
  const stats = rows.length
    ? await db
        .select({
          placementId: featuredPlacementStats.placementId,
          impressions: sql<number>`sum(${featuredPlacementStats.impressions})::int`,
          clicks: sql<number>`sum(${featuredPlacementStats.clicks})::int`,
          webImpressions: sql<number>`sum(${featuredPlacementStats.webImpressions})::int`,
          webClicks: sql<number>`sum(${featuredPlacementStats.webClicks})::int`,
        })
        .from(featuredPlacementStats)
        .where(inArray(featuredPlacementStats.placementId, rows.map((r) => r.id)))
        .groupBy(featuredPlacementStats.placementId)
    : [];
  const totals = new Map(stats.map((s) => [s.placementId, s]));
  return rows.map((r) => ({
    id: r.id,
    merchantId: r.merchantId,
    merchantName: names.get(r.merchantId) ?? "—",
    cityId: r.cityId,
    startsAt: r.startsAt.toISOString(),
    endsAt: r.endsAt.toISOString(),
    hours: hoursOf(r.startsAt, r.endsAt),
    priceMinor: r.priceMinor,
    phase: phaseOf(r, now),
    cancelledAt: r.cancelledAt?.toISOString() ?? null,
    impressions: totals.get(r.id)?.impressions ?? 0,
    webImpressions: totals.get(r.id)?.webImpressions ?? 0,
    webClicks: totals.get(r.id)?.webClicks ?? 0,
    clicks: totals.get(r.id)?.clicks ?? 0,
  }));
}

/**
 * Una vista o un toque de un destacado, sumado al lugar que el comercio tiene vigente ahora. Si no
 * tiene ninguno (venció mientras la persona miraba) no cuenta.
 */
export async function trackFeatured(
  db: Db,
  merchantId: string,
  surface: "HOME" | "LIST",
  kind: "impression" | "click",
  channel: EventChannel = "APP",
  now = new Date(),
): Promise<void> {
  const [live] = await db
    .select({ id: featuredPlacements.id })
    .from(featuredPlacements)
    .where(
      and(
        eq(featuredPlacements.merchantId, merchantId),
        eq(featuredPlacements.status, "ACTIVE"),
        isNull(featuredPlacements.cancelledAt),
        lte(featuredPlacements.startsAt, now),
        gt(featuredPlacements.endsAt, now),
      ),
    )
    .orderBy(desc(featuredPlacements.createdAt))
    .limit(1);
  if (!live) return;
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(now);
  const web = channel === "WEB" ? 1 : 0;
  const inc =
    kind === "impression"
      ? { impressions: 1, clicks: 0, webImpressions: web, webClicks: 0 }
      : { impressions: 0, clicks: 1, webImpressions: 0, webClicks: web };
  await db
    .insert(featuredPlacementStats)
    .values({ placementId: live.id, day, surface, ...inc })
    .onConflictDoUpdate({
      target: [featuredPlacementStats.placementId, featuredPlacementStats.day, featuredPlacementStats.surface],
      set:
        kind === "impression"
          ? { impressions: sql`${featuredPlacementStats.impressions} + 1`, webImpressions: sql`${featuredPlacementStats.webImpressions} + ${web}` }
          : { clicks: sql`${featuredPlacementStats.clicks} + 1`, webClicks: sql`${featuredPlacementStats.webClicks} + ${web}` },
    });
}

/** Los últimos: primero los que esperan el pago (el admin confirma las transferencias), después los vigentes. */
export async function listFeatured(db: Db, now = new Date()): Promise<FeaturedDto[]> {
  const rows = await db
    .select()
    .from(featuredPlacements)
    .where(notAbandoned(now))
    .orderBy(desc(featuredPlacements.endsAt))
    .limit(100);
  const order: Record<FeaturedPhase, number> = { AWAITING_PAYMENT: 0, LIVE: 1, SCHEDULED: 2, ENDED: 3, CANCELLED: 4 };
  return (await toDtos(db, rows)).sort((a, b) => order[a.phase] - order[b.phase]);
}

export interface FeaturedInput {
  cityId: string;
  hours: number;
  startsAt?: string | undefined;
}

export async function loadFeatured(db: DbOrTx, merchantId: string, id: string): Promise<FeaturedPlacementRow> {
  const [row] = await db.select().from(featuredPlacements).where(and(eq(featuredPlacements.id, id), eq(featuredPlacements.merchantId, merchantId)));
  if (!row) throw notFound("Destacado");
  return row;
}

/** La pantalla del comercio a la que vuelve Mercado Pago. */
export const featuredPath = (f: Pick<FeaturedPlacementRow, "merchantId" | "id">) => `/m/${f.merchantId}/banners/featured/${f.id}`;

type Dates = Pick<FeaturedPlacementRow, "startsAt" | "endsAt">;

/** Las horas se pagan enteras: si el pago llegó después del inicio, las dos fechas se corren. */
function datesFrom(f: Dates, from: Date): Dates {
  const late = Math.max(0, from.getTime() - f.startsAt.getTime());
  return { startsAt: new Date(f.startsAt.getTime() + late), endsAt: new Date(f.endsAt.getTime() + late) };
}

/** Los que ya salieron o van a salir y terminan después de esa fecha, en la misma ciudad. */
const takenFeatured = (tx: DbOrTx, cityId: string, from: Date) =>
  tx
    .select({ merchantId: featuredPlacements.merchantId, startsAt: featuredPlacements.startsAt, endsAt: featuredPlacements.endsAt })
    .from(featuredPlacements)
    .where(
      and(
        eq(featuredPlacements.cityId, cityId),
        eq(featuredPlacements.status, "ACTIVE"),
        isNull(featuredPlacements.cancelledAt),
        gt(featuredPlacements.endsAt, from),
      ),
    );

const sameMerchant = <T extends Dates & { merchantId: string }>(taken: T[], merchantId: string, dates: Dates) =>
  taken.filter((t) => t.merchantId === merchantId && t.startsAt < dates.endsAt && t.endsAt > dates.startsAt);

/** Cupo por ciudad, y uno por comercio a la vez. Lo serializa el bloqueo de la ciudad. */
export async function assertFeaturedSlot(tx: DbOrTx, f: Dates & { merchantId: string; cityId: string }, now = new Date()): Promise<void> {
  await tx.execute(sql`SELECT id FROM cities WHERE id = ${f.cityId} FOR UPDATE`);
  const { maxFeaturedPerCity } = await getAdSettings(tx);
  const wanted = datesFrom(f, now);
  const taken = await takenFeatured(tx, f.cityId, wanted.startsAt);
  const mine = sameMerchant(taken, f.merchantId, wanted)[0];
  if (mine) throw conflict(`El comercio ya está destacado en esas fechas, hasta el ${shortWhen(mine.endsAt)}`, { reason: "ALREADY_FEATURED" });
  if (peakOverlap(taken, wanted) >= maxFeaturedPerCity) {
    throw conflict(`No queda lugar para otro destacado en esas fechas. Se libera uno el ${shortWhen(nextFreeStart(taken, wanted, maxFeaturedPerCity))}.`, { reason: "NO_SLOTS" });
  }
}

/** Se acreditó el pago. Si mientras tanto quedó destacado por otro pago, este sigue a continuación. */
export async function activateFeatured(tx: DbOrTx, f: FeaturedPlacementRow, now: Date): Promise<void> {
  await tx.execute(sql`SELECT id FROM cities WHERE id = ${f.cityId} FOR UPDATE`);
  const dates = datesFrom(f, now);
  const mine = sameMerchant(await takenFeatured(tx, f.cityId, dates.startsAt), f.merchantId, dates);
  const from = new Date(Math.max(now.getTime(), ...mine.map((o) => o.endsAt.getTime())));
  const [row] = await tx
    .update(featuredPlacements)
    .set({ status: "ACTIVE", ...datesFrom(f, from) })
    .where(eq(featuredPlacements.id, f.id))
    .returning();
  const name = (await getMerchantNames(tx, [f.merchantId])).get(f.merchantId) ?? "Un comercio";
  const tag = `featured-${f.id}`;
  await enqueueAdNotification(tx, {
    kind: "AD_UPDATE",
    merchantId: f.merchantId,
    payload: {
      title: row!.startsAt > now ? "Tu destacado está programado" : "Tu comercio está destacado",
      body: `Hasta el ${shortWhen(row!.endsAt)}.`,
      url: featuredPath(f),
      tag,
    },
  });
  await enqueueAdNotification(tx, {
    kind: "AD_PUBLISHED",
    merchantId: f.merchantId,
    payload: { title: `${name} se destacó en la lista`, body: `${adDurationLabel(hoursOf(f.startsAt, f.endsAt))} · ${formatARSWhole(f.priceMinor)}.`, url: "/ads", tag },
  });
}

/** Los del comercio: los que salieron y los que todavía puede pagar. */
export async function listMerchantFeatured(db: Db, merchantId: string, userId: string, now = new Date()): Promise<FeaturedDto[]> {
  await getMerchantAccess(db, merchantId, userId);
  const rows = await db
    .select()
    .from(featuredPlacements)
    .where(and(eq(featuredPlacements.merchantId, merchantId), notAbandoned(now)))
    .orderBy(desc(featuredPlacements.createdAt))
    .limit(50);
  return toDtos(db, rows, now);
}

export async function getMerchantFeatured(db: Db, merchantId: string, id: string, userId: string): Promise<FeaturedDto> {
  await getMerchantAccess(db, merchantId, userId);
  return (await toDtos(db, [await loadFeatured(db, merchantId, id)]))[0]!;
}

/** El comercio se destaca (ADR 0106). Si ya había elegido lo mismo y no lo pagó, sigue con ese. */
export async function buyFeatured(db: Db, merchantId: string, input: FeaturedInput, actor: Actor, opts: { payOnline: boolean }): Promise<FeaturedDto> {
  await getMerchantAccess(db, merchantId, actor.userId, { owner: true });
  await assertMerchantVisible(db, merchantId, input.cityId);
  if (!input.startsAt) {
    const priceMinor = await priceOf(db, AdPlacement.FEATURED, input.hours);
    const now = new Date();
    const unpaid = (await listMerchantFeatured(db, merchantId, actor.userId, now)).find(
      (f) => f.phase === "AWAITING_PAYMENT" && f.cityId === input.cityId && f.hours === input.hours && f.priceMinor === priceMinor && new Date(f.startsAt) <= now,
    );
    if (unpaid) return unpaid;
  }
  return createFeatured(db, { ...input, merchantId }, actor, { awaitPayment: opts.payOnline });
}

export async function createFeatured(
  db: Db,
  input: FeaturedInput & { merchantId: string },
  actor: Actor,
  /** El que compra el comercio espera el pago; el que carga el admin sale ya y va a la liquidación. */
  opts: { awaitPayment: boolean } = { awaitPayment: false },
): Promise<FeaturedDto> {
  const now = new Date();
  const { startsAt, endsAt } = adDates(input, now);

  return db.transaction(async (tx) => {
    const city = await getCity(tx, input.cityId);
    if (!city) throw notFound("Ciudad");
    const names = await getMerchantNames(tx, [input.merchantId]);
    if (!names.has(input.merchantId)) throw notFound("Comercio");
    if (!(await merchantCityIds(tx, input.merchantId)).includes(input.cityId)) {
      throw badRequest("El comercio no tiene sucursal en esa ciudad", { field: "cityId" });
    }

    if (await merchantHiddenReason(tx, input.merchantId, input.cityId)) {
      throw conflict("Ese comercio hoy no aparece en la app: no se puede destacar", { reason: "MERCHANT_HIDDEN" });
    }
    await assertFeaturedSlot(tx, { merchantId: input.merchantId, cityId: input.cityId, startsAt, endsAt }, now);
    const priceMinor = await priceOf(tx, AdPlacement.FEATURED, input.hours);
    const status = opts.awaitPayment && priceMinor > 0 ? "AWAITING_PAYMENT" : "ACTIVE";
    const [row] = await tx
      .insert(featuredPlacements)
      .values({ merchantId: input.merchantId, cityId: input.cityId, startsAt, endsAt, priceMinor, status, createdBy: actor.userId })
      .returning();
    if (status === "ACTIVE") {
      await chargeAdFee(tx, input.merchantId, priceMinor, `Destacado en ${city.name} (${adDurationLabel(input.hours)}, ${formatARSWhole(priceMinor)})`, actor.userId);
    }
    await recordAudit(tx, actor, { action: "featured.create", entityType: "featured_placement", entityId: row!.id, after: { ...input, priceMinor } });
    return (await toDtos(tx, [row!]))[0]!;
  });
}

/** Lo saca de la lista. No devuelve el cobro (como pausar un banner). */
export async function cancelFeatured(db: Db, id: string, actor: Actor): Promise<FeaturedDto> {
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(featuredPlacements).where(eq(featuredPlacements.id, id)).for("update");
    if (!row) throw notFound("Destacado");
    if (row.cancelledAt) return (await toDtos(tx, [row]))[0]!;
    const [updated] = await tx.update(featuredPlacements).set({ cancelledAt: new Date() }).where(eq(featuredPlacements.id, id)).returning();
    await recordAudit(tx, actor, { action: "featured.cancel", entityType: "featured_placement", entityId: id });
    return (await toDtos(tx, [updated!]))[0]!;
  });
}

/** Comercios destacados ahora en la ciudad, en el orden en que se cargaron. */
export async function featuredMerchantIdsInCity(db: DbOrTx, citySlug: string, merchantIds: string[], now = new Date()): Promise<string[]> {
  if (merchantIds.length === 0) return [];
  const city = await findActiveCityBySlug(db, citySlug);
  if (!city) return [];
  const rows = await db
    .select({ merchantId: featuredPlacements.merchantId })
    .from(featuredPlacements)
    .where(
      and(
        eq(featuredPlacements.cityId, city.id),
        inArray(featuredPlacements.merchantId, merchantIds),
        eq(featuredPlacements.status, "ACTIVE"),
        isNull(featuredPlacements.cancelledAt),
        lte(featuredPlacements.startsAt, now),
        gt(featuredPlacements.endsAt, now),
      ),
    )
    .orderBy(featuredPlacements.createdAt);
  return [...new Set(rows.map((r) => r.merchantId))];
}
