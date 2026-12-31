import type { CityMerchant } from "@pedilo/api-client";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import { Icon, type IconName } from "@/components/icon";
import { Photo } from "@/components/photo";
import { Text } from "@/components/text";
import { etaLabel } from "@/lib/merchant-labels";
import { fittedRow, useDesktop, useScreenWidth } from "@/lib/screen-width";
import { font, radius, space, useTheme } from "@/lib/theme";

/**
 * Fila de comercios del inicio (ADR 0073): «Comercios destacados» y «Abiertos ahora».
 * La portada manda; abajo el nombre y una sola línea con lo que hace distinta a la sección.
 */
export function MerchantShelf({
  title,
  lede,
  merchants,
  icon,
  note,
  onOpen,
  sponsored = false,
}: {
  title: string;
  lede?: string;
  merchants: CityMerchant[];
  icon: IconName;
  /** Lo que dice la sección de cada comercio, debajo del nombre. */
  note: (m: CityMerchant) => string | null;
  onOpen: (slug: string) => void;
  /** Lugar pago: cada tarjeta lleva «Publicidad», como los banners (ADR 0073). */
  sponsored?: boolean;
}) {
  const t = useTheme();
  if (merchants.length === 0) return null;
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: t.text }]} accessibilityRole="header">
          {title}
        </Text>
        {lede ? <Text style={[styles.lede, { color: t.muted }]}>{lede}</Text> : null}
      </View>
      <MerchantCards merchants={merchants} icon={icon} note={note} onOpen={onOpen} sponsored={sponsored} />
    </View>
  );
}

/** Las tarjetas solas: la portada manda; abajo el nombre y una línea. */
export function MerchantCards({
  merchants,
  icon,
  note,
  onOpen,
  sponsored = false,
}: {
  merchants: CityMerchant[];
  icon: IconName;
  note: (m: CityMerchant) => string | null;
  onOpen: (slug: string) => void;
  sponsored?: boolean;
}) {
  const t = useTheme();
  const screen = useScreenWidth();
  // En una computadora entran cuatro justas.
  const desktop = useDesktop();
  const width = desktop ? (screen - space.lg * 2 - space.md * 3) / 4 : CARD;
  return (
    <ScrollView scrollEnabled={merchants.length > 1} horizontal showsHorizontalScrollIndicator={false} style={desktop && fittedRow.frame} contentContainerStyle={[styles.row, desktop && fittedRow.content]} decelerationRate="fast">
      {merchants.map((m) => {
        const line = [note(m), m.openNow ? etaLabel(m) : null].filter(Boolean).join(", ");
        return (
          <Pressable
            key={m.id}
            onPress={() => onOpen(m.slug)}
            accessibilityRole="button"
            accessibilityLabel={`${sponsored ? "Publicidad: " : ""}${m.displayName}${line ? `. ${line}` : ""}`}
            style={({ pressed }) => [styles.card, { width, transform: [{ scale: pressed ? 0.98 : 1 }] }]}
          >
            <View style={[styles.cover, { width, backgroundColor: t.surface }]}>
              <Photo small url={m.coverUrl ?? m.logoUrl} style={StyleSheet.absoluteFill} fallback={<Icon name={icon} size={30} color={t.muted} />} />
              {sponsored && (
                <View style={styles.sponsored}>
                  <Text style={styles.sponsoredText}>Publicidad</Text>
                </View>
              )}
              {m.coverUrl && m.logoUrl && (
                <View style={[styles.logo, { backgroundColor: t.surface, borderColor: t.background }]}>
                  <Photo small url={m.logoUrl} style={StyleSheet.absoluteFill} />
                </View>
              )}
            </View>
            <Text style={[styles.name, { color: t.text }]} numberOfLines={2}>
              {m.displayName}
            </Text>
            {line ? (
              <Text style={[styles.note, { color: t.muted }]} numberOfLines={1}>
                {line}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const CARD = 196;

const styles = StyleSheet.create({
  sponsored: { position: "absolute", top: space.sm, left: space.sm, backgroundColor: "rgba(0,0,0,0.6)", borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  sponsoredText: { color: "#fff", fontSize: 11, fontWeight: "600" },
  section: { marginTop: space.xl, gap: space.md },
  header: { paddingHorizontal: space.lg, gap: 2 },
  title: { fontFamily: font.display, fontSize: 21, fontWeight: "700", letterSpacing: -0.3 },
  lede: { fontSize: 14 },
  row: { gap: space.md, paddingHorizontal: space.lg },
  card: { gap: 4 },
  cover: { aspectRatio: 7 / 4, borderRadius: radius.md, overflow: "hidden", alignItems: "center", justifyContent: "center", marginBottom: space.xs },
  logo: { position: "absolute", left: space.sm, bottom: space.sm, width: 36, height: 36, borderRadius: radius.pill, overflow: "hidden", borderWidth: 2 },
  name: { fontSize: 16, fontWeight: "700" },
  note: { fontSize: 13 },
});
