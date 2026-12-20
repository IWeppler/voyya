import { formatARSWhole } from "@pedilo/domain";
import { Pressable, StyleSheet, View } from "react-native";

import { Icon } from "@/components/icon";
import { Photo } from "@/components/photo";
import { Text } from "@/components/text";
import { radius, space, useTheme } from "@/lib/theme";

/**
 * Plato con foto grande: lo primero que se mira. Si el comercio está cerrado se ve igual (se puede
 * programar), con la marca «Cerrado» sobre la foto.
 */
export function DishCard({
  expanded,
  width,
  name,
  imageUrl,
  priceMinor,
  merchantName,
  open,
  ink,
  onPress,
}: {
  /** Dos tarjetas enteras por pantalla: se ve que la fila sigue y se pueden comparar. */
  width: number;
  expanded: boolean;
  name: string;
  imageUrl: string | null;
  priceMinor: number;
  merchantName: string;
  open: boolean;
  /** Colores del texto cuando va sobre un fondo propio (una campaña). */
  ink?: { text: string; muted: string };
  onPress: () => void;
}) {
  const t = useTheme();
  const text = ink?.text ?? t.text;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${formatARSWhole(priceMinor)}, en ${merchantName}${open ? "" : ", cerrado ahora"}`}
      style={({ pressed }) => [styles.dish, { width, opacity: pressed ? 0.85 : 1 }]}
    >
      <View style={[styles.photo, { height: Math.round(width * 0.8), backgroundColor: t.surface }]}>
        <Photo small url={imageUrl} style={StyleSheet.absoluteFill} fallback={<Icon name="store" size={32} color={t.muted} />} />
        {!open && (
          <View style={[styles.tag, { backgroundColor: t.background }]}>
            <Text style={[styles.tagText, { color: t.text }]}>Cerrado</Text>
          </View>
        )}
      </View>
      <View style={styles.body}>
        {/* Nombre y precio uno abajo del otro: en media pantalla no entran en una línea. */}
        <Text style={[styles.name, { color: text }]} numberOfLines={expanded ? 2 : 1}>
          {name}
        </Text>
        <Text style={[styles.price, { color: text }]}>{formatARSWhole(priceMinor)}</Text>
        <Text style={[styles.merchant, { color: ink?.muted ?? t.muted }]} numberOfLines={1}>
          {merchantName}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  dish: { gap: space.sm },
  photo: { alignItems: "center", justifyContent: "center", borderRadius: radius.lg, overflow: "hidden" },
  tag: { position: "absolute", top: space.sm, left: space.sm, borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 3 },
  tagText: { fontSize: 12, fontWeight: "700" },
  body: { flexGrow: 1, gap: 2, paddingHorizontal: 2 },
  name: { fontSize: 15, lineHeight: 19, fontWeight: "700" },
  price: { marginTop: "auto", fontSize: 15, fontWeight: "700", fontVariant: ["tabular-nums"] },
  merchant: { fontSize: 13 },
});
