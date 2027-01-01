import { useState } from "react";
import { ActivityIndicator, Linking, StyleSheet, View } from "react-native";
import { WebView } from "react-native-webview";

import { WebViewError, isServerDown } from "@/components/web-view-error";
import { useTheme } from "@/lib/theme";

/**
 * El formulario de pago de Mercado Pago dentro de la app. La página vuelve a `pedilo://…` (o `voyya://…`) al
 * terminar: eso cierra la pantalla. Otros esquemas (la app de Mercado Pago, `intent://`) se abren
 * afuera, porque el WebView no puede.
 */
export function PayWebView({ url, onDone }: { url: string; onDone: () => void }) {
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
        originWhitelist={["https://*", "http://*", "voyya://*", "pedilo://*", "intent://*", "mercadopago://*"]}
        onLoadEnd={() => setLoading(false)}
        onError={() => setFailed(true)}
        onHttpError={(e) => isServerDown(e.nativeEvent.statusCode) && setFailed(true)}
        renderError={() => <View />}
        onShouldStartLoadWithRequest={(req) => {
          if (/^(voyya|pedilo):\/\//.test(req.url)) {
            onDone();
            return false;
          }
          if (/^https?:\/\//.test(req.url)) return true;
          void Linking.openURL(req.url).catch(() => {});
          return false;
        }}
        setSupportMultipleWindows={false}
        javaScriptEnabled
        domStorageEnabled
      />
      {failed && <WebViewError message="No pudimos abrir el pago. Revisá tu conexión y probá de nuevo." onRetry={retry} />}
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
