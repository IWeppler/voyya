import { offerConditions, offerScope, offerTerms, PROMO_IMAGE } from "@pedilo/domain";
import { useEffect, useRef } from "react";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, Pressable, ScrollView, StyleSheet, View } from "react-native";

import { Icon } from "@/components/icon";
import { Photo } from "@/components/photo";
import { Text } from "@/components/text";
import { trackOffer } from "@/lib/api";
import { rememberSource } from "@/lib/attribution";
import { offerTitleAddsInfo } from "@/lib/offers";
import { fittedRow, useDesktop, useScreenWidth } from "@/lib/screen-width";
import { font, radius, space, useTheme } from "@/lib/theme";

export interface RowOffer {
  merchant: { slug: string; name: string; logoUrl: string | null };
  offer: { id: string; title: string; label: string; minSubtotalMinor: number; maxDiscountMinor: number | null; productNames: string[] | null; imageUrl?: string | null };
}

/** Impresiones ya contadas en esta sesión de la app: una por oferta. */
const seen = new Set<string>();
function markSeen(id: string) {
  if (seen.has(id)) return;
  seen.add(id);
  trackOffer(id, "impression");
}

/**
 * «Promociones» del inicio (ADR 0030): una franja petróleo con los descuentos como
 * cupones. El fondo y el título las separan de los anuncios pagos. Cuenta una impresión cuando una tarjeta entra
 * entera o casi en pantalla (al cargar y cada vez que el scroll se detiene) y un clic al tocarla;
 * el toque queda como origen del próximo pedido en ese comercio (ADR 0050).
 */
export function OfferRow({ offers, title = "Vale la pena", onScreen, onOpen }: { offers: RowOffer[]; title?: string; /** La fila ya llegó a la pantalla al bajar. */ onScreen: boolean; onOpen: (slug: string) => void }) {
  const t = useTheme();
  const width = useScreenWidth();
  const carouselWidth = width - space.md * 2;
  const desktop = useDesktop();
  // En una computadora entran cuatro justas.
  const cardWidth = desktop && offers.length > 1 ? (carouselWidth - space.lg * 2 - space.md * 3) / 4 : Math.min(carouselWidth - space.lg * 2, offers.length === 1 ? 380 : 290);
  // Posición de cada tarjeta dentro de la fila, para saber cuáles se ven.
  const positions = useRef(new Map<string, number>()).current;
  const scrolled = useRef(0);
  const visibleFrom = (scrollX: number) => {
    scrolled.current = scrollX;
    if (!onScreen) return;
    for (const [id, x] of positions) if (x + cardWidth / 2 >= scrollX && x + cardWidth / 2 <= scrollX + carouselWidth) markSeen(id);
  };

  const onLayout = (id: string) => (e: LayoutChangeEvent) => {
    positions.set(id, e.nativeEvent.layout.x);
    // Antes de cualquier scroll: se ven las que entran en el ancho de la pantalla.
    if (onScreen && e.nativeEvent.layout.x + cardWidth / 2 <= carouselWidth) markSeen(id);
  };
  useEffect(() => {
    if (onScreen) visibleFrom(scrolled.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo cuando llega a la pantalla
  }, [onScreen]);
  const onScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => visibleFrom(e.nativeEvent.contentOffset.x);

  return (
    <View style={[styles.band, { backgroundColor: t.brandDeep }]}>
      <View style={styles.bandHeader}>
        <Text style={[styles.bandTitle, { color: t.brandDeepText }]} accessibilityRole="header">
          {title}
        </Text>
      </View>
      <ScrollView
        scrollEnabled={offers.length > 1}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={desktop && fittedRow.frame}
        contentContainerStyle={[styles.row, desktop && fittedRow.content]}
        decelerationRate="fast"
        onMomentumScrollEnd={onScrollEnd}
        onScrollEndDrag={onScrollEnd}
      >
        {offers.map((o) => (
          <View key={o.offer.id} onLayout={onLayout(o.offer.id)}>
            <OfferCard
              width={cardWidth}
              title={o.offer.title}
              label={o.offer.label}
              merchantName={o.merchant.name}
              minSubtotalMinor={o.offer.minSubtotalMinor}
              maxDiscountMinor={o.offer.maxDiscountMinor}
              productNames={o.offer.productNames}
              logoUrl={o.merchant.logoUrl}
              imageUrl={o.offer.imageUrl ?? null}
              onPress={() => {
                trackOffer(o.offer.id, "click");
                rememberSource("OFFER", o.offer.id, o.merchant.slug);
                onOpen(o.merchant.slug);
              }}
            />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

/**
 * El cupón: foto del comercio de un lado, el corte con las dos muescas, y del otro el descuento
 * grande una sola vez, a qué aplica y dónde (ADR 0073). El título del comercio va solo si agrega
 * algo. Sin foto, ese lado es coral. Al tocarlo se achica apenas.
 */
function OfferCard({
  width,
  title,
  label,
  merchantName,
  minSubtotalMinor,
  maxDiscountMinor,
  productNames,
  logoUrl,
  imageUrl,
  onPress,
}: {
  width: number;
  title: string;
  label: string;
  merchantName: string;
  minSubtotalMinor: number;
  maxDiscountMinor: number | null;
  productNames: string[] | null;
  logoUrl: string | null;
  /** Imagen propia aprobada (ADR 0103): se ve entera y el descuento va solo en la franja de abajo. */
  imageUrl: string | null;
  onPress: () => void;
}) {
  const t = useTheme();
  if (imageUrl) return <OwnImageCard width={width} imageUrl={imageUrl} title={title} label={label} merchantName={merchantName} minSubtotalMinor={minSubtotalMinor} maxDiscountMinor={maxDiscountMinor} productNames={productNames} onPress={onPress} />;
  const showTitle = offerTitleAddsInfo(title, label);
  const conditions = offerConditions({ minSubtotalMinor, maxDiscountMinor, productNames });
  const terms = offerTerms({ minSubtotalMinor, maxDiscountMinor });
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label} en ${merchantName}. ${showTitle ? `${title}. ` : ""}${conditions}`}
      style={({ pressed }) => [styles.offer, { width, height: width / PROMO_IMAGE.aspect, backgroundColor: t.background, transform: [{ scale: pressed ? 0.98 : 1 }] }]}
    >
      <View style={[styles.stub, { backgroundColor: t.accent }]}>
        <Photo small url={logoUrl} style={StyleSheet.absoluteFill} fallback={<Icon name="store" size={34} color={t.accentText} />} />
      </View>
      <View style={[styles.notch, styles.notchTop, { backgroundColor: t.brandDeep }]} />
      <View style={[styles.notch, styles.notchBottom, { backgroundColor: t.brandDeep }]} />
      <View style={styles.offerCopy}>
        <Text style={[styles.offerLabel, { color: t.accent }]} numberOfLines={2}>
          {label}
        </Text>
        {showTitle && (
          <Text style={[styles.offerTitle, { color: t.text }]} numberOfLines={1}>
            {title}
          </Text>
        )}
        {terms && (
          <Text style={[styles.offerScope, { color: t.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
            {terms}
          </Text>
        )}
        <Text style={[styles.offerScope, { color: t.text }]} numberOfLines={terms ? 1 : 2}>
          {offerScope(productNames)}
        </Text>
        <Text style={[styles.offerMeta, { color: t.muted }]} numberOfLines={1}>
          {merchantName}
        </Text>
      </View>
    </Pressable>
  );
}

/**
 * La oferta con la imagen que diseñó el comercio. La imagen es suya entera salvo la franja de abajo
 * (`PROMO_IMAGE.textZone`), donde la app pone el descuento real, sus condiciones y el nombre del comercio sobre un
 * degradé: el dato que tiene que ser verdad lo escribe Voyya, nunca la imagen.
 */
function OwnImageCard({
  width,
  imageUrl,
  title,
  label,
  merchantName,
  minSubtotalMinor,
  maxDiscountMinor,
  productNames,
  onPress,
}: {
  width: number;
  imageUrl: string;
  title: string;
  label: string;
  merchantName: string;
  minSubtotalMinor: number;
  maxDiscountMinor: number | null;
  productNames: string[] | null;
  onPress: () => void;
}) {
  const t = useTheme();
  const showTitle = offerTitleAddsInfo(title, label);
  const conditions = offerConditions({ minSubtotalMinor, maxDiscountMinor, productNames });
  const height = width / PROMO_IMAGE.aspect;
  const zone = height * PROMO_IMAGE.textZone;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label} en ${merchantName}. ${showTitle ? `${title}. ` : ""}${conditions}`}
      style={({ pressed }) => [styles.offer, styles.ownImage, { width, height, backgroundColor: t.surface, transform: [{ scale: pressed ? 0.98 : 1 }] }]}
    >
      <Photo url={imageUrl} style={StyleSheet.absoluteFill} />
      <View pointerEvents="none" style={[styles.zone, { height: zone + 24 }]}>
        <Svg style={styles.zoneFade} preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="offerZone" x1="0" y1="0" x2="0" y2="1">
              {ZONE_FADE.map(([offset, opacity]) => (
                <Stop key={offset} offset={offset} stopColor={ZONE_INK} stopOpacity={opacity} />
              ))}
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#offerZone)" />
        </Svg>
        <View style={styles.zoneCopy}>
          <Text style={[styles.zoneLabel]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            {label}
          </Text>
          <Text style={styles.zoneConditions} numberOfLines={1}>
            {conditions}
          </Text>
          <Text style={styles.zoneMeta} numberOfLines={1}>
            {merchantName}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

/**
 * El degradé de la imagen propia. Sube rápido y termina casi sólido: a medio tapar, una foto clara
 * dejaba una niebla gris abajo que parecía una luz.
 */
const ZONE_INK = "#0A1416";
const ZONE_FADE = [
  [0, 0],
  [0.15, 0.12],
  [0.32, 0.45],
  [0.5, 0.78],
  [0.7, 0.92],
  [1, 0.97],
] as const;

/** Cuánto del cupón ocupa la foto, y el diámetro de las muescas del corte. */
const STUB_PERCENT = 38;
const STUB = `${STUB_PERCENT}%` as const;
const NOTCH = 18;

const styles = StyleSheet.create({
  band: { marginHorizontal: space.md, marginTop: space.xl, paddingVertical: space.xl, gap: space.lg, borderRadius: radius.lg },
  bandHeader: { paddingHorizontal: space.lg, gap: 2 },
  bandTitle: { fontFamily: font.display, fontSize: 26, fontWeight: "800", letterSpacing: -0.5 },
  ownImage: { justifyContent: "flex-end" },
  zone: { position: "absolute", left: 0, right: 0, bottom: 0, justifyContent: "flex-end" },
  // Un punto más abajo del borde: con medidas con decimales quedaba una línea clara de la foto.
  zoneFade: { position: "absolute", left: 0, right: 0, top: 0, bottom: -1 },
  zoneCopy: { paddingHorizontal: space.lg, paddingBottom: space.sm },
  zoneLabel: { fontFamily: font.display, fontSize: 22, lineHeight: 25, fontWeight: "800", letterSpacing: -0.5, color: "#fff" },
  zoneConditions: { fontSize: 13, lineHeight: 16, fontWeight: "700", color: "#fff" },
  zoneMeta: { fontSize: 12, lineHeight: 15, fontWeight: "600", color: "rgba(255,255,255,0.9)" },
  row: { gap: space.md, paddingHorizontal: space.lg },
  offer: { borderRadius: radius.lg, overflow: "hidden" },
  stub: { position: "absolute", left: 0, top: 0, bottom: 0, width: STUB, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  notch: { position: "absolute", left: `${STUB_PERCENT}%`, marginLeft: -NOTCH / 2, width: NOTCH, height: NOTCH, borderRadius: NOTCH / 2 },
  notchTop: { top: -NOTCH / 2 },
  notchBottom: { bottom: -NOTCH / 2 },
  offerCopy: { flex: 1, justifyContent: "center", marginLeft: STUB, paddingHorizontal: space.md, gap: 3 },
  offerLabel: { fontFamily: font.display, fontSize: 27, lineHeight: 29, fontWeight: "800", letterSpacing: -0.6 },
  offerTitle: { fontSize: 14, fontWeight: "700" },
  offerScope: { fontSize: 14, lineHeight: 18, fontWeight: "600" },
  offerMeta: { fontSize: 13 },
});
