import { Children, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import { Text } from "@/components/text";
import { fittedRow, useDesktop } from "@/lib/screen-width";
import { space, useTheme } from "@/lib/theme";

export function CollectionToggle({ expanded, onToggle, color }: { expanded: boolean; onToggle: () => void; color?: string }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      hitSlop={10}
      onPress={onToggle}
      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
    >
      <Text style={{ color: color ?? t.brandInk, fontWeight: "700" }}>{expanded ? "Ver menos" : "Ver todo"}</Text>
    </Pressable>
  );
}

/** Conserva los mismos productos y acciones al pasar de la fila a la grilla. */
export function ProductCollection({ children, expanded }: { children: ReactNode; expanded: boolean }) {
  const count = Children.count(children);
  const desktop = useDesktop();
  if (count <= 2 || (count >= 4 && expanded)) return <View style={styles.grid}>{children}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={desktop && fittedRow.frame} contentContainerStyle={[styles.row, desktop && fittedRow.content]} decelerationRate="fast">
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: space.md, paddingHorizontal: space.lg },
  grid: { gap: space.md, paddingHorizontal: space.lg, flexDirection: "row", flexWrap: "wrap" },
});
