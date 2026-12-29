import { DeliveryStatus, directionsUrl, type Vehicle } from "@pedilo/domain";
import { useEffect, useState } from "react";
import { Linking, StyleSheet, View } from "react-native";

import { Text } from "@/components/text";
import { Button } from "@/components/ui";
import { type Delivery, useMyDeliveries } from "@/lib/api";
import { kv } from "@/lib/storage";
import { font, radius, space, useTheme } from "@/lib/theme";

const KEY = "pedilo.courier.returned";
/** Pasado un día ya no se recuerda: o lo devolvió, o lo arregló con el comercio. */
const REMIND_MS = 24 * 60 * 60 * 1000;

/** No se pudo entregar: el pedido sigue en sus manos y hay que llevarlo al comercio (ADR 0126). */
export function ReturnDelivery({ delivery: d, vehicle, onReturned }: { delivery: Delivery; vehicle: Vehicle; onReturned?: () => void }) {
  const t = useTheme();
  const { name, address, phone } = d.pickup;
  return (
    <View style={[styles.card, { borderColor: t.text }]}>
      <Text style={[styles.title, { color: t.text }]} accessibilityRole="header">
        Devolvé el pedido {d.reference}
      </Text>
      <Text style={[styles.body, { color: t.text }]}>
        Llevalo a {name}, {address}. Si no podés ir ahora, avisale al comercio.
      </Text>
      <Button
        label="Cómo llegar"
        onPress={() => void Linking.openURL(directionsUrl({ address, city: d.city ?? null, point: d.pickup.location ?? null, vehicle }))}
      />
      {phone && <Button label="Llamar al comercio" variant="outline" onPress={() => void Linking.openURL(`tel:${phone.replace(/[^\d+]/g, "")}`)} />}
      {onReturned && <Button label="Ya lo devolví" variant="outline" onPress={onReturned} />}
    </View>
  );
}

/** Los que no se pudieron entregar en el último día, hasta que toque «Ya lo devolví». */
export function PendingReturns({ vehicle }: { vehicle: Vehicle }) {
  const done = useMyDeliveries("done");
  const [returned, setReturned] = useState<string[] | null>(null);
  const [openedAt] = useState(() => Date.now());
  useEffect(() => {
    void kv
      .get(KEY)
      .then((raw) => setReturned(raw ? (JSON.parse(raw) as string[]) : []))
      .catch(() => setReturned([]));
  }, []);
  if (!returned) return null;
  const list = (done.data ?? []).filter(
    (d) => d.status === DeliveryStatus.DELIVERY_FAILED && !returned.includes(d.id) && new Date(d.updatedAt).getTime() > openedAt - REMIND_MS,
  );
  return list.map((d) => (
    <ReturnDelivery
      key={d.id}
      delivery={d}
      vehicle={vehicle}
      onReturned={() => {
        const next = [...returned, d.id].slice(-50);
        setReturned(next);
        void kv.set(KEY, JSON.stringify(next)).catch(() => undefined);
      }}
    />
  ));
}

const styles = StyleSheet.create({
  card: { gap: space.md, borderWidth: 2, borderRadius: radius.md, padding: space.lg },
  title: { fontFamily: font.display, fontSize: 22, lineHeight: 26, fontWeight: "800" },
  body: { fontSize: 17, lineHeight: 23 },
});
