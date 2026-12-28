import type { TypeOption } from "@/components/product-type-combobox";

/** Categoría global de producto, como la devuelve `GET /v1/categories?kind=PRODUCT`. */
export interface ProductType {
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
}

/** Cómo le dicen a cada tipo, por slug: solo para encontrarlo al escribir. */
const KEYWORDS: Record<string, string> = {
  parrilla: "asado asados costilla vacío choripán chorizo matambre",
  "lomitos-y-sandwiches": "sanguche barroluco pancho tostado wrap",
  minutas: "bife revuelto omelette",
  pastas: "fideos ñoquis ravioles sorrentinos tallarines lasaña canelones",
  guarniciones: "papas fritas puré",
  saludable: "light fit",
  "vegetariano-y-vegano": "veggie veggies vegetal plant based",
  "sin-tacc": "celíaco celíaca gluten",
  "tartas-y-tortillas": "tarta tortilla",
  "guisos-y-locro": "guiso lentejas mondongo carbonada",
  "comida-mexicana": "tacos burritos nachos",
  "comida-arabe": "shawarma kebab lahmacun",
  picadas: "tabla fiambres quesos",
  panaderia: "bizcochos criollos",
  "gaseosas-y-aguas": "coca soda",
  espirituosas: "fernet whisky gin vodka aperitivos",
  carnes: "carne vaca cerdo",
  "frutas-y-verduras": "fruta verdura",
};

/** Los tipos para el buscador: cada grupo primero «en general» y después lo de adentro. */
export function typeOptions(types: ProductType[]): TypeOption[] {
  return groupTypes(types).flatMap((g): TypeOption[] =>
    g.children.length === 0
      ? [{ id: g.id, name: g.name, group: null }]
      : [{ id: g.id, name: `${g.name} (en general)`, group: g.name }, ...g.children.map((c) => ({ id: c.id, name: c.name, group: g.name, ...(KEYWORDS[c.slug] && { keywords: KEYWORDS[c.slug] }) }))],
  );
}

/** Grupos de primer nivel con sus categorías (dos niveles alcanzan para elegir). */
function groupTypes(types: ProductType[]): Array<ProductType & { children: ProductType[] }> {
  const roots = types.filter((t) => !t.parentId || !types.some((p) => p.id === t.parentId));
  const rootIds = new Set(roots.map((r) => r.id));
  const rootOf = (t: ProductType): string | null => {
    let current: ProductType | undefined = t;
    for (let depth = 0; current && depth < 20; depth++) {
      if (rootIds.has(current.id)) return current.id;
      current = types.find((p) => p.id === current!.parentId);
    }
    return null;
  };
  return roots.map((r) => ({ ...r, children: types.filter((t) => t.id !== r.id && rootOf(t) === r.id) }));
}
