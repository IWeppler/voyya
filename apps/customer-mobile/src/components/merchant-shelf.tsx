import type { CityMerchant } from "@pedilo/api-client";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import { Icon, type IconName } from "@/components/icon";
import { Photo } from "@/components/photo";
import { Text } from "@/components/text";
import { etaLabel } from "@/lib/merchant-labels";
import { fittedRow, useDesktop, useScreenWidth } from "@/lib/screen-width";
import { font, radius, space, useTheme } from "@/lib/theme";

/**
 * Fila de comercios del inicio (ADR 0073, ADR 0140): «Populares», «Para conocer hoy» y, de madrugada,
 * «Abiertos ahora». La portada manda, con la foto de perfil encima; abajo el nombre y una sola línea.
 */
export function MerchantShelf({
  title,
  lede,
  merchants,
  icon,
  note,
  onOpen,
}: {
  title: string;
  lede?: string;
  merchants: CityMerchant[];
  icon: IconName;
  /** Lo que dice la sección de cada comercio, debajo del nombre. */
  note: (m: CityMerchant) => string | null;
  onOpen: (slug: string) => void;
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
      <MerchantCards merchants={merchants} icon={icon} note={note} onOpen={onOpen} />
    </View>
  );
}

function MerchantCards({
  merchants,
  icon,
  note,
  onOpen,
}: {
  merchants: CityMerchant[];
  icon: IconName;
  note: (m: CityMerchant) => string | null;
  onOpen: (slug: string) => void;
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
            accessibilityLabel={`${m.displayName}${line ? `. ${line}` : ""}`}
            style={({ pressed }) => [styles.card, { width, transform: [{ scale: pressed ? 0.98 : 1 }] }]}
          >
            <View style={[styles.cover, { width, backgroundColor: t.surface }]}>
              <Photo url={m.coverUrl ?? m.logoUrl} style={StyleSheet.absoluteFill} fallback={<Icon name={icon} size={30} color={t.muted} />} />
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

const CARD = 236;

const styles = StyleSheet.create({
  section: { marginTop: space.xl + space.sm, gap: space.md },
  header: { paddingHorizontal: space.lg, gap: 2 },
  title: { fontFamily: font.display, fontSize: 24, lineHeight: 28, fontWeight: "800", letterSpacing: -0.5 },
  lede: { fontSize: 14 },
  row: { gap: space.md, paddingHorizontal: space.lg },
  card: { gap: 4 },
  cover: { aspectRatio: 236 / 126, borderRadius: 16, overflow: "hidden", alignItems: "center", justifyContent: "center", marginBottom: space.xs },
  logo: { position: "absolute", left: 10, bottom: 10, width: 46, height: 46, borderRadius: radius.pill, overflow: "hidden", borderWidth: 2 },
  name: { fontSize: 16, fontWeight: "700" },
  note: { fontSize: 13 },
});
