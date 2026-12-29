/**
 * Subcategorías del inicio (ADR 0130). La categoría elegida es un tipo de local; sus subcategorías
 * son los tipos de producto que el admin carga en el grupo que le corresponde (Comida → Pizzas,
 * Empanadas…). Solo se ofrecen las que hoy vende alguien de la lista.
 */

/** Tipo de local → grupo del catálogo de productos (por `slug`). */
const GROUP_OF: Record<string, string> = {
  gastronomia: "comidas",
  panaderias: "dulces-y-cafeteria",
  kioscos: "kiosco",
  bebidas: "bebidas",
  supermercados: "almacen-y-supermercado",
};
/** «Postres» junta heladerías y quienes venden algo dulce: toma parte de un grupo, igual que la API. */
const DESSERTS = new Set(["helados", "pasteleria", "postres", "alfajores-y-budines", "box-dulces"]);

/** Con una sola, elegirla no cambia nada: la fila no se muestra. */
const MIN = 2;

interface ProductCategory {
  id: string;
  parentId: string | null;
  slug: string;
  name: string;
}

/** `productCategoryIds` puede faltar: la API publicada antes que esta app todavía no lo manda. */
export interface SellsCategories {
  productCategoryIds?: string[];
}

export const sells = (merchant: SellsCategories, categoryId: string) => merchant.productCategoryIds?.includes(categoryId) ?? false;

export function subcategoriesOf<C extends ProductCategory>(rubroSlug: string | undefined, productCategories: C[], merchants: SellsCategories[]): C[] {
  if (!rubroSlug) return [];
  const group = productCategories.find((c) => c.parentId === null && c.slug === GROUP_OF[rubroSlug]);
  const belongs = rubroSlug === "heladerias" ? (c: C) => DESSERTS.has(c.slug) : (c: C) => group !== undefined && c.parentId === group.id;
  const list = productCategories.filter((c) => belongs(c) && merchants.some((m) => sells(m, c.id)));
  return list.length >= MIN ? list : [];
}
