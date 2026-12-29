import type { ReactNode } from "react";
import { initialWindowMetrics, SafeAreaProvider } from "react-native-safe-area-context";

/**
 * Márgenes propios para lo que va dentro de un `Modal`. En Android el Modal es otra ventana: ocupa
 * toda la pantalla, también detrás de la barra de atrás, inicio y recientes. Los márgenes de la
 * pantalla de abajo pueden dar 0 (cuando ella termina antes de esa barra) y entonces la última
 * opción de la hoja quedaba tapada. Acá se miden contra la ventana del Modal.
 */
export function SheetInsets({ children }: { children: ReactNode }) {
  return <SafeAreaProvider initialMetrics={initialWindowMetrics}>{children}</SafeAreaProvider>;
}
