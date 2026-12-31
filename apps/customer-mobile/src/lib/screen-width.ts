import { Platform, useWindowDimensions, type ViewStyle } from "react-native";

/** En la web, la app va en una columna centrada: en una computadora no se estira (ADR 0137). */
export const WEB_MAX_WIDTH = 720;

/** Para las hojas que suben desde abajo: en la web, del ancho de la columna y no de toda la ventana. */
export const webColumn: ViewStyle = Platform.OS === "web" ? { width: "100%", maxWidth: WEB_MAX_WIDTH, alignSelf: "center" } : {};

/** Ancho disponible para el contenido: el de la pantalla o, en la web, hasta el de la columna. */
export function useScreenWidth(): number {
  const { width } = useWindowDimensions();
  return Platform.OS === "web" ? Math.min(width, WEB_MAX_WIDTH) : width;
}
