import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { CardFormView } from "@/components/card-form-view";
import { Icon } from "@/components/icon";
import { Text } from "@/components/text";
import { useAuth } from "@/lib/auth";
import { cardFormUrl, parseCardMessage, setEnteredCard } from "@/lib/card-form";
import { font, space, useColorSchemeName, useTheme } from "@/lib/theme";

/** Carga de la tarjeta (ADR 0071): se vuelve al checkout, donde «Pagar» es el último paso. */
export default function CardScreen() {
  const t = useTheme();
  const router = useRouter();
  const scheme = useColorSchemeName();
  const { user } = useAuth();
  const { total } = useLocalSearchParams<{ total: string }>();
  const url = useMemo(() => cardFormUrl(Number(total), scheme, user?.email), [total, scheme, user?.email]);

  const close = useCallback(() => (router.canGoBack() ? router.back() : router.replace("/cart")), [router]);
  const receive = useCallback(
    (data: string) => {
      const card = parseCardMessage(data);
      if (!card) return;
      setEnteredCard(card);
      close();
    },
    [close],
  );

  return (
    <SafeAreaView edges={["top", "bottom"]} style={[styles.screen, { backgroundColor: t.background }]}>
      <View style={[styles.header, { borderBottomColor: t.border }]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: t.text }]} accessibilityRole="header">
            Tu tarjeta
          </Text>
          <View style={styles.secure}>
            <Icon name="lock" size={13} color={t.muted} />
            <Text style={{ color: t.muted, fontSize: 13 }}>Todavía no se cobra nada</Text>
          </View>
        </View>
        <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Cerrar" hitSlop={10} style={styles.close}>
          <Icon name="close" color={t.text} />
        </Pressable>
      </View>
      <CardFormView url={url} onMessage={receive} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: { fontFamily: font.display, fontSize: 18, fontWeight: "700" },
  secure: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 },
  close: { padding: 4 },
});
