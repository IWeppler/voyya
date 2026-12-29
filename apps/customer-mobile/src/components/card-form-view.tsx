import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { WebView } from "react-native-webview";

import { WebViewError, isServerDown } from "@/components/web-view-error";
import { useTheme } from "@/lib/theme";

/** El formulario de tarjeta de Mercado Pago dentro de la app; la página avisa por `postMessage`. */
export function CardFormView({ url, onMessage }: { url: string; onMessage: (data: string) => void }) {
  const t = useTheme();
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  // Cada reintento monta un WebView nuevo, que arranca de la página de la API.
  const [attempt, setAttempt] = useState(0);
  const retry = () => {
    setFailed(false);
    setLoading(true);
    setAttempt((n) => n + 1);
  };
  return (
    <View style={styles.fill}>
      <WebView
        key={attempt}
        source={{ uri: url }}
        style={[styles.fill, { backgroundColor: t.background }]}
        originWhitelist={["https://*", "http://*"]}
        onLoadEnd={() => setLoading(false)}
        onError={() => setFailed(true)}
        onHttpError={(e) => isServerDown(e.nativeEvent.statusCode) && setFailed(true)}
        renderError={() => <View />}
        onMessage={(e) => onMessage(e.nativeEvent.data)}
        setSupportMultipleWindows={false}
        javaScriptEnabled
        domStorageEnabled
      />
      {failed && <WebViewError message="No pudimos abrir el formulario de la tarjeta. Revisá tu conexión y probá de nuevo." onRetry={retry} />}
      {loading && !failed && (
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
