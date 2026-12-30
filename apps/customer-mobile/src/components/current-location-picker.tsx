import { useState } from "react";
import { Linking, Modal, Platform, Pressable, StyleSheet, View } from "react-native";

import type { LocationPickerProps } from "@/components/location-picker";
import { Text } from "@/components/text";
import { Button } from "@/components/ui";
import { precisePosition } from "@/lib/delivery-point";
import { font, radius, space, useTheme } from "@/lib/theme";

const web = Platform.OS === "web";

const ERRORS = {
  denied: web ? "No pudimos obtener tu ubicación desde el navegador." : "Voyya no tiene permiso para usar tu ubicación.",
  imprecise: "Tu ubicación llega poco precisa. Activá la ubicación exacta o acercate a una ventana y probá de nuevo.",
  unavailable: web ? "No pudimos obtener tu ubicación desde el navegador." : "No pudimos obtener tu ubicación. Revisá que el GPS esté prendido.",
};

/**
 * Marcar el punto de entrega sin mapa (web, o los mapas apagados: ADR 0131), con la ubicación de ahora.
 * Sirve si el cliente está en el lugar de entrega; si no, queda la dirección escrita.
 */
export function CurrentLocationPicker({ visible, onConfirm, onClose }: LocationPickerProps) {
  const t = useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<keyof typeof ERRORS | null>(null);

  const close = () => {
    // Mientras busca no se cierra: la respuesta marcaría un punto que el cliente ya descartó.
    if (busy) return;
    setError(null);
    onClose();
  };

  const locateMe = async () => {
    setBusy(true);
    setError(null);
    // En una computadora la ubicación nunca es tan precisa: ahí no se exige.
    const result = await precisePosition(web ? Infinity : undefined);
    setBusy(false);
    if (typeof result === "string") setError(result);
    else onConfirm(result);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: t.background }]}>
          <Text style={[styles.title, { color: t.text }]}>¿Estás en el lugar de entrega?</Text>
          <Text style={{ color: t.muted }}>
            {web
              ? "Usamos la ubicación de tu navegador para que el repartidor llegue justo a tu puerta. Para moverla en un mapa, usá la app."
              : "Usamos la ubicación de tu teléfono para que el repartidor llegue justo a tu puerta. Si estás en otro lado, marcala cuando llegues."}
          </Text>
          {error && <Text style={{ color: t.danger, fontWeight: "600" }}>{ERRORS[error]}</Text>}
          {!web && (error === "denied" || error === "imprecise") && (
            <Pressable accessibilityRole="button" onPress={() => void Linking.openSettings()} style={styles.settings}>
              <Text style={{ color: t.text, fontWeight: "700", textDecorationLine: "underline" }}>Activar la ubicación en los ajustes</Text>
            </Pressable>
          )}
          <Button label={busy ? "Buscando…" : "Usar mi ubicación actual"} disabled={busy} onPress={() => void locateMe()} />
          <Button label="Cancelar" variant="outline" disabled={busy} onPress={close} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", alignItems: "center", justifyContent: "center", padding: space.lg },
  card: { width: "100%", maxWidth: 420, borderRadius: radius.lg, padding: space.lg, gap: space.md },
  title: { fontFamily: font.display, fontSize: 20, fontWeight: "800" },
  settings: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
});
