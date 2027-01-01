import { dealPrice, formatARSWhole, offerDeal, offerScope, type PromotionRule } from "@pedilo/domain";
import { useEffect, useRef } from "react";
import { type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";

import { AlcoholLegend } from "@/components/age-notice";
import { Icon } from "@/components/icon";
import { Photo } from "@/components/photo";
import { Text } from "@/components/text";
import { trackOffer } from "@/lib/api";
import { rememberSource } from "@/lib/attribution";
import { fittedRow, useDesktop, useScreenWidth } from "@/lib/screen-width";
import { font, radius, space, useTheme } from "@/lib/theme";

export interface RowOffer {
  merchant: { slug: string; name: string; logoUrl: string | null };
  offer: PromotionRule & { id: string; title: string; label: string; productNames: string[] | null; imageUrl?: string | null; ageRestricted?: boolean };
  /** El producto, si alcanza a uno solo (ADR 0140). Una API anterior no lo manda. */
  product?: { productId: string; name: string; imageUrl: string | null; fromPriceMinor: number; priceFrom: boolean } | null;
  photoUrl?: string | null;
}

/** Impresiones ya contadas en esta sesión de la app: una por oferta. */
const seen = new Set<string>();
function markSeen(id: string) {
  if (seen.has(id)) return;
  seen.add(id);
  trackOffer(id, "impression");
}

const GAP = 14;

/**
 * «Hoy pagás menos» (ADR 0030, ADR 0140): cada oferta con su foto, cuánto se termina pagando y cuánto
 * costaba. El toque abre ese producto o, si alcanza a varios, el comercio. Cuenta una impresión cuando
 * una tarjeta entra entera o casi en pantalla y un clic al tocarla; el toque queda como origen del
 * próximo pedido en ese comercio (ADR 0050).
 */
export function OfferRow({
  offers,
  title,
  onScreen,
  coverOf,
  onOpen,
  onOpenProduct,
}: {
  offers: RowOffer[];
  title: string;
  /** La fila ya llegó a la pantalla al bajar. */
  onScreen: boolean;
  /** La portada del comercio, para las ofertas sin foto. */
  coverOf: (slug: string) => string | null | undefined;
  onOpen: (slug: string) => void;
  onOpenProduct: (slug: string, productId: string) => void;
}) {
  const t = useTheme();
  const width = useScreenWidth();
  const desktop = useDesktop();
  // En una computadora entran tres justas; en el celular asoma la siguiente.
  const cardWidth = desktop ? (width - space.lg * 2 - GAP * 2) / 3 : Math.min(width - space.lg * 2 - (offers.length > 1 ? 32 : 0), 420);
  // Posición de cada tarjeta dentro de la fila, para saber cuáles se ven.
  const positions = useRef(new Map<string, number>()).current;
  const scrolled = useRef(0);
  const visibleFrom = (scrollX: number) => {
    scrolled.current = scrollX;
    if (!onScreen) return;
    for (const [id, x] of positions) if (x + cardWidth / 2 >= scrollX && x + cardWidth / 2 <= scrollX + width) markSeen(id);
  };
  const onLayout = (id: string) => (e: LayoutChangeEvent) => {
    positions.set(id, e.nativeEvent.layout.x);
    // Antes de cualquier scroll: se ven las que entran en el ancho de la pantalla.
    if (onScreen && e.nativeEvent.layout.x + cardWidth / 2 <= width) markSeen(id);
  };
  useEffect(() => {
    if (onScreen) visibleFrom(scrolled.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo cuando llega a la pantalla
  }, [onScreen]);
  const onScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => visibleFrom(e.nativeEvent.contentOffset.x);

  return (
    <View style={styles.section}>
      <Text style={[styles.title, { color: t.text }]} accessibilityRole="header">
        {title}
      </Text>
      <ScrollView
        scrollEnabled={offers.length > 1}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={desktop && fittedRow.frame}
        contentContainerStyle={[styles.row, desktop && fittedRow.content]}
        snapToInterval={desktop ? undefined : cardWidth + GAP}
        decelerationRate="fast"
        onMomentumScrollEnd={onScrollEnd}
        onScrollEndDrag={onScrollEnd}
        // El navegador no avisa cuándo frena.
        onScroll={Platform.OS === "web" ? onScrollEnd : undefined}
        scrollEventThrottle={100}
      >
        {offers.map((o) => (
          <View key={o.offer.id} onLayout={onLayout(o.offer.id)}>
            <OfferCard
              offer={o}
              width={cardWidth}
              photoUrl={o.offer.imageUrl ?? o.product?.imageUrl ?? o.photoUrl ?? coverOf(o.merchant.slug) ?? o.merchant.logoUrl}
              onPress={() => {
                trackOffer(o.offer.id, "click");
                rememberSource("OFFER", o.offer.id, o.merchant.slug);
                if (o.product) onOpenProduct(o.merchant.slug, o.product.productId);
                else onOpen(o.merchant.slug);
              }}
            />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

/** Lo que va a la derecha: lo que se paga y lo que costaba o, si depende del pedido, la condición. */
function amounts({ offer, product }: RowOffer): { main: string; note: string | null; deal: boolean } | null {
  const deal = product ? offerDeal(offer, product.productId, product.fromPriceMinor) : null;
  if (deal) return { main: dealPrice(deal, product!.priceFrom), note: formatARSWhole(deal.wasMinor), deal: true };
  const cap = offer.maxDiscountMinor ? `tope ${formatARSWhole(offer.maxDiscountMinor)}` : null;
  if (offer.minSubtotalMinor > 0) return { main: `Desde ${formatARSWhole(offer.minSubtotalMinor)}`, note: ["de compra", cap].filter(Boolean).join(", "), deal: false };
  return cap ? { main: "", note: cap.replace(/^t/, "T"), deal: false } : null;
}

function OfferCard({ offer: o, width, photoUrl, onPress }: { offer: RowOffer; width: number; photoUrl: string | null | undefined; onPress: () => void }) {
  const t = useTheme();
  const scope = offerScope(o.offer.productNames).replace(/^En /, "");
  const name = o.product?.name ?? scope.charAt(0).toUpperCase() + scope.slice(1);
  const amount = amounts(o);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[o.offer.label, name, o.merchant.name, amount && (amount.deal ? `${amount.main}, antes ${amount.note}` : `${amount.main} ${amount.note ?? ""}`.trim())].filter(Boolean).join(". ")}
      style={({ pressed }) => ({ width, transform: [{ scale: pressed ? 0.98 : 1 }] })}
    >
      <View style={[styles.photo, { height: Math.round(width * 0.564), backgroundColor: t.surface }]}>
        <Photo url={photoUrl} style={StyleSheet.absoluteFill} fallback={<Icon name="store" size={34} color={t.muted} />} />
        <View style={[styles.tag, { backgroundColor: t.accent }]}>
          <Text style={[styles.tagText, { color: t.accentText }]} numberOfLines={1}>
            {o.offer.label}
          </Text>
        </View>
      </View>
      <View style={styles.below}>
        <View style={styles.what}>
          <Text style={[styles.name, { color: t.text }]} numberOfLines={2}>
            {name}
          </Text>
          <Text style={[styles.muted, { color: t.muted }]} numberOfLines={1}>
            {o.merchant.name}
          </Text>
        </View>
        {amount && (
          <View style={styles.amount}>
            {amount.main ? (
              <Text style={[styles.price, { color: amount.deal ? t.accent : t.text }]} numberOfLines={1}>
                {amount.main}
              </Text>
            ) : null}
            {amount.note && <Text style={[styles.muted, { color: t.muted }, amount.deal && styles.was]}>{amount.note}</Text>}
          </View>
        )}
      </View>
      {o.offer.ageRestricted && <AlcoholLegend style={{ marginTop: 4 }} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: space.xl + space.sm, gap: space.md },
  title: { fontFamily: font.display, fontSize: 24, lineHeight: 28, fontWeight: "800", letterSpacing: -0.5, paddingHorizontal: space.lg },
  row: { gap: GAP, paddingHorizontal: space.lg },
  photo: { borderRadius: 20, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  tag: { position: "absolute", left: 12, top: 12, borderRadius: radius.pill, paddingHorizontal: 13, paddingVertical: 6 },
  tagText: { fontSize: 15, lineHeight: 20, fontWeight: "700" },
  below: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: space.md, paddingTop: space.md },
  what: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontSize: 17, lineHeight: 21, fontWeight: "700" },
  muted: { fontSize: 13, lineHeight: 17 },
  amount: { flexShrink: 0, alignItems: "flex-end", gap: 3 },
  price: { fontFamily: font.display, fontSize: 24, lineHeight: 26, fontWeight: "800", letterSpacing: -0.5 },
  was: { textDecorationLine: "line-through" },
});
