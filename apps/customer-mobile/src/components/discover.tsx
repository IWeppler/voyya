import type { CityMerchant } from "@pedilo/api-client";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import { CollectionToggle, ProductCollection } from "@/components/product-collection";
import { DishCard } from "@/components/dish-card";
import { MerchantCards } from "@/components/merchant-shelf";
import { Text } from "@/components/text";
import { font, radius, space, useTheme } from "@/lib/theme";

interface DiscoverProduct {
  productId: string;
  name: string;
  imageUrl: string | null;
  fromPriceMinor: number;
  merchant: { slug: string; name: string; openNow: boolean };
}

export type DiscoverTab =
  | { id: string; label: string; products: DiscoverProduct[] }
  | { id: string; label: string; merchants: CityMerchant[]; note: (m: CityMerchant) => string | null };

/**
 * «Descubrí Tostado» (ADR 0107): lo más pedido, lo hecho en casa, los nuevos y el envío gratis en un
 * solo lugar. Antes eran cinco filas una abajo de la otra, con los mismos comercios repetidos. Las
 * pestañas sin contenido no llegan acá.
 */
export function Discover({
  cityName,
  tabs,
  dishWidth,
  onOpenMerchant,
  onOpenProduct,
}: {
  cityName: string;
  tabs: DiscoverTab[];
  dishWidth: number;
  onOpenMerchant: (slug: string) => void;
  onOpenProduct: (slug: string, productId: string) => void;
}) {
  const t = useTheme();
  const [selected, setSelected] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const tab = tabs.find((x) => x.id === selected) ?? tabs[0];
  if (!tab) return null;
  return (
    <View style={styles.section}>
      <View style={styles.heading}>
        <Text style={[styles.title, { color: t.text }]} accessibilityRole="header">
          {tabs.length === 1 ? tab.label : `Descubrí ${cityName}`}
        </Text>
        {"products" in tab && tab.products.length >= 4 && <CollectionToggle expanded={expanded} onToggle={() => setExpanded(!expanded)} />}
      </View>
      {tabs.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs} accessibilityRole="tablist">
          {tabs.map((x) => {
            const on = x.id === tab.id;
            return (
              <Pressable
                key={x.id}
                onPress={() => { setSelected(x.id); setExpanded(false); }}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={({ pressed }) => [styles.tab, { backgroundColor: on ? t.primary : t.surface, opacity: pressed ? 0.8 : 1 }]}
              >
                <Text style={[styles.tabText, { color: on ? t.primaryText : t.text }]}>{x.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
      {/* Alto fijo al de los platos: cambiar de pestaña no mueve lo de abajo. La clave vuelve la fila al principio. */}
      <View style={tabs.length > 1 && { minHeight: Math.round(dishWidth * 0.8) + 68 }}>
        {"products" in tab ? (
          <ProductCollection key={tab.id} expanded={expanded}>
            {tab.products.map((p) => (
              <DishCard
                key={p.productId}
                expanded={expanded}
                width={dishWidth}
                name={p.name}
                imageUrl={p.imageUrl}
                priceMinor={p.fromPriceMinor}
                merchantName={p.merchant.name}
                open={p.merchant.openNow}
                onPress={() => onOpenProduct(p.merchant.slug, p.productId)}
              />
            ))}
          </ProductCollection>
        ) : (
          <MerchantCards key={tab.id} merchants={tab.merchants} icon="store" note={tab.note} onOpen={onOpenMerchant} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: space.xl, gap: space.md },
  heading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space.lg, gap: space.sm },
  title: { flexShrink: 1, fontFamily: font.display, fontSize: 21, fontWeight: "700", letterSpacing: -0.3 },
  tabs: { gap: space.sm, paddingHorizontal: space.lg },
  tab: { borderRadius: radius.pill, paddingHorizontal: space.md, minHeight: 44, justifyContent: "center" },
  tabText: { fontSize: 14, fontWeight: "600" },
});
