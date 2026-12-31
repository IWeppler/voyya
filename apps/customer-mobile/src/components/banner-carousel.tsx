import { useEffect, useRef } from "react";
import { type NativeScrollEvent, type NativeSyntheticEvent, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";

import { Photo } from "@/components/photo";
import { Text } from "@/components/text";
import { trackBanner } from "@/lib/api";
import { rememberSource } from "@/lib/attribution";
import { fittedRow, useDesktop, useScreenWidth } from "@/lib/screen-width";
import { radius, space, useTheme } from "@/lib/theme";

export interface CarouselBanner {
  id: string;
  imageUrl: string;
  title: string;
  merchant: { slug: string; name: string };
  /** El producto que promociona (ADR 0106); null = el comercio. Una API anterior no lo manda. */
  productId?: string | null;
}

/** Impresiones ya contadas en esta sesión de la app: una por banner. */
const seen = new Set<string>();
function markSeen(id: string | undefined) {
  if (!id || seen.has(id)) return;
  seen.add(id);
  trackBanner(id, "impression");
}

/**
 * Banners de los comercios (ADR 0048): 2:1 y, debajo, qué promociona, quién y «Publicidad», para que
 * nunca se confundan con contenido de Voyya ni con una promoción. Cuenta una impresión cuando el banner se ve y un clic al tocarlo;
 * el toque queda como origen del próximo pedido en ese comercio (ADR 0050).
 */
export function BannerCarousel({ banners, onScreen, onOpen }: { banners: CarouselBanner[]; /** La fila ya llegó a la pantalla al bajar. */ onScreen: boolean; onOpen: (slug: string, productId: string | null) => void }) {
  const t = useTheme();
  const width = useScreenWidth();
  const desktop = useDesktop();
  const perPage = desktop ? 2 : 1;
  const cardWidth = desktop ? (width - space.lg * 2 - space.sm) / 2 : Math.min(width - space.lg * 2, 560);
  const step = cardWidth + space.sm;
  // El que está a la vista cuando la fila llega a la pantalla; los demás, cuando el carrusel se detiene en ellos.
  const current = useRef(0);
  useEffect(() => {
    if (onScreen) for (const b of banners.slice(current.current, current.current + perPage)) markSeen(b.id);
  }, [banners, onScreen, perPage]);
  const onScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    current.current = Math.round(e.nativeEvent.contentOffset.x / step);
    for (const b of banners.slice(current.current, current.current + perPage)) markSeen(b.id);
  };

  if (banners.length === 0) return null;
  return (
    <View style={styles.section}>
      <ScrollView
        scrollEnabled={banners.length > 1}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={step}
        decelerationRate="fast"
        onMomentumScrollEnd={onScrollEnd}
        // El navegador no avisa cuándo frena: se cuenta al pasar por cada uno.
        onScroll={Platform.OS === "web" ? onScrollEnd : undefined}
        scrollEventThrottle={100}
        style={desktop && fittedRow.frame}
        contentContainerStyle={[{ paddingHorizontal: space.lg, gap: space.sm }, desktop && fittedRow.content]}
      >
        {banners.map((b) => (
          <Pressable
            key={b.id}
            accessibilityRole="button"
            accessibilityLabel={`Publicidad de ${b.merchant.name}: ${b.title}`}
            onPress={() => {
              trackBanner(b.id, "click");
              rememberSource("BANNER", b.id, b.merchant.slug);
              onOpen(b.merchant.slug, b.productId ?? null);
            }}
            style={({ pressed }) => ({ width: cardWidth, transform: [{ scale: pressed ? 0.98 : 1 }] })}
          >
            <View style={[styles.card, { backgroundColor: t.surface }]}>
              <Photo url={b.imageUrl} style={styles.image} />
            </View>
            <View style={styles.caption}>
              <Text style={[styles.name, { color: t.text }]} numberOfLines={2}>
                {b.title === b.merchant.name ? b.title : `${b.title}, en ${b.merchant.name}`}
              </Text>
              <Text style={[styles.tagText, { color: t.muted }]}>Publicidad</Text>
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: space.xl },
  card: { aspectRatio: 2, borderRadius: radius.md, overflow: "hidden" },
  image: { width: "100%", height: "100%" },
  caption: { flexDirection: "row", alignItems: "baseline", gap: space.md, paddingTop: space.sm, paddingHorizontal: 2 },
  name: { flex: 1, fontSize: 14, fontWeight: "600" },
  tagText: { fontSize: 13 },
});
