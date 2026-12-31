import { MerchantCategory } from "@pedilo/domain";

import type { Db } from "../../db/client";
import { badRequest, notFound, serviceUnavailable } from "../../lib/errors";
import { aiUnitsLeft, finishAiUsage, getAiSettings, reserveAiUsage } from "../ai/service";
import { type Actor, recordAudit } from "../audit/service";
import { CategoryKind } from "../catalog/schema";
import { listPublicCategories } from "../catalog/service";
import { type MasterCatalog, MasterCatalogError, type MasterItem } from "../master-catalog/client";
import { MenuReaderError } from "../menu-photo/reader";
import { countPriceable, loadedProductKeys, lockMenuForEdit } from "../menu/service";
import { getMerchantAccess, getMerchantCommissionCategory, getMerchantRubro } from "../merchants/service";
import { referencePricesFor, referencePricesUpdatedAt } from "../reference-prices/service";
import { pickStarterItems, starterResults } from "./catalog";
import { DRINK_GROUPS, KIOSK_DEFAULTS, KIOSK_GROUPS, MARKET_GROUPS, type StarterGroup } from "./groups";
import { type MenuWriter, toStarterDishes } from "./writer";

/**
 * Armar el catálogo inicial (ADR 0133). Kioscos y súper: productos envasados del catálogo maestro.
 * Comida y emprendimientos: platos propuestos con IA, y del catálogo solo las bebidas. Nada de esto
 * toca el menú: devuelve filas para revisar, y publicar pasa por la importación (ADR 0041).
 */
const FEATURE = "menu.starter";
export const MAX_DISH_TYPES = 8;
export const PER_TYPE = { min: 3, max: 12 } as const;
/** Grupos de categorías de producto que se cocinan o se arman en el local. */
const DISH_PARENTS = ["comidas", "dulces-y-cafeteria"];
const IDEA_NOUNS = ["propuesta", "propuestas"] as const;

export interface StarterContext {
  catalog: MasterCatalog | null;
  writer: MenuWriter | null;
  timeZone: string;
}

/** El catálogo maestro son productos de supermercado: a quien cocina o fabrica lo suyo solo le sirven las bebidas. */
export const drinksOnly = (category: MerchantCategory | null) => category === MerchantCategory.GASTRONOMY || category === MerchantCategory.ENTREPRENEUR;
const sellsPackaged = (category: MerchantCategory | null) => category === MerchantCategory.KIOSK || category === MerchantCategory.SUPERMARKET;

function groupsFor(category: MerchantCategory | null): StarterGroup[] {
  if (category === MerchantCategory.KIOSK) return KIOSK_GROUPS;
  if (category === MerchantCategory.SUPERMARKET) return MARKET_GROUPS;
  return category === MerchantCategory.ELECTRONICS ? [] : DRINK_GROUPS;
}

async function productTypes(db: Db) {
  const all = await listPublicCategories(db, CategoryKind.PRODUCT);
  const parents = new Set(all.filter((c) => DISH_PARENTS.includes(c.slug)).map((c) => c.id));
  return { all, dishes: all.filter((c) => c.parentId && parents.has(c.parentId)) };
}

export async function starterStatus(db: Db, ctx: StarterContext, merchantId: string, userId: string) {
  await getMerchantAccess(db, merchantId, userId);
  const [category, { menuReadsPerDay }, types, pricesAt, priceable] = await Promise.all([getMerchantCommissionCategory(db, merchantId), getAiSettings(db), productTypes(db), referencePricesUpdatedAt(db), countPriceable(db, merchantId)]);
  const packaged = sellsPackaged(category);
  const ideas = !packaged && category !== MerchantCategory.ELECTRONICS && ctx.writer !== null && menuReadsPerDay > 0 && types.dishes.length > 0;
  return {
    groups: ctx.catalog
      ? groupsFor(category).map((g) => ({
          key: g.key,
          name: g.name,
          suggested: category === MerchantCategory.KIOSK ? KIOSK_DEFAULTS.has(g.key) : false,
        }))
      : [],
    packaged,
    drinksOnly: drinksOnly(category),
    referencePricesAt: pricesAt?.toISOString() ?? null,
    priceable,
    ideas: ideas
      ? {
          types: types.dishes.map((t) => ({ slug: t.slug, name: t.name })),
          maxTypes: MAX_DISH_TYPES,
          minPerType: PER_TYPE.min,
          maxPerType: PER_TYPE.max,
          left: await aiUnitsLeft(db, merchantId, FEATURE, menuReadsPerDay, ctx.timeZone),
        }
      : null,
  };
}

export interface StarterRow {
  name: string;
  description: string | null;
  section: string;
  categoryId: string | null;
  ageRestricted: boolean;
  referencePriceMinor: number | null;
  catalog: { barcode: string; brand: string | null; presentation: string | null; imageUrl: string | null } | null;
}

/** Productos de un grupo del catálogo maestro que el comercio todavía no cargó. */
export async function starterCatalog(db: Db, ctx: StarterContext, merchantId: string, groupKey: string, userId: string): Promise<{ rows: StarterRow[] }> {
  await getMerchantAccess(db, merchantId, userId);
  if (!ctx.catalog) throw serviceUnavailable("El catálogo de productos no está disponible", { reason: "NOT_CONFIGURED" });
  const group = groupsFor(await getMerchantCommissionCategory(db, merchantId)).find((g) => g.key === groupKey);
  if (!group) throw notFound("Grupo de productos");
  let results: MasterItem[][];
  try {
    results = await starterResults(ctx.catalog, group);
  } catch (err) {
    if (err instanceof MasterCatalogError) throw serviceUnavailable("El catálogo de productos no respondió. Probá de nuevo en un rato.");
    throw err;
  }
  const [loaded, types, prices] = await Promise.all([
    loadedProductKeys(db, merchantId),
    productTypes(db),
    referencePricesFor(db, results.flat().map((i) => i.barcode)),
  ]);
  const typeId = new Map(types.all.map((t) => [t.slug, t.id]));
  return {
    rows: pickStarterItems(results, group, { prices, loaded: loaded.barcodes }).map((i) => ({
        name: i.name,
        description: null,
        section: group.name,
        categoryId: typeId.get(i.kind) ?? null,
        ageRestricted: i.ageRestricted,
        referencePriceMinor: i.referencePriceMinor,
        catalog: { barcode: i.barcode, brand: i.brand, presentation: i.presentation, imageUrl: i.imageUrl },
    })),
  };
}

const FAILURE: Record<MenuReaderError["reason"], string> = {
  UPSTREAM: "No pudimos armar la propuesta. Probá de nuevo en un rato, o cargá los productos a mano.",
  REFUSED: "No pudimos armar una propuesta con eso. Contanos de otra forma qué vendés.",
  INCOMPLETE: "Son muchos productos para una sola propuesta. Elegí menos tipos.",
  INVALID: "No pudimos armar la propuesta. Probá de nuevo.",
};

export async function starterIdeas(
  db: Db,
  ctx: StarterContext,
  merchantId: string,
  input: { types: string[]; notes: string | null; perType: number },
  actor: Actor,
): Promise<{ rows: StarterRow[]; left: number }> {
  await getMerchantAccess(db, merchantId, actor.userId, { owner: true });
  if (!ctx.writer) throw serviceUnavailable("Las propuestas no están disponibles", { reason: "NOT_CONFIGURED" });
  if (input.types.length === 0 && !input.notes) throw badRequest("Elegí al menos un tipo de comida o contanos qué vendés", { field: "types" });
  const [{ dishes }, business, loaded] = await Promise.all([productTypes(db), getMerchantRubro(db, merchantId), loadedProductKeys(db, merchantId)]);
  const types = dishes.map((t) => ({ slug: t.slug, name: t.name }));
  const wanted = input.types.map((slug) => {
    const type = types.find((t) => t.slug === slug);
    if (!type) throw badRequest("Ese tipo de producto no existe", { field: "types" });
    return type;
  });

  const reservation = await db.transaction(async (tx) => {
    await lockMenuForEdit(tx, merchantId, actor.userId);
    const { menuReadsPerDay } = await getAiSettings(tx);
    return reserveAiUsage(tx, { merchantId, feature: FEATURE, units: 1, perDay: menuReadsPerDay, timeZone: ctx.timeZone, actorUserId: actor.userId, nouns: IDEA_NOUNS });
  });

  const request = { business, wanted, notes: input.notes, perType: input.perType, types, existing: loaded.names.slice(0, 300) };
  let written: Awaited<ReturnType<MenuWriter["write"]>>;
  try {
    written = await ctx.writer.write(request);
  } catch (err) {
    await finishAiUsage(db, reservation.id, "FAILED", err instanceof MenuReaderError ? err.usage : null);
    if (err instanceof MenuReaderError) throw serviceUnavailable(FAILURE[err.reason], { reason: err.reason });
    throw err;
  }
  const rows = toStarterDishes(written.items, request);
  await db.transaction(async (tx) => {
    await finishAiUsage(tx, reservation.id, "OK", written.usage);
    await recordAudit(tx, actor, {
      action: FEATURE,
      entityType: "merchant",
      entityId: merchantId,
      after: { types: input.types, notes: input.notes !== null, rows: rows.length, model: written.usage.model },
    });
  });
  const typeId = new Map(dishes.map((t) => [t.slug, t.id]));
  return {
    rows: rows.map((r) => ({ name: r.name, description: r.description, section: r.section, categoryId: typeId.get(r.type) ?? null, ageRestricted: false, referencePriceMinor: null, catalog: null })),
    left: reservation.left,
  };
}
