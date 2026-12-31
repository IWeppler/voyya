import { useEffect } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { useTheme } from "@/lib/theme";

/**
 * En la web el pago ocupa la pestaña (ADR 0137): Mercado Pago no se deja mostrar adentro de otra página
 * y una ventana aparte la frena el navegador. Al terminar, la página vuelve al pedido. Reemplaza esta
 * pantalla en el historial: «atrás» lleva al pedido y no de nuevo al pago.
 */
export function PayWebView({ url }: { url: string; onDone: () => void }) {
  const t = useTheme();
  useEffect(() => {
    const next = new URL(url);
    next.searchParams.set("web", window.location.origin);
    window.location.replace(next.toString());
  }, [url]);
  return (
    <View style={styles.center}>
      <ActivityIndicator color={t.accent} />
    </View>
  );
}

const styles = StyleSheet.create({ center: { flex: 1, alignItems: "center", justifyContent: "center" } });
