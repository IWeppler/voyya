import type { HomeMoment } from "@pedilo/api-client";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import { AlcoholLegend } from "@/components/age-notice";
import { CollectionToggle, ProductCollection } from "@/components/product-collection";
import { DishCard } from "@/components/dish-card";
import { Photo } from "@/components/photo";
import { Text } from "@/components/text";
import { trackCampaign } from "@/lib/api";
import { rememberSource } from "@/lib/attribution";
import { type CityOffer, dealOf } from "@/lib/category-products";
import { font, radius, space, useTheme } from "@/lib/theme";

/**
 * La campaña viste el petróleo de la marca, de lado a lado. Es el único bloque de color lleno del
 * inicio: los días comunes no está, y por eso se nota cuando en el pueblo pasa algo.
 */
const CAMPAIGN = { background: "#003C3B", text: "#FFFFFF", muted: "#B5D6D1", chip: "#0F5150" } as const;

/**
 * Lo primero del inicio (ADR 0104, ADR 0107): la campaña de la ciudad o, los días comunes, la
 * colección de la hora («¿Qué almorzamos hoy?»). En una campaña, cada toque queda como origen del
 * pedido y cuenta en sus números.
 */
export function MomentSection({ moment, offers, dishWidth, openCount, cityName }: { moment: HomeMoment; /** Las de la ciudad: el precio tiene que ser el mismo que en el resto del inicio. */ offers: readonly CityOffer[]; dishWidth: number; openCount: number | null; cityName: string }) {
  const t = useTheme();
  const [expanded, setExpanded] = useState(false);
  const router = useRouter();
  const campaignId = moment.campaignId;
  const campaign = moment.kind === "CAMPAIGN";
  useEffect(() => {
    if (campaignId) trackCampaign(campaignId, "impression");
  }, [campaignId]);
  const touch = (merchantSlug: string) => {
    if (!campaignId) return;
    trackCampaign(campaignId, "click");
    rememberSource("CAMPAIGN", campaignId, merchantSlug);
  };
  if (moment.products.length === 0 && moment.merchants.length === 0 && !moment.imageUrl) return null;

  const ink = campaign ? { text: CAMPAIGN.text, muted: CAMPAIGN.muted } : { text: t.text, muted: t.muted };
  const lede = moment.subtitle ?? (campaign || openCount === null ? null : `${openCount} ${openCount === 1 ? "comercio abierto" : "comercios abiertos"} ahora en ${cityName}.`);

  return (
    <View style={[styles.section, campaign && styles.campaign, campaign && !moment.imageUrl && styles.campaignNoImage]}>
      {moment.imageUrl && <Photo url={moment.imageUrl} style={styles.image} />}
      <View style={styles.header}>
        <Text style={[styles.title, { color: ink.text }]} accessibilityRole="header">
          {moment.title}
        </Text>
        <View style={styles.summary}>
          {lede && <Text style={[styles.lede, { color: ink.muted }]}>{lede}</Text>}
          {moment.products.length >= 4 && <CollectionToggle expanded={expanded} onToggle={() => setExpanded(!expanded)} color={campaign ? ink.text : undefined} />}
        </View>
        {moment.sponsorName && <Text style={[styles.lede, { color: ink.muted }]}>Con {moment.sponsorName}</Text>}
        {moment.ageRestricted && <AlcoholLegend style={{ color: ink.muted }} />}
      </View>
      {moment.products.length > 0 && (
        <ProductCollection expanded={expanded}>
          {moment.products.map((p) => (
            <DishCard
              key={p.productId}
              expanded={expanded}
              width={dishWidth}
              name={p.name}
              imageUrl={p.imageUrl}
              priceMinor={p.fromPriceMinor}
              priceFrom={p.priceFrom}
              deal={dealOf(p, offers)}
              merchantName={p.merchant.name}
              open={p.merchant.openNow}
              {...(campaign && { ink })}
              onPress={() => {
                touch(p.merchant.slug);
                router.push({
                  pathname: "/product/[slug]/[productId]",
                  params: { slug: p.merchant.slug, productId: p.productId, then: "merchant", ...(campaignId && { campaign: campaignId }) },
                });
              }}
            />
          ))}
        </ProductCollection>
      )}
      {moment.merchants.length > 0 && (
        <ScrollView scrollEnabled={moment.merchants.length > 1} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.row, styles.merchants]}>
          {moment.merchants.map((m) => (
            <Pressable
              key={m.slug}
              onPress={() => {
                touch(m.slug);
                router.push({ pathname: "/merchant/[slug]", params: { slug: m.slug } });
              }}
              accessibilityRole="button"
              accessibilityLabel={`${m.name}, participa de ${moment.title}`}
              style={({ pressed }) => [styles.merchant, { backgroundColor: campaign ? CAMPAIGN.chip : t.surface, transform: [{ scale: pressed ? 0.97 : 1 }] }]}
            >
              <View style={[styles.logo, { backgroundColor: t.background }]}>
                <Photo small url={m.logoUrl ?? m.coverUrl} style={StyleSheet.absoluteFill} />
              </View>
              <Text style={[styles.merchantName, { color: ink.text }]} numberOfLines={1}>
                {m.name}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: space.xl, gap: space.md },
  campaign: { backgroundColor: CAMPAIGN.background, paddingBottom: space.xl },
  campaignNoImage: { paddingTop: space.xl },
  image: { width: "100%", aspectRatio: 2 },
  header: { paddingHorizontal: space.lg, gap: 4 },
  title: { fontFamily: font.display, fontSize: 26, lineHeight: 30, fontWeight: "800", letterSpacing: -0.6 },
  summary: { flexDirection: "row", alignItems: "baseline", gap: space.sm, justifyContent: "space-between" },
  lede: { flexShrink: 1, fontSize: 15, lineHeight: 20 },
  row: { gap: space.md, paddingHorizontal: space.lg },
  merchants: { gap: space.sm },
  merchant: { flexDirection: "row", alignItems: "center", gap: space.sm, borderRadius: radius.pill, paddingVertical: 6, paddingLeft: 6, paddingRight: space.md, maxWidth: 220 },
  logo: { width: 28, height: 28, borderRadius: radius.pill, overflow: "hidden" },
  merchantName: { fontSize: 14, fontWeight: "600", flexShrink: 1 },
});
