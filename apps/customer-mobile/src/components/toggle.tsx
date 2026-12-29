import { Switch, type SwitchProps } from "react-native";

import { useTheme } from "@/lib/theme";

/**
 * Interruptor de un solo color: tinta prendido, gris apagado. Sin `thumbColor`, Android pinta la
 * perilla con el color del sistema y queda de dos colores.
 */
export function Toggle({ value, disabled, style, ...rest }: Omit<SwitchProps, "trackColor" | "thumbColor" | "ios_backgroundColor">) {
  const t = useTheme();
  return (
    <Switch
      {...rest}
      value={value}
      disabled={disabled}
      trackColor={{ true: t.primary, false: t.border }}
      thumbColor={value ? t.primaryText : t.muted}
      ios_backgroundColor={t.border}
      style={[disabled && { opacity: 0.5 }, style]}
    />
  );
}
