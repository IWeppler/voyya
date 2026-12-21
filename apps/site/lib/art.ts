import type { StaticImageData } from "next/image";

import grocery from "@/images/almacen.webp";
import drinks from "@/images/bebidas-vaso.webp";
import drinksShelf from "@/images/bebidas.webp";
import coffee from "@/images/cafeteria.webp";
import burger from "@/images/comida-hamburguesa.webp";
import food from "@/images/comida.webp";
import makers from "@/images/emprendedores.webp";
import iceCream from "@/images/heladeria.webp";
import kiosk from "@/images/kiosco.webp";
import bakery from "@/images/panaderia.webp";
import cake from "@/images/pasteleria.webp";

/** La ilustración de cada rubro o tipo de comida; la misma que usa la app. */
const BY_SLUG: Record<string, StaticImageData> = {
  gastronomia: food,
  comidas: food,
  heladerias: iceCream,
  helados: iceCream,
  panaderias: bakery,
  panaderia: bakery,
  pasteleria: cake,
  postres: cake,
  "dulces-y-cafeteria": cake,
  cafeteria: coffee,
  kioscos: kiosk,
  kiosco: kiosk,
  bebidas: drinksShelf,
  supermercados: grocery,
  "almacen-y-supermercado": grocery,
  emprendedores: makers,
};

export const rubroArt = (slug: string | undefined): StaticImageData => (slug && BY_SLUG[slug]) || food;
export const HERO_ART = [burger, iceCream, coffee, grocery, cake, drinks];
