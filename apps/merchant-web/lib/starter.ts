import { isAlcoholicProduct, normalizeSearch } from "@pedilo/domain";
import { minorToPesosInput, parsePesosToMinor } from "@pedilo/web-utils";

import type { StarterRow } from "@pedilo/api-client";

/** Revisión del catálogo inicial (ADR 0133): las filas propuestas, editables, hasta importarlas. */
export interface DraftRow extends StarterRow {
  key: string;
  include: boolean;
  /** Como se escribe («9500»). Arranca con el de referencia, si hay. Vacío = se carga pausado. */
  price: string;
}

export const toDraftRows = (rows: StarterRow[], prefix: string, include: (row: StarterRow) => boolean): DraftRow[] =>
  rows.map((r, i) => ({ ...r, key: `${prefix}-${i}`, include: include(r), price: r.referencePriceMinor ? minorToPesosInput(r.referencePriceMinor) : "" }));

/** Centavos; null = sin precio; NaN = no se entiende. $0 cuenta como sin precio: nadie quiere regalarlo sin querer. */
export function draftPrice(row: DraftRow): number | null {
  const minor = parsePesosToMinor(row.price);
  return minor === undefined || minor === 0 ? null : minor;
}

export function draftSummary(rows: DraftRow[]) {
  const chosen = rows.filter((r) => r.include);
  const prices = chosen.map(draftPrice);
  return {
    total: chosen.length,
    priced: prices.filter((p) => p !== null && !Number.isNaN(p)).length,
    invalid: prices.filter((p) => p !== null && Number.isNaN(p)).length,
  };
}

/** Miniatura de la foto de la cadena: las de VTEX se piden chicas en la misma dirección; las otras quedan como están. */
export const catalogThumb = (url: string): string => url.replace(/(\/arquivos\/ids\/\d+)(?=\/)/, "$1-240-240");

/** «MENTHO PLUS» y «Menthoplus» son la misma: cada cadena la escribe a su manera. */
export const brandKey = (brand: string | null | undefined): string => normalizeSearch(brand ?? "").replaceAll(" ", "");

/** «BON O BON» → «Bon O Bon». Las siglas cortas quedan como están. */
const brandName = (brand: string) => (brand.length > 3 && brand === brand.toUpperCase() ? brand.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase()) : brand);

/** Marcas con varios productos, de la que más tiene a la que menos: sirven para sacar una entera de un toque. */
export function brandsOf(rows: DraftRow[]): Array<{ key: string; name: string; count: number }> {
  const brands = new Map<string, { key: string; name: string; count: number }>();
  for (const { catalog } of rows) {
    const key = brandKey(catalog?.brand);
    if (!key || !catalog?.brand) continue;
    const brand = brands.get(key) ?? { key, name: brandName(catalog.brand.trim()), count: 0 };
    brand.count++;
    brands.set(key, brand);
  }
  return [...brands.values()].filter((b) => b.count > 1).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, 20);
}

/** Secciones en el orden en que llegaron. */
export function bySection(rows: DraftRow[]): Array<{ name: string; rows: DraftRow[] }> {
  const sections = new Map<string, DraftRow[]>();
  for (const row of rows) sections.set(row.section, [...(sections.get(row.section) ?? []), row]);
  return [...sections].map(([name, list]) => ({ name, rows: list }));
}

export const toImportRow = (row: DraftRow) => ({
  name: row.name.trim(),
  priceMinor: draftPrice(row),
  barcode: row.catalog?.barcode ?? null,
  section: row.section,
  description: row.description?.trim() || null,
  categoryId: row.categoryId,
});

export const isAdultOnly = (row: DraftRow) => row.ageRestricted || isAlcoholicProduct(row.name);
