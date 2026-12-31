import type { ComponentType } from "react";
import { Switch, type SwitchProps } from "react-native";

import { useTheme } from "@/lib/theme";

/** La web usa otro nombre para la perilla prendida; sin esto la pinta de verde. */
type WebSwitchProps = SwitchProps & { activeThumbColor?: string };
const WebSwitch = Switch as ComponentType<WebSwitchProps>;

/**
 * Interruptor de un solo color: tinta prendido, gris apagado, con la vía en el mismo tono más suave.
 * Sin color de perilla, cada sistema pone el suyo y queda de dos colores.
 */
export function Toggle({ value, disabled, style, ...rest }: Omit<SwitchProps, "trackColor" | "thumbColor" | "ios_backgroundColor">) {
  const t = useTheme();
  return (
    <WebSwitch
      {...rest}
      value={value}
      disabled={disabled}
      trackColor={{ true: `${t.primary}80`, false: t.border }}
      thumbColor={value ? t.primary : t.muted}
      activeThumbColor={t.primary}
      ios_backgroundColor={t.border}
      style={[disabled && { opacity: 0.5 }, style]}
    />
  );
}
