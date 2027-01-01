import type { LatLng } from "@pedilo/domain";
import { useEffect, useState } from "react";
import { ActivityIndicator, Modal, Pressable, StyleSheet, View } from "react-native";

import { CurrentLocationPicker } from "@/components/current-location-picker";
import { Icon } from "@/components/icon";
import type { LocationPickerProps } from "@/components/location-picker";
import { MapPin } from "@/components/map-pin";
import { Text } from "@/components/text";
import { Button } from "@/components/ui";
import { WebMap, type WebMapView } from "@/components/web-map.web";
import { CITY } from "@/lib/city";
import { precisePosition } from "@/lib/delivery-point";
import { findAddress } from "@/lib/places";
import { useDesktop } from "@/lib/screen-width";
import { font, radius, space, useTheme } from "@/lib/theme";

/** Se distingue una casa de la de al lado. */
const HOUSE_ZOOM = 18;
/** Más lejos que esto el pin no marca una puerta: no se puede confirmar. */
const CONFIRM_ZOOM = 16;
const CITY_ZOOM = 14;
/** Argentina entera, si no se sabe ni la ciudad. */
const COUNTRY: WebMapView = { center: { lat: -36, lng: -64 }, zoom: 4 };

/** El punto de entrega en el navegador: el pin queda fijo y se mueve el mapa, como en la app (ADR 0023). */
export function LocationPicker(props: LocationPickerProps) {
  const [failed, setFailed] = useState(false);
  if (failed) return <CurrentLocationPicker {...props} />;
  // Se monta al abrir: cada vez arranca de cero.
  return props.visible ? <MapPicker {...props} onFail={() => setFailed(true)} /> : null;
}

function MapPicker({ addressQuery, initial, fallback, nearby, hint, onConfirm, onClose, onFail }: LocationPickerProps & { onFail: () => void }) {
  const t = useTheme();
  const desktop = useDesktop();
  const line = addressQuery.split(",")[0]!.trim();
  /** Adónde llevar el mapa. `now` es lo que se ve, que cambia al moverlo. */
  const [view, setView] = useState<WebMapView | null>(initial && { center: initial, zoom: HOUSE_ZOOM });
  const [now, setNow] = useState<WebMapView | null>(view);
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const show = (center: LatLng, zoom: number) => {
    setView({ center, zoom });
    setNow({ center, zoom });
  };

  useEffect(() => {
    if (initial) return;
    let cancelled = false;
    void (async () => {
      const found = await findAddress(line, CITY.slug);
      const near = found ? null : (fallback ?? (await nearby?.()) ?? null);
      if (cancelled) return;
      if (found) {
        show(found, HOUSE_ZOOM);
        if (!found.exact) setNotice("Encontramos la calle, pero no la altura. Mové el mapa hasta tu puerta.");
      } else {
        show(near ?? COUNTRY.center, near ? CITY_ZOOM : COUNTRY.zoom);
        setNotice("No encontramos la dirección. Mové y acercá el mapa hasta tu casa.");
      }
    })();
    return () => {
      cancelled = true;
    };
    // Solo al abrir: después manda lo que el cliente mueve.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const goToMe = async () => {
    setLocating(true);
    // En una computadora la ubicación nunca es tan precisa: se ve en el mapa y se corrige.
    const me = await precisePosition(Infinity);
    setLocating(false);
    if (typeof me === "string") return setNotice("No pudimos obtener tu ubicación desde el navegador.");
    setNotice(null);
    show(me, HOUSE_ZOOM);
  };

  const tooFar = now !== null && now.zoom < CONFIRM_ZOOM;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.backdrop, desktop && styles.backdropDesktop]}>
        <View style={[styles.card, desktop && styles.cardDesktop, { backgroundColor: t.background }]}>
          <View style={[styles.map, { backgroundColor: t.surface }]}>
            {view ? (
              <>
                <WebMap view={view} onMove={setNow} onFail={onFail} />
                <MapPin onLight />
              </>
            ) : (
              <View style={styles.loading}>
                <ActivityIndicator color={t.primary} />
                <Text style={{ color: t.muted }}>Buscando la dirección…</Text>
              </View>
            )}
            <View style={styles.top} pointerEvents="box-none">
              <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" onPress={onClose} hitSlop={8} style={[styles.round, { backgroundColor: t.background }]}>
                <Icon name="close" size={20} color={t.text} />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Ir a mi ubicación" disabled={locating} onPress={() => void goToMe()} hitSlop={8} style={[styles.round, { backgroundColor: t.background }]}>
                {locating ? <ActivityIndicator color={t.primary} /> : <Icon name="location" size={20} color={t.text} />}
              </Pressable>
            </View>
          </View>
          <View style={styles.sheet}>
            <Text style={[styles.title, { color: t.text }]} accessibilityRole="header">¿Dónde te lo dejamos?</Text>
            <Text style={{ color: t.muted }}>{hint ?? `Mové el mapa hasta que el pin quede en tu puerta${line ? ` (${line})` : ""}.`}</Text>
            {notice && <Text style={{ color: t.danger, fontWeight: "600" }}>{notice}</Text>}
            <Button label={tooFar ? "Acercá el mapa a tu puerta" : "Confirmar ubicación"} disabled={!now || tooFar} onPress={() => now && onConfirm(now.center)} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)" },
  backdropDesktop: { alignItems: "center", justifyContent: "center", padding: space.lg },
  card: { flex: 1, width: "100%", overflow: "hidden" },
  cardDesktop: { flex: 0, flexBasis: "auto", height: "100%", maxHeight: 680, maxWidth: 720, borderRadius: radius.lg },
  map: { flex: 1, overflow: "hidden" },
  loading: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.sm },
  top: { position: "absolute", top: 0, left: 0, right: 0, flexDirection: "row", justifyContent: "space-between", padding: space.lg },
  round: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", boxShadow: "0 2px 6px rgba(0,0,0,0.2)" },
  sheet: { padding: space.lg, gap: space.sm },
  title: { fontFamily: font.display, fontSize: 20, fontWeight: "800" },
});
