import type { CityMerchant } from "@pedilo/api-client";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import { Icon } from "@/components/icon";
import { Photo } from "@/components/photo";
import { Text } from "@/components/text";
import { opensLabel } from "@/lib/merchant-labels";
import { font, radius, space, useTheme } from "@/lib/theme";

export interface PlaceOrder {
  id: string;
  merchantSlug: string;
  merchantName: string;
}

/** Comercios de pedidos anteriores y favoritos, con acceso al menú. */
export function YourPlaces<O extends PlaceOrder>({
  orders,
  favorites,
  bySlug,
  favoriteIds,
  onOpen,
  onSeeFavorites,
}: {
  /** El último pedido terminado de cada comercio. */
  orders: O[];
  favorites: CityMerchant[];
  bySlug: Map<string, CityMerchant>;
  favoriteIds: Set<string>;
  onOpen: (slug: string) => void;
  onSeeFavorites: () => void;
}) {
  const t = useTheme();
  const ordered = new Set(orders.map((o) => o.merchantSlug));
  const rest = favorites.filter((m) => !ordered.has(m.slug));
  const places = [
    ...orders.map((order) => ({ slug: order.merchantSlug, order, merchant: bySlug.get(order.merchantSlug) })),
    ...rest.map((merchant) => ({ slug: merchant.slug, order: null, merchant })),
  ].sort((a, b) => Number(Boolean(b.merchant?.openNow)) - Number(Boolean(a.merchant?.openNow)));
  if (!places.length) return null;

  const status = (m: CityMerchant | undefined) => {
    if (!m) return "Horario no disponible";
    if (m.paused) return "Pausado por un rato";
    return m.openNow ? "Abierto ahora" : opensLabel(m.opensNext) ?? "Cerrado";
  };

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: t.text }]} accessibilityRole="header">
          Tus lugares
        </Text>
        {favorites.length > 0 && (
          <Pressable onPress={onSeeFavorites} accessibilityRole="button" hitSlop={12} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
            <Text style={[styles.action, { color: t.text }]}>Ver favoritos</Text>
          </Pressable>
        )}
      </View>
      <ScrollView scrollEnabled={places.length > 1} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} decelerationRate="fast">
        {places.map(({ slug, order, merchant }) => {
          const name = merchant?.displayName ?? order?.merchantName ?? slug;
          const availability = status(merchant);
          const favorite = merchant && favoriteIds.has(merchant.id);
          return (
            <Pressable
              key={slug}
              onPress={() => onOpen(slug)}
              accessibilityRole="button"
              accessibilityLabel={[name, favorite ? "favorito" : null, availability, "Ver menú"].filter(Boolean).join(", ")}
              style={({ pressed }) => [styles.card, { borderColor: t.border, opacity: pressed ? 0.65 : 1 }]}
            >
              <View style={[styles.logo, { backgroundColor: t.surface }]}>
                <Photo small url={merchant?.logoUrl ?? null} style={StyleSheet.absoluteFill} fallback={<Icon name="store" size={20} color={t.muted} />} />
              </View>
              <View style={styles.copy}>
                <View style={styles.nameRow}>
                  <Text style={[styles.name, { color: t.text }]} numberOfLines={2}>{name}</Text>
                  {favorite && <Icon name="heartFilled" size={14} color={t.brandInk} />}
                </View>
                <Text style={[styles.line, { color: t.muted }]} numberOfLines={1}>{availability}</Text>
              </View>
              <Text style={[styles.action, { color: t.text }]}>Ver menú</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: space.xl, gap: space.md },
  header: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: space.md, paddingHorizontal: space.lg },
  title: { fontFamily: font.display, fontSize: 21, fontWeight: "700", letterSpacing: -0.3 },
  row: { gap: space.md, paddingHorizontal: space.lg },
  card: { width: 300, flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: radius.md, padding: space.md, gap: space.md },
  logo: { width: 44, height: 44, borderRadius: radius.pill, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  copy: { flex: 1, gap: 2 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  name: { fontSize: 15, fontWeight: "700", flexShrink: 1 },
  line: { fontSize: 13 },
  action: { fontSize: 14, fontWeight: "700", textDecorationLine: "underline" },
});
