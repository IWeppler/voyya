import { isProhibitedProduct } from "@pedilo/domain";
import { z } from "zod";

import type { AiConsumption } from "../ai/service";

/**
 * Proponer los platos de un comercio (ADR 0133). El proveedor queda detrás de `MenuWriter`, como el
 * lector de cartas (ADR 0075).
 */
export interface DishType {
  slug: string;
  name: string;
}

export interface MenuWriterInput {
  /** Rubro del comercio: «Comida», «Heladerías». */
  business: string | null;
  /** Lo que eligió de la lista. Puede venir vacío si lo contó con sus palabras. */
  wanted: DishType[];
  /** «Hamburguesería con opciones veggie», escrito por el comercio. */
  notes: string | null;
  perType: number;
  /** Entre cuáles puede clasificar cada producto. */
  types: DishType[];
  /** Lo que ya tiene cargado: no se repite. */
  existing: string[];
}

export const dishSchema = z.object({ type: z.string(), name: z.string(), description: z.string().nullable() });
export type Dish = z.infer<typeof dishSchema>;

export interface MenuWriter {
  write(input: MenuWriterInput): Promise<{ items: Dish[]; usage: AiConsumption }>;
}

export interface StarterDish {
  name: string;
  description: string | null;
  section: string;
  type: string;
}

const clean = (s: string | null, max: number) => s?.replace(/\s+/g, " ").trim().slice(0, max).trim() || null;
const key = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Lo que devolvió el modelo → filas para revisar: sin repetidos, sin lo que ya tiene y sin nada prohibido. */
export function toStarterDishes(items: Dish[], input: Pick<MenuWriterInput, "types" | "existing" | "perType" | "wanted">): StarterDish[] {
  const typeBySlug = new Map(input.types.map((t) => [t.slug, t]));
  const seen = new Set(input.existing.map(key));
  const perType = new Map<string, number>();
  const dishes: StarterDish[] = [];
  for (const item of items) {
    const name = clean(item.name, 80);
    const type = typeBySlug.get(item.type);
    if (!name || name.length < 2 || !type || seen.has(key(name)) || isProhibitedProduct(name, item.description)) continue;
    const count = perType.get(type.slug) ?? 0;
    if (count >= input.perType) continue;
    perType.set(type.slug, count + 1);
    seen.add(key(name));
    dishes.push({ name, description: clean(item.description, 200), section: type.name, type: type.slug });
  }
  // Agrupados, en el orden en que los eligió.
  const order = [...input.wanted, ...input.types].map((t) => t.slug);
  return dishes.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
}
