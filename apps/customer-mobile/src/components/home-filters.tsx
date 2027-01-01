import { Image } from "expo-image";
import { Pressable, StyleSheet, View } from "react-native";

import { BottomSheet } from "@/components/bottom-sheet";
import { Icon, type IconName } from "@/components/icon";
import { Text } from "@/components/text";
import { font, radius, space, useColorSchemeName, useTheme } from "@/lib/theme";

/** Piezas de control del inicio: título de sección, categorías, chips de filtro y hoja de opciones. */

export function SectionHeader({ title }: { title: string }) {
  const t = useTheme();
  return (
    <Text style={[styles.sectionTitle, { color: t.text }]} accessibilityRole="header">
      {title}
    </Text>
  );
}

/**
 * Fondo del círculo de las ilustraciones (ADR 0073): crema cálido en claro, en vez del gris que las
 * apagaba; en oscuro, un marrón medio para que los colores no se pierdan sobre el fondo.
 */
const PILL_BG = { light: "#FFF1E2", dark: "#3A3129" } as const;

/** Categoría del inicio con su ilustración y el nombre debajo. */
export function FoodTypePill({
  width,
  label,
  emoji,
  illustration,
  selected,
  onPress,
}: {
  width: number;
  label: string;
  emoji: string;
  illustration?: number;
  selected: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  const scheme = useColorSchemeName();
  const diameter = Math.round(width * 0.85);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      style={({ pressed }) => [styles.pill, { width, opacity: pressed ? 0.7 : 1 }]}
    >
      <View style={[styles.pillIcon, { width: diameter, height: diameter, backgroundColor: selected ? t.brandSoft : scheme === "dark" ? PILL_BG.dark : PILL_BG.light, borderColor: selected ? t.brand : "transparent" }]}>
        {illustration ? (
          <Image source={illustration} style={styles.pillIllustration} contentFit="contain" aria-hidden />
        ) : (
          <Text style={{ fontSize: Math.round(diameter * 0.46), lineHeight: Math.round(diameter * 0.56) }} aria-hidden>
            {emoji}
          </Text>
        )}
      </View>
      <Text style={[styles.pillText, { color: selected ? t.text : t.muted, fontWeight: selected ? "700" : "500" }]} numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Chip de la fila de orden y filtros: alterna, o abre opciones (con la flecha). */
export function FilterChip({
  label,
  icon,
  selected,
  dropdown,
  onPress,
}: {
  label: string;
  icon?: IconName;
  selected?: boolean;
  dropdown?: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  const fg = selected ? t.primaryText : t.text;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: Boolean(selected) }}
      accessibilityLabel={dropdown ? `${label}. Cambiar` : label}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: selected ? t.primary : t.background, borderColor: selected ? t.primary : t.border, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      {icon && <Icon name={icon} size={16} color={fg} />}
      <Text style={[styles.chipText, { color: fg }]}>{label}</Text>
      {dropdown && <Icon name="chevronDown" size={16} color={fg} />}
    </Pressable>
  );
}

/** Hoja de opciones desde abajo (orden, tipo de local, precio). Elegir cierra. */
export function OptionSheet({
  visible,
  title,
  options,
  selected,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title: string;
  options: { id: string | null; label: string; hint?: string }[];
  selected: string | null;
  onSelect: (id: string | null) => void;
  onClose: () => void;
}) {
  const t = useTheme();
  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <Text style={[styles.sheetTitle, { color: t.text }]} accessibilityRole="header">
        {title}
      </Text>
      {options.map((o) => {
        const isSelected = o.id === selected;
        return (
          <Pressable
            key={o.id ?? "all"}
            accessibilityRole="radio"
            accessibilityState={{ checked: isSelected }}
            onPress={() => {
              onSelect(o.id);
              onClose();
            }}
            style={({ pressed }) => [styles.option, { opacity: pressed ? 0.6 : 1 }]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.optionLabel, { color: t.text, fontWeight: isSelected ? "700" : "500" }]}>{o.label}</Text>
              {o.hint && <Text style={[styles.hint, { color: t.muted }]}>{o.hint}</Text>}
            </View>
            <View style={[styles.radio, { borderColor: isSelected ? t.primary : t.border }]}>
              {isSelected && <View style={[styles.radioDot, { backgroundColor: t.primary }]} />}
            </View>
          </Pressable>
        );
      })}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  sectionTitle: {
    fontFamily: font.display,
    fontSize: 24,
    lineHeight: 28,
    fontWeight: "800",
    letterSpacing: -0.5,
    paddingHorizontal: space.lg,
    marginTop: space.xl + space.sm,
    marginBottom: space.md,
  },
  pill: { alignItems: "center", gap: 4 },
  pillIcon: { borderRadius: radius.pill, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  pillIllustration: { width: "88%", height: "88%" },
  pillText: { alignSelf: "stretch", fontSize: 12, lineHeight: 15, textAlign: "center" },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: space.md, minHeight: 44 },
  chipText: { fontSize: 14, fontWeight: "600" },
  sheetTitle: { fontFamily: font.display, fontSize: 20, fontWeight: "700", marginBottom: space.sm },
  option: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.md },
  optionLabel: { fontSize: 16 },
  hint: { fontSize: 13 },
  radio: { width: 22, height: 22, borderRadius: radius.pill, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  radioDot: { width: 10, height: 10, borderRadius: radius.pill },
});
