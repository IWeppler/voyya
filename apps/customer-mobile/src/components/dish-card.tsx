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
  priceFrom,
  merchantName,
  open,
  deal,
  ink,
  onPress,
}: {
  /** Dos tarjetas enteras por pantalla: se ve que la fila sigue y se pueden comparar. */
  width: number;
  expanded: boolean;
  name: string;
  imageUrl: string | null;
  priceMinor: number;
  /** Sus opciones tienen precios distintos: el precio es «desde». */
  priceFrom?: boolean | undefined;
  merchantName: string;
  open: boolean;
  /** Oferta que lo alcanza: con precio si es segura, solo la etiqueta si depende del pedido. */
  deal?: { label: string; priceMinor: number | null } | null;
  /** Colores del texto cuando va sobre un fondo propio (una campaña). */
  ink?: { text: string; muted: string };
  onPress: () => void;
}) {
  const t = useTheme();
  const text = ink?.text ?? t.text;
  const price = deal?.priceMinor ?? priceMinor;
  const label = `${priceFrom ? "Desde " : ""}${formatARSWhole(price)}`;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${label}${deal ? `, ${deal.label}` : ""}, en ${merchantName}${open ? "" : ", cerrado ahora"}`}
      style={({ pressed }) => [styles.dish, { width, opacity: pressed ? 0.85 : 1 }]}
    >
      <View style={[styles.photo, { height: Math.round(width * 0.8), backgroundColor: t.surface }]}>
        <Photo small url={imageUrl} style={StyleSheet.absoluteFill} fallback={<Icon name="store" size={32} color={t.muted} />} />
        {(!open || deal) && (
          <View style={styles.tags}>
            {deal && (
              <View style={[styles.tag, { backgroundColor: t.accent }]}>
                <Text style={[styles.tagText, { color: t.accentText }]}>{deal.label}</Text>
              </View>
            )}
            {!open && (
              <View style={[styles.tag, { backgroundColor: t.background }]}>
                <Text style={[styles.tagText, { color: t.text }]}>Cerrado</Text>
              </View>
            )}
          </View>
        )}
      </View>
      <View style={styles.body}>
        {/* Nombre y precio uno abajo del otro: en media pantalla no entran en una línea. */}
        <Text style={[styles.name, { color: text }]} numberOfLines={expanded ? 2 : 1}>
          {name}
        </Text>
        <View style={styles.prices}>
          <Text style={[styles.price, { color: price < priceMinor ? t.accent : text }]}>{label}</Text>
          {price < priceMinor && <Text style={[styles.was, { color: ink?.muted ?? t.muted }]}>{formatARSWhole(priceMinor)}</Text>}
        </View>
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
  tags: { position: "absolute", top: space.sm, left: space.sm, right: space.sm, flexDirection: "row", flexWrap: "wrap", gap: 4 },
  tag: { borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 3 },
  tagText: { fontSize: 12, fontWeight: "700" },
  body: { flexGrow: 1, gap: 2, paddingHorizontal: 2 },
  name: { fontSize: 15, lineHeight: 19, fontWeight: "700" },
  prices: { marginTop: "auto", flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: 6 },
  was: { fontSize: 13, textDecorationLine: "line-through", fontVariant: ["tabular-nums"] },
  price: { fontSize: 15, fontWeight: "700", fontVariant: ["tabular-nums"] },
  merchant: { fontSize: 13 },
});
