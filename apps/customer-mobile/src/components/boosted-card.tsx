import type { CityMerchant } from "@pedilo/api-client";
import { formatARSWhole } from "@pedilo/domain";
import { memo } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { BoostMark } from "@/components/boost";
import { HeartButton } from "@/components/heart-button";
import { deliveryText, InfoBit } from "@/components/merchant-list-row";
import { Photo } from "@/components/photo";
import { RubroArt } from "@/components/rubro-art";
import { Text } from "@/components/text";
import { dealOf } from "@/lib/category-products";
import { etaLabel } from "@/lib/merchant-labels";
import { offerLabel } from "@/lib/offers";
import { font, radius, space, useTheme } from "@/lib/theme";

const PRODUCTS = 3;

/**
 * Comercio potenciado (ADR 0140): encabeza la lista con una tarjeta más grande que las demás, con tres
 * de sus productos. Sin tres con foto, va la portada. Cada producto abre el suyo y el resto de la
 * tarjeta, el comercio: el toque general va atrás de todo, porque un botón no puede ir dentro de otro.
 */
export const BoostedCard = memo(function BoostedCard({
  merchant: m,
  categorySlug,
  favorite,
  favoritePending,
  onToggleFavorite,
  onOpen,
  onOpenProduct,
  onExplain,
}: {
  merchant: CityMerchant;
  categorySlug: string | undefined;
  favorite: boolean;
  favoritePending: boolean;
  onToggleFavorite: (merchantId: string, favorite: boolean) => void;
  onOpen: (slug: string) => void;
  onOpenProduct: (slug: string, productId: string) => void;
  onExplain: () => void;
}) {
  const t = useTheme();
  const eta = etaLabel(m);
  const delivery = deliveryText(m);
  const rating = m.rating ? m.rating.average.toLocaleString("es-AR", { minimumFractionDigits: 1 }) : null;
  // Una API anterior no manda los productos.
  const products = (m.featuredProducts ?? []).slice(0, PRODUCTS);
  return (
    <View style={[styles.card, { backgroundColor: t.surface }]}>
      <Pressable
        onPress={() => onOpen(m.slug)}
        accessibilityRole="button"
        accessibilityLabel={[
          m.displayName,
          rating ? `${rating} estrellas` : null,
          eta ?? "abierto",
          delivery ? (m.minDeliveryFeeMinor === 0 ? "envío gratis" : `envío ${delivery}`) : null,
          m.offer ? offerLabel(m.offer) : null,
        ].filter(Boolean).join(", ")}
        style={({ pressed }) => [StyleSheet.absoluteFill, styles.press, pressed && { backgroundColor: t.border }]}
      />
      <View style={styles.head} pointerEvents="box-none">
        <View pointerEvents="none" style={[styles.logo, { backgroundColor: t.background }]}>
          <Photo small url={m.logoUrl ?? m.coverUrl} style={StyleSheet.absoluteFill} fallback={<RubroArt slug={categorySlug} size={30} />} />
        </View>
        <View style={styles.headText} pointerEvents="box-none">
          <View style={styles.nameRow} pointerEvents="box-none">
            <View pointerEvents="none" style={styles.nameBox} aria-hidden>
              <Text style={[styles.name, { color: t.text }]} numberOfLines={2}>
                {m.displayName}
              </Text>
            </View>
            <BoostMark onExplain={onExplain} style={styles.mark} />
          </View>
          <View style={styles.info} pointerEvents="none" aria-hidden>
            {eta && <InfoBit icon="clock" label={eta} t={t} strong />}
            {delivery && <InfoBit icon="delivery" label={delivery} t={t} free={m.minDeliveryFeeMinor === 0} />}
            {m.acceptsPickup && !delivery && <InfoBit icon="pickup" label="Solo retiro" t={t} />}
            {rating && (
              <Text style={[styles.rating, { color: t.text }]}>
                <Text style={{ color: t.accent }}>★</Text> {rating}
              </Text>
            )}
          </View>
        </View>
        <HeartButton
          favorite={favorite}
          onPress={() => onToggleFavorite(m.id, !favorite)}
          disabled={favoritePending}
          label={favorite ? `Quitar ${m.displayName} de favoritos` : `Guardar ${m.displayName} en favoritos`}
          size={19}
          color={t.muted}
          activeColor={t.brandInk}
          hitSlop={10}
          style={[styles.heart, { backgroundColor: favorite ? t.brandSoft : t.background }]}
        />
      </View>
      {products.length === PRODUCTS ? (
        <View style={styles.products} pointerEvents="box-none">
          {products.map((p) => {
            const deal = m.offer && dealOf({ ...p, merchant: m }, [{ merchant: m, offer: m.offer }]);
            const price = `${p.priceFrom ? "Desde " : ""}${formatARSWhole(deal?.priceMinor ?? p.fromPriceMinor)}`;
            return (
              <Pressable key={p.productId} onPress={() => onOpenProduct(m.slug, p.productId)} accessibilityRole="button" accessibilityLabel={`${p.name}, ${price}`} style={({ pressed }) => [styles.product, { opacity: pressed ? 0.7 : 1 }]}>
                <View style={[styles.productPhoto, { backgroundColor: t.background }]}>
                  <Photo small url={p.imageUrl} style={StyleSheet.absoluteFill} />
                </View>
                <Text style={[styles.productName, { color: t.text }]} numberOfLines={1}>
                  {p.name}
                </Text>
                <Text style={[styles.productPrice, { color: deal?.priceMinor ? t.accent : t.text }]} numberOfLines={1}>
                  {price}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <View style={[styles.cover, { backgroundColor: t.background }]} pointerEvents="none">
          <Photo url={m.coverUrl ?? m.logoUrl} style={StyleSheet.absoluteFill} fallback={<RubroArt slug={categorySlug} size={72} />} />
        </View>
      )}
      {m.offer && (
        <View style={[styles.offer, { backgroundColor: t.accent }]} pointerEvents="none" aria-hidden>
          <Text style={[styles.offerText, { color: t.accentText }]}>{offerLabel(m.offer)}</Text>
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  card: { borderRadius: 20, padding: 14, gap: 14 },
  press: { borderRadius: 20 },
  head: { flexDirection: "row", alignItems: "center", gap: space.md },
  logo: { width: 52, height: 52, borderRadius: radius.pill, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  headText: { flex: 1, minWidth: 0, gap: 2 },
  nameRow: { flexDirection: "row", alignItems: "center" },
  nameBox: { flexShrink: 1 },
  name: { fontFamily: font.display, fontSize: 19, lineHeight: 22, fontWeight: "700", letterSpacing: -0.3 },
  mark: { marginVertical: -8 },
  info: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: space.md, rowGap: 2 },
  rating: { fontSize: 13, fontWeight: "700" },
  heart: { width: 36, height: 36, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  products: { flexDirection: "row", gap: space.sm },
  product: { flex: 1, minWidth: 0 },
  productPhoto: { height: 96, borderRadius: radius.md, overflow: "hidden" },
  productName: { fontSize: 13, lineHeight: 17, marginTop: 6 },
  productPrice: { fontSize: 14, lineHeight: 18, fontWeight: "700" },
  cover: { height: 142, borderRadius: radius.md, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  offer: { alignSelf: "flex-start", borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3, marginTop: -4 },
  offerText: { fontSize: 13, fontWeight: "700" },
});
