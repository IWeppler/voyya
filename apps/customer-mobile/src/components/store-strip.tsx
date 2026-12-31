import type { CityMerchant } from "@pedilo/api-client";
import { Pressable, StyleSheet, View } from "react-native";

import { Photo } from "@/components/photo";
import { RubroArt } from "@/components/rubro-art";
import { Text } from "@/components/text";
import { etaLabel } from "@/lib/merchant-labels";
import { useScreenWidth } from "@/lib/screen-width";
import { font, radius, space, useTheme } from "@/lib/theme";

const ITEM = 104;

/** Los comercios abiertos en un renglón, para entrar directo al que ya se conoce. Solo en una computadora. */
export function StoreStrip({ merchants, slugOf, onOpen, onSeeAll }: { merchants: CityMerchant[]; slugOf: (m: CityMerchant) => string | undefined; onOpen: (slug: string) => void; onSeeAll: () => void }) {
  const t = useTheme();
  const width = useScreenWidth() - space.lg * 2;
  if (merchants.length < 3) return null;
  const fit = Math.floor((width + space.md) / (ITEM + space.md));
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: t.text }]} accessibilityRole="header">Abiertos ahora</Text>
        <Pressable accessibilityRole="button" onPress={onSeeAll} hitSlop={12} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
          <Text style={[styles.all, { color: t.brandInk }]}>Ver todos</Text>
        </Pressable>
      </View>
      <View style={styles.row}>
        {merchants.slice(0, fit).map((m) => {
          const eta = etaLabel(m);
          return (
            <Pressable
              key={m.id}
              accessibilityRole="button"
              accessibilityLabel={[m.displayName, m.offer?.label, eta].filter(Boolean).join(", ")}
              onPress={() => onOpen(m.slug)}
              style={({ pressed }) => [styles.item, { opacity: pressed ? 0.7 : 1 }]}
            >
              <View style={[styles.logo, { backgroundColor: t.surface }]}>
                <Photo small url={m.logoUrl ?? m.coverUrl} style={StyleSheet.absoluteFill} fallback={<RubroArt slug={slugOf(m)} size={40} />} />
              </View>
              <Text style={[styles.name, { color: t.text }]} numberOfLines={1}>{m.displayName}</Text>
              <Text style={[styles.note, { color: m.offer ? t.accent : t.muted, fontWeight: m.offer ? "700" : "400" }]} numberOfLines={1}>{m.offer?.label ?? eta ?? ""}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: space.lg, gap: space.md },
  header: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", paddingHorizontal: space.lg },
  title: { fontFamily: font.display, fontSize: 21, fontWeight: "700", letterSpacing: -0.3 },
  all: { fontSize: 14, fontWeight: "700" },
  row: { flexDirection: "row", gap: space.md, paddingHorizontal: space.lg },
  item: { width: ITEM, alignItems: "center" },
  logo: { width: 76, height: 76, borderRadius: radius.lg, overflow: "hidden", alignItems: "center", justifyContent: "center", marginBottom: space.sm },
  name: { fontSize: 14, fontWeight: "600", maxWidth: ITEM },
  note: { fontSize: 13, maxWidth: ITEM },
});
