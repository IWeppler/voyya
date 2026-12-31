import type { CityMerchant } from "@pedilo/api-client";
import { formatARSWhole } from "@pedilo/domain";
import { memo } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { HeartButton } from "@/components/heart-button";
import { Icon, type IconName } from "@/components/icon";
import { Photo } from "@/components/photo";
import { RubroArt } from "@/components/rubro-art";
import { Text } from "@/components/text";
import { Button } from "@/components/ui";
import { closedLabel, etaLabel, PRICE_LABEL } from "@/lib/merchant-labels";
import { font, radius, space, type Theme, useTheme } from "@/lib/theme";

/** Envío para la fila: «Gratis» o el precio, sin la palabra; el ícono dice de qué es. */
function deliveryText(m: CityMerchant): string | null {
  if (!m.acceptsDelivery) return null;
  return m.minDeliveryFeeMinor === 0 ? "Gratis" : formatARSWhole(m.minDeliveryFeeMinor ?? 0);
}

/** Una señal extra por comercio, la más útil para decidir: la demora pesa más que los sellos. */
function extraTag(m: CityMerchant): { label: string; tone: "warn" | "brand" | "plain" } | null {
  if (m.openNow && m.delayMinutes != null) return { label: "Con demora", tone: "warn" };
  if (m.scheduledOnly) return { label: "Por encargo", tone: "plain" };
  if (m.homemade) return { label: "Hecho en casa", tone: "brand" };
  return null;
}

/**
 * Fila de la lista de comercios: foto cuadrada, nombre con su calificación, rubro y precio, y una
 * línea con el tiempo y el envío. Sobre la foto va una sola señal: la oferta o, si no tiene, «Nuevo».
 * Memoizada: con cientos de filas, un cambio ajeno (la barra de búsqueda, una vista contada) no las
 * vuelve a dibujar. Por eso recibe funciones estables que reciben el comercio.
 */
export const MerchantRow = memo(function MerchantRow({
  merchant: m,
  categorySlug,
  categoryName,
  sponsored,
  favorite,
  favoritePending,
  onToggleFavorite,
  onOpen,
  boxed = false,
}: {
  /** Con marco, para la grilla de una computadora. */
  boxed?: boolean;
  merchant: CityMerchant;
  categorySlug: string | undefined;
  categoryName: string | undefined;
  /** Destacado pago (ADR 0073): lleva «Publicidad», como los banners. */
  sponsored: boolean;
  favorite: boolean;
  favoritePending: boolean;
  onToggleFavorite: (merchantId: string, favorite: boolean) => void;
  onOpen: (slug: string) => void;
}) {
  const t = useTheme();
  const delivery = deliveryText(m);
  const eta = etaLabel(m);
  const closed = m.openNow ? null : closedLabel(m);
  const extra = extraTag(m);
  const onPhoto = m.offer ? { label: m.offer.label, bg: t.accent, fg: t.accentText } : m.isNew ? { label: "Nuevo", bg: t.brandSoft, fg: t.brandInk } : null;
  const rating = m.rating ? `${m.rating.average.toLocaleString("es-AR", { minimumFractionDigits: 1 })}` : null;
  const kind = [categoryName, m.priceLevel ? PRICE_LABEL[m.priceLevel] : null].filter(Boolean).join("  ");
  return (
    <View style={[styles.merchant, boxed && [styles.boxed, { borderColor: t.border }]]}>
      <Pressable
        onPress={() => onOpen(m.slug)}
        accessibilityRole="button"
        accessibilityLabel={[
          m.displayName,
          sponsored ? "publicidad" : null,
          m.rating ? `${rating} estrellas` : null,
          m.isNew ? "nuevo en Voyya" : null,
          m.openNow && m.delayMinutes != null ? "con demora" : null,
          m.openNow ? eta ?? "abierto" : closed,
          delivery ? (m.minDeliveryFeeMinor === 0 ? "envío gratis" : `envío ${delivery}`) : null,
        ].filter(Boolean).join(", ")}
        style={({ pressed }) => [styles.merchantMain, { opacity: pressed ? 0.65 : 1 }]}
      >
        <View style={[styles.photo, { backgroundColor: t.surface }]}>
          <Photo
            small
            url={m.coverUrl ?? m.logoUrl}
            style={[StyleSheet.absoluteFill, { opacity: m.openNow ? 1 : 0.5 }]}
            fallback={<RubroArt slug={categorySlug} size={44} dim={!m.openNow} />}
          />
          {onPhoto && m.openNow && (
            <View style={[styles.photoTag, { backgroundColor: onPhoto.bg }]}>
              <Text style={[styles.tagText, { color: onPhoto.fg }]} numberOfLines={1}>{onPhoto.label}</Text>
            </View>
          )}
        </View>
        <View style={styles.body}>
          <View style={styles.top}>
            <Text style={[styles.name, { color: t.text }]} numberOfLines={1}>
              {m.displayName}
            </Text>
            {rating && (
              <Text style={[styles.rating, { color: t.text }]}>
                <Text style={{ color: t.accent }}>★</Text> {rating}
              </Text>
            )}
          </View>
          <View style={styles.kindRow}>
            {sponsored && (
              <View style={styles.adTag}>
                <Text style={styles.adText}>Publicidad</Text>
              </View>
            )}
            {kind.length > 0 && (
              <Text style={[styles.meta, { color: t.muted }]} numberOfLines={1}>
                {kind}
              </Text>
            )}
          </View>
          {closed ? (
            <Text style={[styles.closedText, { color: m.schedulingEnabled ? t.text : t.muted }]} numberOfLines={2}>
              {closed}
            </Text>
          ) : (
            <View style={styles.info}>
              {eta && <InfoBit icon="clock" label={eta} t={t} strong />}
              {delivery && <InfoBit icon="delivery" label={delivery} t={t} free={m.minDeliveryFeeMinor === 0} />}
              {m.acceptsPickup && !delivery && <InfoBit icon="pickup" label="Solo retiro" t={t} />}
            </View>
          )}
          {extra && (
            <View style={[styles.tag, { backgroundColor: extra.tone === "warn" ? t.accentSoft : extra.tone === "brand" ? t.brandSoft : t.surface }]}>
              <Text style={[styles.tagText, { color: extra.tone === "warn" ? t.accent : extra.tone === "brand" ? t.brandInk : t.text }]}>{extra.label}</Text>
            </View>
          )}
        </View>
      </Pressable>
      <HeartButton
        favorite={favorite}
        onPress={() => onToggleFavorite(m.id, !favorite)}
        disabled={favoritePending}
        label={favorite ? `Quitar ${m.displayName} de favoritos` : `Guardar ${m.displayName} en favoritos`}
        size={19}
        color={t.muted}
        activeColor={t.brandInk}
        hitSlop={10}
        style={[styles.favorite, { backgroundColor: favorite ? t.brandSoft : t.surface }]}
      />
    </View>
  );
});

/** Dato con ícono. El envío va sin la palabra: el ícono y el precio alcanzan, y el lector de pantalla lo dice completo. */
function InfoBit({ icon, label, t, strong, free }: { icon: IconName; label: string; t: Theme; strong?: boolean; free?: boolean }) {
  const color = free ? t.success : strong ? t.text : t.muted;
  return (
    <View style={styles.infoBit}>
      <Icon name={icon} size={icon === "delivery" ? 17 : 14} color={color} />
      <Text style={[styles.infoText, { color, fontWeight: strong || free ? "700" : "500" }]}>{label}</Text>
    </View>
  );
}

export function EmptyResults({ message, onClear }: { message: string; onClear?: () => void }) {
  const t = useTheme();
  return (
    <View style={styles.empty}>
      <Icon name="store" size={40} color={t.muted} />
      <Text style={{ color: t.muted, textAlign: "center" }}>{message}</Text>
      {onClear && <Button label="Ver todos" variant="outline" onPress={onClear} />}
    </View>
  );
}

const styles = StyleSheet.create({
  merchant: { flexDirection: "row", alignItems: "flex-start", gap: space.md, paddingVertical: space.md },
  boxed: { flex: 1, borderWidth: 1, borderRadius: radius.md, padding: space.md },
  merchantMain: { flex: 1, minWidth: 0, flexDirection: "row", gap: space.md },
  favorite: { width: 36, height: 36, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", marginTop: 2 },
  photo: { width: 88, height: 88, borderRadius: radius.md, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  photoTag: { position: "absolute", left: 6, bottom: 6, maxWidth: 76, borderRadius: radius.pill, paddingHorizontal: 7, paddingVertical: 2 },
  body: { flex: 1, minWidth: 0, gap: 3, paddingTop: 2 },
  top: { flexDirection: "row", alignItems: "center", gap: space.sm },
  name: { flex: 1, fontFamily: font.display, fontSize: 16, fontWeight: "700", letterSpacing: -0.2 },
  rating: { fontSize: 13, fontWeight: "700" },
  kindRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  meta: { flexShrink: 1, fontSize: 13 },
  adTag: { backgroundColor: "rgba(0,0,0,0.62)", borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1 },
  adText: { color: "#fff", fontSize: 11, fontWeight: "600" },
  info: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.md },
  infoBit: { flexDirection: "row", alignItems: "center", gap: 4 },
  infoText: { fontSize: 13 },
  closedText: { fontSize: 13, fontWeight: "600" },
  tag: { alignSelf: "flex-start", borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 2, marginTop: 2 },
  tagText: { fontSize: 12, fontWeight: "700" },
  empty: { width: "100%", alignItems: "center", gap: space.md, paddingVertical: space.xl * 2 },
});
