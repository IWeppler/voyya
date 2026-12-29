import { StyleSheet, View } from "react-native";

import { ErrorState } from "@/components/ui";
import { useTheme } from "@/lib/theme";

/** La página de pago no cargó: en castellano y con reintento, en vez del error técnico del WebView. */
export function WebViewError({ message, onRetry }: { message: string; onRetry: () => void }) {
  const t = useTheme();
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: t.background }]} accessibilityLiveRegion="polite">
      <ErrorState message={message} onRetry={onRetry} />
    </View>
  );
}

/** Solo la página principal: una imagen o un script que falla no tapa el formulario. */
export const isServerDown = (statusCode: number) => statusCode >= 500;
