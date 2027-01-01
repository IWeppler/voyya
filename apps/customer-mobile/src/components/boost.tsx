import { Pressable, type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import Svg, { Polyline } from "react-native-svg";

import { BottomSheet } from "@/components/bottom-sheet";
import { Text } from "@/components/text";
import { Button } from "@/components/ui";
import { font, radius, space, useTheme } from "@/lib/theme";

/**
 * La marca de lo pago (ADR 0140): una flecha que sube, igual en los banners y en los comercios. No lleva
 * texto; al tocarla explica qué es, así queda dicho quién paga por aparecer.
 */
export function BoostMark({ onExplain, onPhoto = false, style }: { onExplain: () => void; /** En un círculo oscuro, para leerse sobre una foto. */ onPhoto?: boolean; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return (
    <Pressable onPress={onExplain} accessibilityRole="button" accessibilityLabel="Potenciado por Voyya. Qué significa" hitSlop={4} style={({ pressed }) => [styles.touch, style, { opacity: pressed ? 0.6 : 1 }]}>
      <View style={onPhoto && styles.disc}>
        <TrendArrow size={onPhoto ? 15 : 18} color={onPhoto ? "#ffffff" : t.text} />
      </View>
    </Pressable>
  );
}

/** La flecha sola: la de Reicon viene adentro de un cuadrado. */
function TrendArrow({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <Polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
      <Polyline points="16 7 22 7 22 13" />
    </Svg>
  );
}

export function BoostSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useTheme();
  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.sheet}>
        <Text style={[styles.title, { color: t.text }]} accessibilityRole="header">
          Potenciado por Voyya
        </Text>
        <Text style={[styles.body, { color: t.text }]}>Este comercio paga para tener más visibilidad.</Text>
        <Button label="Entendido" onPress={onClose} />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  touch: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  disc: { width: 26, height: 26, borderRadius: radius.pill, backgroundColor: "rgba(0,0,0,0.62)", alignItems: "center", justifyContent: "center" },
  sheet: { gap: space.md },
  title: { fontFamily: font.display, fontSize: 20, fontWeight: "700" },
  body: { fontSize: 16, lineHeight: 22, marginBottom: space.sm },
});
