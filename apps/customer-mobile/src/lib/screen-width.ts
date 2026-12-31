import { createContext, use } from "react";
import { Platform, useWindowDimensions, type ViewStyle } from "react-native";

/** Ancho máximo del contenido en una computadora (ADR 0137). */
export const PAGE_WIDTH = 1400;
/** La columna de categorías del inicio, en una computadora. */
export const HOME_ASIDE_WIDTH = 216;
/** Lo que ocupa la columna fija de una pantalla: se descuenta del ancho del contenido. */
export const AsideWidth = createContext(0);
/** Desde acá entran tres tarjetas por renglón; en una computadora más angosta, dos. */
const WIDE_FROM = 1240;
/** Desde acá la web usa la versión de escritorio: menú arriba, grillas y dos columnas. */
const DESKTOP_FROM = 1000;
/** Desde acá entran dos comercios por renglón, aunque la barra siga abajo (tablet). */
const TABLET_FROM = 720;

/** Lo que ocupa cada pantalla en una computadora. Lo que se lee o se completa va angosto. */
const ROUTE_WIDTH: Record<string, number> = {
  "(tabs)": Infinity,
  index: PAGE_WIDTH,
  "merchant/[slug]": PAGE_WIDTH,
  "product/[slug]/[productId]": 1040,
  cart: 1040,
};
export const routeWidth = (name: string): number => ROUTE_WIDTH[name] ?? 680;

/** Navegador en una ventana ancha. En la app del celular, siempre `false`. */
export function useDesktop(): boolean {
  const { width } = useWindowDimensions();
  return Platform.OS === "web" && width >= DESKTOP_FROM;
}

/** Comercios o productos por renglón en las listas del navegador; en la app, siempre uno. */
export function useListColumns(desktop: number): number {
  const { width } = useWindowDimensions();
  if (Platform.OS !== "web" || width < TABLET_FROM) return 1;
  return width >= WIDE_FROM ? desktop : 2;
}

/**
 * Filas de tarjetas en una computadora: entran justas y se cortan en el borde del contenido, sin que
 * asome una tirita de la siguiente. Que hay más lo dicen las flechas. Va en `style` y `contentContainerStyle`.
 */
export const fittedRow = { frame: { marginHorizontal: 16 }, content: { paddingHorizontal: 0 } } as const;

/** Ventanas (opciones, avisos): en la web no ocupan todo el ancho. */
export const webDialog: ViewStyle = Platform.OS === "web" ? { width: "100%", maxWidth: 520, alignSelf: "center" } : {};

/** Ancho disponible para el contenido: el de la pantalla o, en la web, hasta el de la página. */
export function useScreenWidth(): number {
  const { width } = useWindowDimensions();
  const aside = use(AsideWidth);
  return Platform.OS === "web" ? Math.min(width, PAGE_WIDTH) - aside : width;
}
