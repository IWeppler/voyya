import { Image } from "expo-image";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import { DishCard } from "@/components/dish-card";
import { foodTypeEmoji, foodTypeIllustration } from "@/components/icon";
import { Photo } from "@/components/photo";
import { CollectionToggle, ProductCollection } from "@/components/product-collection";
import { Bone } from "@/components/skeleton";
import { Text } from "@/components/text";
import type { CategoryProduct, IndexedProduct } from "@/lib/category-products";
import { useDesktop } from "@/lib/screen-width";
import { font, radius, space, useColorSchemeName, useTheme } from "@/lib/theme";

/** Piezas de una categoría del inicio (ADR 0138): título, subcategorías con foto y productos. */

export function CategoryHeader({ title, summary, loading }: { title: string; summary: string | null; loading: boolean }) {
  const t = useTheme();
  const desktop = useDesktop();
  return (
    <View style={styles.header}>
      <Text style={[styles.title, desktop && styles.titleDesktop, { color: t.text }]} accessibilityRole="header">{title}</Text>
      {summary && <Text style={[styles.summary, { color: t.muted }]}>{summary}</Text>}
      {!summary && loading && <Bone width={190} height={14} style={styles.summaryBone} />}
    </View>
  );
}

export interface TypeTile {
  id: string | null;
  slug?: string;
  label: string;
  photo?: string | undefined;
  illustration?: number | undefined;
  selected: boolean;
  onPress: () => void;
}

/** La foto es de un plato que se vende hoy; sin ninguna, la ilustración o el emoji del tipo. */
export function TypeTiles({ label, tiles }: { label: string; tiles: TypeTile[] }) {
  const t = useTheme();
  const desktop = useDesktop();
  const dark = useColorSchemeName() === "dark";
  const width = desktop ? 124 : 96;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tiles} accessibilityLabel={label}>
      {tiles.map((c) => {
        const illustration = c.illustration ?? foodTypeIllustration(c.slug);
        return (
          <Pressable
            key={c.id ?? "all"}
            accessibilityRole="button"
            accessibilityLabel={c.label}
            accessibilityState={{ selected: c.selected }}
            onPress={c.onPress}
            style={({ pressed }) => [{ width, gap: 6, transform: [{ scale: pressed ? 0.97 : 1 }] }]}
          >
            {/* El borde va separado de la foto para que se note sobre cualquier color. */}
            <View style={[styles.ring, { borderColor: c.selected ? t.brand : "transparent" }]}>
              <View style={[styles.tilePhoto, { height: Math.round(width * 0.72), backgroundColor: dark ? "#3A3129" : "#FFF1E2" }]}>
                {c.photo ? (
                  <Photo small url={c.photo} style={StyleSheet.absoluteFill} />
                ) : illustration ? (
                  <Image source={illustration} style={styles.tileArt} contentFit="contain" aria-hidden />
                ) : (
                  <Text style={styles.tileEmoji} aria-hidden>{foodTypeEmoji(c.slug)}</Text>
                )}
              </View>
            </View>
            <Text style={[styles.tileLabel, { color: c.selected ? t.text : t.muted, fontWeight: c.selected ? "700" : "600" }]} numberOfLines={2}>{c.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** El lugar de las subcategorías mientras llegan los productos, para que los comercios no salten hacia abajo. */
export function TypeTilesSkeleton() {
  const width = useDesktop() ? 124 : 96;
  return (
    <View style={[styles.tiles, styles.bones]} accessibilityLabel="Cargando subcategorías" accessible>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <View key={i} style={{ width, gap: 6, alignItems: "center" }}>
          <Bone width={width - 8} height={Math.round(width * 0.72)} style={styles.tileBone} />
          <Bone width="60%" height={12} style={styles.labelBone} />
        </View>
      ))}
    </View>
  );
}

/** El lugar de la fila «En oferta», con las mismas medidas que sus tarjetas. */
export function ProductSectionSkeleton({ dishWidth }: { dishWidth: number }) {
  return (
    <View style={styles.section} accessibilityLabel="Cargando ofertas" accessible>
      <View style={styles.sectionHead}>
        <Bone width={110} height={26} />
      </View>
      <View style={[styles.productBones, styles.bones]}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <View key={i} style={{ width: dishWidth, gap: space.sm }}>
            <Bone height={Math.round(dishWidth * 0.8)} style={{ borderRadius: radius.lg }} />
            <Bone width="75%" height={16} />
            <Bone width="45%" height={16} />
            <Bone width="60%" height={12} />
          </View>
        ))}
      </View>
    </View>
  );
}

export function ProductSection<P extends IndexedProduct>({ title, products, dishWidth, onOpen }: { title: string; products: CategoryProduct<P>[]; dishWidth: number; onOpen: (slug: string, productId: string) => void }) {
  const t = useTheme();
  const [expanded, setExpanded] = useState(false);
  if (products.length === 0) return null;
  // En fila alcanzan unos pocos; el resto se dibuja al pedir «Ver todo».
  const shown = expanded ? products : products.slice(0, 12);
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text style={[styles.sectionTitle, { color: t.text }]} accessibilityRole="header">{title}</Text>
        {products.length >= 4 && <CollectionToggle expanded={expanded} onToggle={() => setExpanded((v) => !v)} />}
      </View>
      <ProductCollection expanded={expanded}>
        {shown.map((p) => (
          <DishCard
            key={p.productId}
            width={dishWidth}
            expanded={expanded}
            name={p.name}
            imageUrl={p.imageUrl}
            priceMinor={p.fromPriceMinor}
            priceFrom={p.priceFrom}
            deal={p.deal}
            merchantName={p.merchant.name}
            open={p.merchant.openNow}
            onPress={() => onOpen(p.merchant.slug, p.productId)}
          />
        ))}
      </ProductCollection>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: space.lg, marginTop: space.lg, gap: 2 },
  title: { fontFamily: font.display, fontSize: 28, lineHeight: 32, fontWeight: "800", letterSpacing: -0.6 },
  titleDesktop: { fontSize: 36, lineHeight: 40, letterSpacing: -1 },
  summary: { fontSize: 15 },
  tiles: { gap: space.sm, paddingHorizontal: space.lg - 4, paddingTop: space.md },
  ring: { borderWidth: 2, borderRadius: radius.md + 4, padding: 2 },
  tilePhoto: { borderRadius: radius.md, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  tileArt: { width: "76%", height: "88%" },
  tileEmoji: { fontSize: 34, lineHeight: 42 },
  tileLabel: { fontSize: 13, lineHeight: 16, textAlign: "center" },
  bones: { flexDirection: "row", overflow: "hidden" },
  tileBone: { borderRadius: radius.md, marginTop: 4, marginBottom: 4 },
  // Casi siempre hay un nombre de dos renglones.
  labelBone: { marginTop: 2, marginBottom: 18 },
  summaryBone: { marginTop: 3, marginBottom: 3 },
  productBones: { gap: space.md, paddingHorizontal: space.lg },
  section: { marginTop: space.xl, gap: space.md },
  sectionHead: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", paddingHorizontal: space.lg },
  sectionTitle: { fontFamily: font.display, fontSize: 21, fontWeight: "700", letterSpacing: -0.3 },
});
