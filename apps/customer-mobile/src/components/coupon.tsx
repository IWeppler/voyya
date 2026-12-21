import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Line } from "react-native-svg";

import { Text } from "@/components/text";
import { font, radius, space, useTheme } from "@/lib/theme";

const STUB = 48;
const BITE = 10;
/** Franjas claras en diagonal sobre el talón: posición de cada una, en % del alto. */
const STRIPES = [26, 66];

/**
 * Oferta con forma de cupón (ADR 0073): tarjeta blanca con el talón coral pleno a la izquierda,
 * mordido en el borde y con el tipo escrito de costado; al lado, el descuento y sus condiciones.
 */
export function Coupon({ kind, children, width, accessibilityLabel }: { kind: string; children: ReactNode; width?: number; accessibilityLabel: string }) {
  const t = useTheme();
  return (
    <View accessible accessibilityLabel={accessibilityLabel} style={[styles.coupon, { width, borderColor: t.border, backgroundColor: t.background }]}>
      <View style={[styles.stub, { backgroundColor: t.accent }]}>
        <Svg style={StyleSheet.absoluteFill}>
          {STRIPES.map((y) => (
            <Line key={y} x1="-20%" y1={`${y + 22}%`} x2="120%" y2={`${y - 22}%`} stroke="#fff" strokeOpacity={0.16} strokeWidth={13} />
          ))}
        </Svg>
        <Text style={[styles.kind, { color: t.accentText }]} numberOfLines={1} maxFontSizeMultiplier={1.1}>
          {kind}
        </Text>
        {/* Los mordiscos del borde: círculos del color de la tarjeta, repartidos en el alto. */}
        <View pointerEvents="none" style={styles.bites}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={[styles.bite, { backgroundColor: t.background }]} />
          ))}
        </View>
      </View>
      <View style={styles.copy}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  coupon: { flexDirection: "row", minHeight: 92, borderWidth: 1, borderRadius: radius.lg, padding: 5 },
  stub: { width: STUB, borderRadius: radius.sm, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  // Más ancho que el talón a propósito: se gira y queda a lo largo.
  // `minWidth`: en la web, una sola línea se recorta al ancho del padre si no se lo fija.
  kind: { width: 80, minWidth: 80, textAlign: "center", fontFamily: font.display, fontSize: 15, fontWeight: "800", transform: [{ rotate: "-90deg" }] },
  bites: { position: "absolute", left: -BITE / 2, top: 0, bottom: 0, justifyContent: "space-evenly" },
  bite: { width: BITE, height: BITE, borderRadius: BITE / 2 },
  copy: { flex: 1, gap: 2, justifyContent: "center", paddingVertical: space.sm, paddingHorizontal: space.md },
});
