import { Pressable, StyleSheet, View } from "react-native";

import { Icon, type IconName } from "@/components/icon";
import { Text } from "@/components/text";
import { font, radius, space, useTheme } from "@/lib/theme";

/** El mismo verde en claro y oscuro (ADR 0073): el efectivo se distingue de un vistazo. */
const CASH_GREEN = "#1f7a45";

/** La cuenta de Mercado Pago y la tarjeta son el mismo medio para la API: cambia qué formulario se abre. */
export type PayMethod = "WALLET" | "CARD" | "CASH" | "TRANSFER";

export interface PayOption {
  method: PayMethod;
  icon: IconName;
  label: string;
  detail: string;
}

/**
 * Cómo querés pagar (ADR 0071): una lista, con todos los medios a la vista. Va primero la tarjeta
 * (o la cuenta de Mercado Pago) y después lo que acepte el comercio.
 */
export function PaymentPicker({
  options,
  value,
  onChange,
}: {
  options: PayOption[];
  value: PayMethod;
  onChange: (method: PayMethod) => void;
}) {
  const t = useTheme();
  return (
    <View style={[styles.list, { borderColor: t.border }]} accessibilityRole="radiogroup" accessibilityLabel="Cómo querés pagar">
      {options.map((o, i) => {
        const selected = o.method === value;
        const mark = o.method === "CASH" ? CASH_GREEN : t.primary;
        return (
          <Pressable
            key={o.method}
            onPress={() => onChange(o.method)}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={`${o.label}. ${o.detail}`}
            style={({ pressed }) => [
              styles.row,
              i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border },
              (pressed || selected) && { backgroundColor: t.surface },
            ]}
          >
            <Icon name={o.icon} size={22} color={t.text} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: t.text }]}>{o.label}</Text>
              <Text style={[styles.detail, { color: t.muted }]}>{o.detail}</Text>
            </View>
            <View style={[styles.radio, { borderColor: selected ? mark : t.border }]}>
              {selected && <View style={[styles.radioDot, { backgroundColor: mark }]} />}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { borderWidth: 1, borderRadius: radius.lg, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md, minHeight: 64 },
  label: { fontFamily: font.display, fontSize: 16, fontWeight: "700" },
  detail: { fontSize: 13, lineHeight: 18 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
});
