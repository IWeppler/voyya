import { StyleSheet, View } from "react-native";

import { Text } from "@/components/text";
import type { ProductTicket } from "@/lib/product-offer";
import { font, space, useTheme } from "@/lib/theme";

const STUB = 128;
const NOTCH = 18;

/**
 * El talonario de la ficha (ADR 0140): de un lado si ya está aplicada y con qué condición, del otro el
 * descuento, separados por el troquel. No se toca: la oferta se descuenta sola.
 */
export function OfferTicket({ ticket }: { ticket: ProductTicket }) {
  const t = useTheme();
  return (
    <View accessible accessibilityLabel={[ticket.label, ticket.title, ticket.detail].filter(Boolean).join(". ")} style={[styles.ticket, { backgroundColor: t.surface }]}>
      <View style={styles.text}>
        <Text style={[styles.title, { color: t.text }]}>{ticket.title}</Text>
        {ticket.detail && <Text style={[styles.detail, { color: t.muted }]}>{ticket.detail}</Text>}
      </View>
      <View style={[styles.stub, { backgroundColor: t.accent }]}>
        <View style={styles.perforation}>
          {Array.from({ length: 12 }, (_, i) => (
            <View key={i} style={[styles.dash, { backgroundColor: t.background }]} />
          ))}
        </View>
        <Text style={[styles.label, { color: t.accentText }]} numberOfLines={2} maxFontSizeMultiplier={1.2}>
          {ticket.label}
        </Text>
      </View>
      <View style={[styles.notch, { top: -NOTCH / 2, backgroundColor: t.background }]} />
      <View style={[styles.notch, { bottom: -NOTCH / 2, backgroundColor: t.background }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  ticket: { flexDirection: "row", minHeight: 72, borderRadius: 14, overflow: "hidden", marginTop: space.sm },
  text: { flex: 1, minWidth: 0, justifyContent: "center", gap: 2, paddingHorizontal: 14, paddingVertical: space.sm },
  title: { fontSize: 15, lineHeight: 19, fontWeight: "700" },
  detail: { fontSize: 13, lineHeight: 17 },
  stub: { width: STUB, alignItems: "center", justifyContent: "center", paddingHorizontal: space.md, paddingVertical: space.sm },
  perforation: { position: "absolute", left: -1, top: 0, bottom: 0, width: 2, gap: 4, overflow: "hidden" },
  dash: { width: 2, height: 4 },
  label: { fontFamily: font.display, fontSize: 19, lineHeight: 21, fontWeight: "800", textAlign: "center", letterSpacing: -0.3 },
  notch: { position: "absolute", right: STUB - NOTCH / 2, width: NOTCH, height: NOTCH, borderRadius: NOTCH / 2 },
});
