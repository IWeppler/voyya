import type { PublicProduct } from "@pedilo/api-client";
import { formatARSWhole } from "@pedilo/domain";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { Icon, type IconName } from "@/components/icon";
import { Photo } from "@/components/photo";
import { type Offer, productPrices } from "@/components/product-tile";
import { Text } from "@/components/text";
import { Badge } from "@/components/ui";
import { type CartLine, useCart } from "@/lib/cart";
import { MAX_QUANTITY } from "@/lib/cart-lines";
import { font, radius, space, useTheme } from "@/lib/theme";

/**
 * Producto en la grilla de una computadora: foto chica, datos y un botón grande. Ya en el pedido, el
 * botón muestra cuántos hay y permite sumar o restar sin salir de la carta.
 */
export function ProductBox({
  product: p,
  offers,
  icon,
  inCart,
  onPress,
  onAdd,
}: {
  product: PublicProduct;
  offers: (Offer & { label: string; minSubtotalMinor: number })[];
  icon: IconName;
  /** La línea de este producto sin opciones, si está en el pedido. */
  inCart: CartLine | undefined;
  onPress: () => void;
  onAdd: () => boolean;
}) {
  const t = useTheme();
  const { setQuantity, remove } = useCart();
  const [hovered, setHovered] = useState(false);
  const { base, offer, prefix } = productPrices(p, offers);
  const conditional = offer === null ? offers.find((o) => !o.productIds || o.productIds.includes(p.id)) : undefined;
  const price = `${prefix}${formatARSWhole(offer ?? base)}`;
  return (
    // Los botones van encima de la tarjeta y no adentro: un botón dentro de otro no es válido.
    <View style={styles.box}>
      <Pressable
        onPress={onPress}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        accessibilityRole="button"
        accessibilityLabel={`${p.name}, ${price}${p.available ? "" : ", sin stock"}`}
        style={({ pressed }) => [styles.card, { borderColor: hovered ? t.muted : t.border, opacity: pressed ? 0.7 : p.available ? 1 : 0.55 }]}
      >
        <View style={[styles.photo, { backgroundColor: t.surface }]}>
          <Photo small url={p.imageUrl} style={StyleSheet.absoluteFill} fallback={<Icon name={icon} size={28} color={t.muted} />} />
        </View>
        <View style={styles.body}>
          <Text style={[styles.name, { color: t.text }]} numberOfLines={p.description ? 1 : 2}>{p.name}</Text>
          {p.description && <Text style={[styles.meta, { color: t.muted }]} numberOfLines={2}>{p.description}</Text>}
          <View style={[styles.footer, inCart && styles.footerInCart]}>
            <Text style={[styles.price, { color: offer !== null ? t.accent : t.text }]}>{price}</Text>
            {offer !== null && <Text style={[styles.meta, { color: t.muted, textDecorationLine: "line-through" }]}>{formatARSWhole(base)}</Text>}
            {conditional && (
              <Text style={[styles.meta, { color: t.accent, fontWeight: "700" }]} numberOfLines={1}>
                {conditional.label}
                {conditional.minSubtotalMinor > 0 ? ` desde ${formatARSWhole(conditional.minSubtotalMinor)}` : ""}
              </Text>
            )}
            {p.ageRestricted && <Badge label="+18" />}
            {!p.available && <Badge label="Sin stock" tone="danger" />}
          </View>
        </View>
      </Pressable>
      {p.available && (
        <View style={[styles.actions, { backgroundColor: inCart ? t.primary : "transparent" }]}>
          {inCart && (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={inCart.quantity === 1 ? `Quitar ${p.name}` : `Restar ${p.name}`}
                onPress={() => (inCart.quantity === 1 ? remove(inCart.key) : setQuantity(inCart.key, inCart.quantity - 1))}
                style={({ pressed }) => [styles.button, { opacity: pressed ? 0.6 : 1 }]}
              >
                <Icon name={inCart.quantity === 1 ? "trash" : "remove"} size={inCart.quantity === 1 ? 19 : 22} color={t.primaryText} />
              </Pressable>
              <Text style={[styles.quantity, { color: t.primaryText }]} accessibilityLabel={`${inCart.quantity} en tu pedido`}>{inCart.quantity}</Text>
            </>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Agregar ${p.name}`}
            onPress={() => (inCart ? setQuantity(inCart.key, Math.min(MAX_QUANTITY, inCart.quantity + 1)) : onAdd())}
            style={({ pressed }) => [styles.button, { backgroundColor: t.primary, transform: [{ scale: pressed ? 0.95 : 1 }] }]}
          >
            <Icon name="add" size={24} color={t.primaryText} />
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1 },
  card: { flex: 1, flexDirection: "row", gap: space.md, borderWidth: 1, borderRadius: radius.md, padding: space.sm, minHeight: 116 },
  photo: { width: 88, height: 88, borderRadius: radius.md - 4, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  body: { flex: 1, minWidth: 0, gap: 2, paddingTop: 2 },
  name: { fontSize: 15, fontWeight: "600" },
  meta: { fontSize: 13, lineHeight: 17 },
  // Deja libre la esquina del botón.
  footer: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: space.sm, marginTop: "auto", minHeight: 30, paddingRight: 52 },
  footerInCart: { paddingRight: 120 },
  price: { fontFamily: font.display, fontSize: 16, fontWeight: "700" },
  actions: { position: "absolute", right: space.sm, bottom: space.sm, flexDirection: "row", alignItems: "center", borderRadius: radius.pill },
  button: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  quantity: { minWidth: 20, textAlign: "center", fontSize: 16, fontWeight: "700" },
});
