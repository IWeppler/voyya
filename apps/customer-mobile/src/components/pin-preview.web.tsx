import type { LatLng } from "@pedilo/domain";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { MapPin } from "@/components/map-pin";
import { PinRow } from "@/components/pin-row";
import { Text } from "@/components/text";
import { WebMap } from "@/components/web-map.web";
import { radius, space, useTheme } from "@/lib/theme";

/** El punto de entrega ya marcado, en un mapa quieto. Tocarlo abre el selector. Si el mapa no carga, una fila. */
export function PinPreview({ pin, onPress }: { pin: LatLng; onPress: () => void }) {
  const t = useTheme();
  const [failed, setFailed] = useState(false);
  const view = useMemo(() => ({ center: { lat: pin.lat, lng: pin.lng }, zoom: 17 }), [pin.lat, pin.lng]);
  if (failed) return <PinRow onPress={onPress} />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Punto de entrega marcado en el mapa. Tocá para corregirlo"
      onPress={onPress}
      style={({ pressed }) => [styles.wrap, { backgroundColor: t.surface, opacity: pressed ? 0.85 : 1 }]}
    >
      <View pointerEvents="none" style={styles.map}>
        <WebMap view={view} onFail={() => setFailed(true)} />
        <MapPin scale={0.8} onLight />
      </View>
      <View style={styles.caption}>
        <Text style={{ fontSize: 14, fontWeight: "600", color: t.text }}>Punto de entrega</Text>
        <Text style={{ fontSize: 14, fontWeight: "700", textDecorationLine: "underline", color: t.text }}>Corregir</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: radius.md, overflow: "hidden" },
  map: { height: 150 },
  caption: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space.md, paddingVertical: space.sm },
});
