import { Linking, View } from "react-native";

import { Text } from "@/components/text";
import { Button } from "@/components/ui";
import { supportEmail } from "@/lib/config";
import { space, useTheme } from "@/lib/theme";

/**
 * Cómo hablar con Voyya (ADR 0084): abre un email. La dirección se puede copiar: no todos tienen una app de email.
 */
export function ContactVoyya({ subject, variant = "outline" }: { subject: string; variant?: "primary" | "outline" }) {
  const t = useTheme();
  return (
    <View style={{ gap: space.sm }}>
      <Button
        label="Escribir a Voyya"
        variant={variant}
        onPress={() => void Linking.openURL(`mailto:${supportEmail}?subject=${encodeURIComponent(subject)}`).catch(() => undefined)}
      />
      <Text selectable style={{ color: t.muted, fontSize: 14, textAlign: "center" }}>
        {supportEmail}
      </Text>
    </View>
  );
}
