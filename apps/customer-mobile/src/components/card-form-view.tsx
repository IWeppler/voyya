import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { WebView } from "react-native-webview";

import { useTheme } from "@/lib/theme";

/** El formulario de tarjeta de Mercado Pago dentro de la app; la página avisa por `postMessage`. */
export function CardFormView({ url, onMessage }: { url: string; onMessage: (data: string) => void }) {
  const t = useTheme();
  const [loading, setLoading] = useState(true);
  return (
    <View style={styles.fill}>
      <WebView
        source={{ uri: url }}
        style={[styles.fill, { backgroundColor: t.background }]}
        originWhitelist={["https://*", "http://*"]}
        onLoadEnd={() => setLoading(false)}
        onMessage={(e) => onMessage(e.nativeEvent.data)}
        setSupportMultipleWindows={false}
        javaScriptEnabled
        domStorageEnabled
      />
      {loading && (
        <View style={[StyleSheet.absoluteFill, styles.loading, { backgroundColor: t.background }]} pointerEvents="none">
          <ActivityIndicator color={t.accent} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  loading: { alignItems: "center", justifyContent: "center" },
});
