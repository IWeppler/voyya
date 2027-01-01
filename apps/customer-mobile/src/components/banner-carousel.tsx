import { type AdCopy, ALCOHOL_LEGEND } from "@pedilo/domain";
import { useEffect, useRef, useState } from "react";
import { type NativeScrollEvent, type NativeSyntheticEvent, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import { BoostMark } from "@/components/boost";
import { Photo } from "@/components/photo";
import { Text } from "@/components/text";
import { trackBanner } from "@/lib/api";
import { rememberSource } from "@/lib/attribution";
import { fittedRow, useDesktop, useScreenWidth } from "@/lib/screen-width";
import { font, radius, space, useTheme } from "@/lib/theme";

export interface CarouselBanner {
  id: string;
  imageUrl: string;
  title: string;
  merchant: { slug: string; name: string };
  /** El producto que promociona (ADR 0106); null = el comercio. */
  productId?: string | null;
  /** Lo que dice (ADR 0140). Una API anterior no lo manda. */
  copy?: AdCopy;
  /** Promociona alcohol: va con la leyenda (spec 001). */
  ageRestricted?: boolean;
}

/** Impresiones ya contadas en esta sesión de la app: una por banner. */
const seen = new Set<string>();
function markSeen(id: string | undefined) {
  if (!id || seen.has(id)) return;
  seen.add(id);
  trackBanner(id, "impression");
}

/** El negro carbón que tapa la foto del lado del texto y se va abriendo. El botón de una oferta va en coral. */
const INK = "#1E1D1B";
/** La foto arranca acá y no en el borde: así el producto, que suele estar en el centro, queda al lado del texto. */
const PHOTO_FROM = 0.24;
const SHADE = [
  [0, 1],
  [PHOTO_FROM, 1],
  [0.38, 0.86],
  [0.52, 0.5],
  [0.66, 0.16],
  [0.8, 0],
] as const;
const COLORS = {
  plain: { button: "#ffffff", buttonText: "#151515" },
  offer: { button: "#ff6b42", buttonText: "#151515" },
} as const;
const TEXT = "#ffffff";
const GAP = 10;
/** La franja de abajo con la leyenda de alcohol. */
const LEGEND_HEIGHT = 22;

/**
 * Banners de los comercios (ADR 0048, ADR 0140). Los compone la app: la foto se funde en un
 * negro carbón y ahí va qué es, cuánto sale y de quién, con el precio de hoy. Botón coral si es una oferta.
 * Cuenta una impresión cuando el banner se ve y un clic al tocarlo; el toque queda como origen del
 * próximo pedido en ese comercio (ADR 0050).
 */
export function BannerCarousel({
  banners,
  onScreen,
  onOpen,
  onExplain,
}: {
  banners: CarouselBanner[];
  /** La fila ya llegó a la pantalla al bajar. */
  onScreen: boolean;
  onOpen: (slug: string, productId: string | null) => void;
  onExplain: () => void;
}) {
  const t = useTheme();
  const width = useScreenWidth();
  const desktop = useDesktop();
  const perPage = desktop ? 2 : 1;
  const cardWidth = desktop ? (width - space.lg * 2 - GAP) / 2 : Math.min(width - space.lg * 2, 560);
  const step = cardWidth + GAP;
  // El que está a la vista cuando la fila llega a la pantalla; los demás, cuando el carrusel se detiene en ellos.
  const [current, setCurrent] = useState(0);
  const shown = useRef(0);
  const stops = Math.max(1, banners.length - perPage + 1);
  useEffect(() => {
    if (onScreen) for (const b of banners.slice(shown.current, shown.current + perPage)) markSeen(b.id);
  }, [banners, onScreen, perPage]);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.min(stops - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.x / step)));
    if (next === shown.current) return;
    shown.current = next;
    setCurrent(next);
    // El navegador no avisa cuándo frena: se cuenta al pasar por cada uno.
    if (Platform.OS === "web") for (const b of banners.slice(next, next + perPage)) markSeen(b.id);
  };
  const onScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    onScroll(e);
    for (const b of banners.slice(shown.current, shown.current + perPage)) markSeen(b.id);
  };

  if (banners.length === 0) return null;
  return (
    <View style={styles.section}>
      <ScrollView
        scrollEnabled={banners.length > perPage}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={step}
        decelerationRate="fast"
        onMomentumScrollEnd={onScrollEnd}
        onScroll={onScroll}
        scrollEventThrottle={64}
        style={desktop && fittedRow.frame}
        contentContainerStyle={[{ paddingHorizontal: space.lg, gap: GAP }, desktop && fittedRow.content]}
      >
        {banners.map((b) => (
          <Banner
            key={b.id}
            banner={b}
            width={cardWidth}
            large={desktop}
            onExplain={onExplain}
            onPress={() => {
              trackBanner(b.id, "click");
              rememberSource("BANNER", b.id, b.merchant.slug);
              onOpen(b.merchant.slug, b.productId ?? null);
            }}
          />
        ))}
      </ScrollView>
      {stops > 1 && (
        <View style={styles.dots} aria-hidden>
          {Array.from({ length: stops }, (_, i) => (
            <View key={i} style={[styles.dot, { backgroundColor: i === current ? t.text : t.border }, i === current && styles.dotOn]} />
          ))}
        </View>
      )}
    </View>
  );
}

function Banner({ banner: b, width, large, onPress, onExplain }: { banner: CarouselBanner; width: number; large: boolean; onPress: () => void; onExplain: () => void }) {
  const copy: AdCopy = b.copy ?? { title: b.title, price: null, detail: b.title === b.merchant.name ? "" : b.merchant.name, terms: null, cta: b.productId ? "Pedir" : "Ver tienda", offer: false };
  const c = copy.offer ? COLORS.offer : COLORS.plain;
  const height = large ? 240 : Math.min(240, Math.max(196, Math.round(width * 0.5475)));
  const side = large ? 24 : 16;
  const upper = Math.round(width * 0.48) - side;
  const lower = upper;
  const shade = `shade-${b.id}`;
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[copy.title, copy.price, copy.detail, copy.terms, copy.cta, b.ageRestricted && ALCOHOL_LEGEND].filter(Boolean).join(". ")}
        onPress={onPress}
        style={({ pressed }) => [styles.card, { width, height, backgroundColor: INK, transform: [{ scale: pressed ? 0.98 : 1 }] }]}
      >
        <Photo url={b.imageUrl} style={{ position: "absolute", right: 0, top: 0, width: Math.ceil(width * (1 - PHOTO_FROM)), height }} />
        <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Defs>
            <LinearGradient id={shade} x1="0" y1="0" x2="1" y2="0">
              {SHADE.map(([offset, opacity]) => (
                <Stop key={offset} offset={offset} stopColor={INK} stopOpacity={opacity} />
              ))}
            </LinearGradient>
          </Defs>
          <Rect width={width} height={height} fill={`url(#${shade})`} />
        </Svg>
        <View style={[styles.copy, { left: side, top: side, bottom: b.ageRestricted ? LEGEND_HEIGHT + 8 : side }]} pointerEvents="none">
          <View>
            <Text style={[styles.title, large && (copy.title.length > 22 ? styles.titleLong : styles.titleLarge), { color: TEXT, width: upper }]} numberOfLines={copy.terms ? 2 : 3} maxFontSizeMultiplier={1.1}>
              {copy.title}
            </Text>
            {copy.price && (
              <Text style={[styles.price, large && styles.priceLarge, { color: TEXT, width: lower }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.1}>
                {copy.price}
              </Text>
            )}
            <Text style={[styles.detail, large && styles.detailLarge, { color: TEXT, width: lower, marginTop: copy.price ? 2 : 7 }]} numberOfLines={1} maxFontSizeMultiplier={1.1}>
              {copy.detail}
            </Text>
            {copy.terms && (
              <Text style={[styles.detail, large && styles.detailLarge, { color: TEXT, width: lower }]} numberOfLines={b.ageRestricted ? 1 : 2} maxFontSizeMultiplier={1.1}>
                {copy.terms}
              </Text>
            )}
          </View>
          <View style={[styles.cta, large && styles.ctaLarge, { backgroundColor: c.button }]}>
            <Text style={[styles.ctaText, { color: c.buttonText }]} maxFontSizeMultiplier={1.1}>
              {copy.cta}
            </Text>
          </View>
        </View>
        {b.ageRestricted && (
          <View style={styles.legend} pointerEvents="none">
            <Text style={styles.legendText} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.1}>
              {ALCOHOL_LEGEND}
            </Text>
          </View>
        )}
      </Pressable>
      <BoostMark onPhoto onExplain={onExplain} style={styles.mark} />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: space.sm },
  card: { borderRadius: 20, overflow: "hidden" },
  copy: { position: "absolute", justifyContent: "space-between", alignItems: "flex-start" },
  title: { fontFamily: font.display, fontSize: 22, lineHeight: 23, fontWeight: "800", letterSpacing: -0.6 },
  titleLarge: { fontSize: 31, lineHeight: 33 },
  titleLong: { fontSize: 26, lineHeight: 28 },
  price: { fontSize: 17, lineHeight: 21, fontWeight: "700", marginTop: 6 },
  priceLarge: { fontSize: 20, lineHeight: 25 },
  detail: { fontSize: 12, lineHeight: 15 },
  detailLarge: { fontSize: 14, lineHeight: 18 },
  cta: { height: 36, borderRadius: radius.pill, paddingHorizontal: space.lg, justifyContent: "center" },
  ctaLarge: { height: 42 },
  ctaText: { fontSize: 14, fontWeight: "700" },
  legend: { position: "absolute", left: 0, right: 0, bottom: 0, height: LEGEND_HEIGHT, justifyContent: "center", paddingHorizontal: space.md, backgroundColor: INK },
  legendText: { color: TEXT, fontSize: 11, lineHeight: 14 },
  mark: { position: "absolute", top: 2, right: 2 },
  dots: { flexDirection: "row", justifyContent: "center", gap: 6, paddingTop: 10 },
  dot: { width: 6, height: 6, borderRadius: radius.pill },
  dotOn: { width: 18 },
});
