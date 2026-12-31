import { Image } from "expo-image";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import { GetAppCard } from "@/components/get-app";
import { Text } from "@/components/text";
import { HOME_ASIDE_WIDTH } from "@/lib/screen-width";
import { radius, space, useTheme } from "@/lib/theme";

interface Choice {
  id: string;
  label: string;
  emoji: string;
  illustration?: number | undefined;
  selected: boolean;
  onPress: () => void;
}

/** Las categorías del inicio en una computadora: siempre a la vista, a la izquierda. */
export function HomeAside({ choices }: { choices: Choice[] }) {
  const t = useTheme();
  return (
    <ScrollView style={styles.aside} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View role="navigation" accessibilityLabel="Categorías" style={{ gap: 2 }}>
        {choices.map((c) => (
          <Pressable
            key={c.id}
            accessibilityRole="button"
            accessibilityLabel={c.label}
            accessibilityState={{ selected: c.selected }}
            onPress={c.onPress}
            style={({ pressed }) => [styles.item, { backgroundColor: c.selected ? t.surface : "transparent", opacity: pressed ? 0.7 : 1 }]}
          >
            {c.illustration ? <Image source={c.illustration} style={styles.art} contentFit="contain" aria-hidden /> : <Text style={styles.emoji} aria-hidden>{c.emoji}</Text>}
            <Text style={[styles.label, { color: c.selected ? t.text : t.muted, fontWeight: c.selected ? "700" : "500" }]} numberOfLines={1}>{c.label}</Text>
          </Pressable>
        ))}
      </View>
      <GetAppCard place="home" />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  aside: { width: HOME_ASIDE_WIDTH, flexGrow: 0, flexShrink: 0 },
  content: { paddingLeft: space.lg, paddingVertical: space.lg, gap: space.xl },
  item: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 52, borderRadius: radius.md, paddingHorizontal: space.sm },
  art: { width: 36, height: 36 },
  emoji: { width: 36, fontSize: 26, lineHeight: 34, textAlign: "center" },
  label: { flex: 1, fontSize: 15 },
});
