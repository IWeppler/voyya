import { useSyncExternalStore } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon } from "@/components/icon";
import { Text } from "@/components/text";
import { getOfflineStatus, subscribeNetworkStatus } from "@/lib/network-status";
import { space, useTheme } from "@/lib/theme";

/** Falló la última llamada a la API por conectividad. */
export const useOffline = () => useSyncExternalStore(subscribeNetworkStatus, getOfflineStatus, () => false);

/**
 * Se muestra cuando una llamada a la API falla por conectividad; se oculta al recuperar respuesta.
 * Corto a propósito: un renglón, para no tapar la pantalla. Deja libre la barra de estado.
 */
export function ConnectionBanner() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const offline = useOffline();
  if (!offline) return null;

  return (
    <View accessibilityRole="alert" accessibilityLabel="Sin conexión" style={[styles.banner, { backgroundColor: t.dangerBg, paddingTop: insets.top + 6 }]}>
      <Icon name="offline" size={15} color={t.danger} />
      <Text style={[styles.text, { color: t.danger }]}>Sin conexión</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: space.md, paddingBottom: 6 },
  text: { fontSize: 13, fontWeight: "600" },
});
