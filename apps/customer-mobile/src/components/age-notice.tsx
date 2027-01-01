import { unwrap } from "@pedilo/api-client";
import { ALCOHOL_LEGEND } from "@pedilo/domain";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useEffect } from "react";
import { Pressable, StyleSheet, type TextStyle, View, type ViewStyle } from "react-native";

import { Text } from "@/components/text";
import { setDeviceBirthDate, useDeviceBirthDate } from "@/lib/age";
import { api, useAge, useCustomerProfile } from "@/lib/api";
import { radius, space, useTheme } from "@/lib/theme";

/** «Hay productos para mayores» con el botón para indicar la edad. Solo si todavía no la indicó: a un menor no le dice nada. */
export function AgeNotice({ text, style }: { text: string; style?: ViewStyle }) {
  const t = useTheme();
  const router = useRouter();
  if (useAge() !== "unknown") return null;
  return (
    <View style={[styles.notice, { backgroundColor: t.surface }, style]}>
      <Text style={[styles.text, { color: t.text }]}>{text}</Text>
      <Pressable accessibilityRole="button" onPress={() => router.push("/age")} hitSlop={10} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
        <Text style={[styles.action, { color: t.accent }]}>Indicar mi edad</Text>
      </Pressable>
    </View>
  );
}

/** La leyenda de toda promoción de alcohol: la pone la app, no el comercio. */
export function AlcoholLegend({ style }: { style?: TextStyle }) {
  const t = useTheme();
  return <Text style={[styles.legend, { color: t.muted }, style]}>{ALCOHOL_LEGEND}</Text>;
}

/** La fecha que cargó sin cuenta pasa a la cuenta al ingresar. Si la cuenta ya tiene una, vale esa. */
export function AgeSync() {
  const queryClient = useQueryClient();
  const device = useDeviceBirthDate();
  const birthDate = useCustomerProfile(true).data?.birthDate;
  useEffect(() => {
    if (!device || birthDate === undefined) return;
    if (birthDate) return void setDeviceBirthDate(null);
    unwrap(api.PUT("/v1/customer/me/birth-date", { body: { birthDate: device } }))
      .then(async (profile) => {
        queryClient.setQueryData(["customer", "me"], profile);
        await setDeviceBirthDate(null);
      })
      // Sin señal queda en el celular; si la cuenta ya tenía otra, se trae y la próxima vuelta borra esta.
      .catch(() => queryClient.invalidateQueries({ queryKey: ["customer", "me"] }));
  }, [device, birthDate, queryClient]);
  return null;
}

const styles = StyleSheet.create({
  notice: { flexDirection: "row", alignItems: "center", gap: space.md, borderRadius: radius.md, padding: space.md, marginHorizontal: space.lg, marginTop: space.md },
  text: { flex: 1, fontSize: 14, lineHeight: 19 },
  action: { fontSize: 14, fontWeight: "700" },
  legend: { fontSize: 11, lineHeight: 14 },
});
