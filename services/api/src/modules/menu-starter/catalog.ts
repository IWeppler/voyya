import { isAlcoholicProduct, isDrinkKind, normalizeSearch, packagedKind } from "@pedilo/domain";

import type { MasterCatalog, MasterItem } from "../master-catalog/client";
import { comparableWords } from "../menu-photo/catalog-match";
import type { StarterGroup } from "./groups";

/** Fichas del catálogo maestro para un grupo del catálogo inicial (ADR 0133). */
export interface StarterItem {
  barcode: string;
  name: string;
  brand: string | null;
  presentation: string | null;
  imageUrl: string | null;
  /** Slug de la categoría de producto. */
  kind: string;
  ageRestricted: boolean;
  /** Precio típico en supermercados (ADR 0134). */
  referencePriceMinor: number | null;
}

export interface PickOptions {
  /** Código → precio de referencia. */
  prices?: ReadonlyMap<string, number>;
  /** Códigos que el comercio ya tiene: dejan lugar a los que siguen. */
  loaded?: ReadonlySet<string>;
}

const PER_QUERY = 50;
const CONCURRENCY = 6;
/** Más que esto por grupo no se puede revisar, y lo que sigue son versiones raras de lo mismo. */
export const MAX_PER_GROUP = 150;
const MAX_NAME = 80;
const TTL_MS = 6 * 60 * 60 * 1000;

/** Promos de supermercado: «Combo…», «… + vaso», «pack 6». En un comercio se vende la unidad. */
const BUNDLE = /\b(combo|pack|packs|multipack|promo|oferta|surtido x|display|caja x|bulto|c u|vaso|vasos|copa|copas|lunchera|jarra|kit|estuche|regalo)\b/;
const MANY_UNITS = /\bx ?\d+ ?(un|u|uni|unid|unidades|latas|botellas)\b|\b(paq|x) ?x? ?[2-9]\b(?! ?(l|lt|lts|litros?|kg|g|gr|grs|ml|cc|\d))/;
/** No cambian qué producto es: «Gaseosa Coca Cola en botella 1,5 L» = «Coca-Cola 1,5 Lt». */
const FILLER = new Set(["gaseosa", "bebida", "botella", "bot", "pet", "lata", "paq", "paquete", "bolsa", "sabor", "original", "regular", "un", "u", "unidad", "sin", "alcoholica"]);

const isBundle = (item: MasterItem, kind: string) => {
  const text = normalizeSearch(item.name);
  if (BUNDLE.test(text) || item.name.includes("+")) return true;
  return isDrinkKind(kind) && (MANY_UNITS.test(text) || (item.presentation ?? "").includes("×"));
};

const sameProductKey = (item: MasterItem) =>
  [...comparableWords(`${item.name} ${item.presentation ?? ""}`)]
    .filter((w) => !FILLER.has(w))
    .sort()
    .join(" ");

/** De a una por búsqueda, para que entren todas las marcas y no 50 veces la primera. */
export function pickStarterItems(results: MasterItem[][], group: StarterGroup, { prices = new Map(), loaded = new Set() }: PickOptions = {}): StarterItem[] {
  // Primero los que tienen precio de referencia (se venden hoy) y después los que tienen foto.
  const rank = (i: MasterItem) => Number(prices.has(i.barcode)) * 2 + Number(i.imageUrl !== null);
  const lists = results.map((items) => [...items].sort((a, b) => rank(b) - rank(a)));
  const seen = new Set<string>();
  const picked: StarterItem[] = [];
  for (let i = 0; i < PER_QUERY; i++) {
    for (const list of lists) {
      const item = list[i];
      if (!item || picked.length >= MAX_PER_GROUP) continue;
      const kind = packagedKind(item.name);
      if (!kind || !(group.kinds as readonly string[]).includes(kind) || isBundle(item, kind)) continue;
      const key = sameProductKey(item);
      if (seen.has(item.barcode) || seen.has(key)) continue;
      seen.add(item.barcode).add(key);
      if (loaded.has(item.barcode)) continue;
      picked.push({
        barcode: item.barcode,
        name: item.name.slice(0, MAX_NAME).trim(),
        brand: item.brand,
        presentation: item.presentation,
        imageUrl: item.imageUrl,
        kind,
        ageRestricted: isAlcoholicProduct(item.name),
        referencePriceMinor: prices.get(item.barcode) ?? null,
      });
    }
  }
  return picked;
}

const cache = new WeakMap<MasterCatalog, Map<string, { at: number; results: Promise<MasterItem[][]> }>>();

/** Son unas 20 búsquedas por grupo y el catálogo cambia cada tanto: el resultado se guarda unas horas. */
export function starterResults(catalog: MasterCatalog, group: StarterGroup, now = Date.now()): Promise<MasterItem[][]> {
  let groups = cache.get(catalog);
  if (!groups) cache.set(catalog, (groups = new Map()));
  const saved = groups.get(group.key);
  if (saved && now - saved.at < TTL_MS) return saved.results;
  const entry = { at: now, results: load(catalog, group) };
  groups.set(group.key, entry);
  const forget = () => {
    if (groups.get(group.key) === entry) groups.delete(group.key);
  };
  entry.results.then((results) => results.every((r) => r.length === 0) && forget(), forget);
  return entry.results;
}

async function load(catalog: MasterCatalog, group: StarterGroup): Promise<MasterItem[][]> {
  const results: MasterItem[][] = group.queries.map(() => []);
  let next = 0;
  let failed = 0;
  let lastError: unknown;
  const work = async () => {
    while (next < group.queries.length) {
      const i = next++;
      try {
        results[i] = await catalog.search(group.queries[i]!, PER_QUERY);
      } catch (err) {
        failed++;
        lastError = err;
      }
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, work));
  // Si fallan muchas, el grupo saldría recortado y quedaría guardado así.
  if (failed * 4 > group.queries.length) throw lastError;
  return results;
}
