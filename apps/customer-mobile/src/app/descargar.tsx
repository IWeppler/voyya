import { Image } from "expo-image";
import { Redirect, useRouter } from "expo-router";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Text } from "@/components/text";
import { Button } from "@/components/ui";
import { isAppleWeb, phoneStore } from "@/lib/phone-store";
import { font, space, useTheme } from "@/lib/theme";

/**
 * Destino del QR (ADR 0137): un solo código para cualquier celular. Lleva a la tienda de ese teléfono y,
 * si ahí todavía no hay app, invita a pedir desde la web.
 */
export default function DownloadScreen() {
  const t = useTheme();
  const router = useRouter();
  useEffect(() => {
    if (phoneStore) globalThis.location.replace(phoneStore);
  }, []);
  if (process.env.EXPO_OS !== "web") return <Redirect href="/" />;
  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: t.background }]}>
      <View style={styles.body}>
        <Image source={require("../../assets/images/icon-small.webp")} style={styles.logo} aria-hidden />
        <Text style={[styles.title, { color: t.text }]} accessibilityRole="header">
          {phoneStore ? "Abriendo la tienda" : isAppleWeb ? "Muy pronto en iPhone" : "La app se baja desde el celular"}
        </Text>
        <Text style={[styles.text, { color: t.muted }]}>
          {phoneStore ? "Si no se abre sola, tocá el botón." : "Mientras tanto podés pedir desde acá, sin instalar nada."}
        </Text>
        {phoneStore ? <Button label="Bajar la app" onPress={() => globalThis.location.assign(phoneStore!)} /> : <Button label="Pedir en la web" onPress={() => router.replace("/")} />}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: "center", justifyContent: "center", padding: space.xl },
  body: { alignItems: "center", gap: space.md, maxWidth: 360 },
  logo: { width: 72, height: 72, borderRadius: 18 },
  title: { fontFamily: font.display, fontSize: 26, fontWeight: "800", letterSpacing: -0.5, textAlign: "center" },
  text: { fontSize: 16, lineHeight: 22, textAlign: "center", marginBottom: space.md },
});
