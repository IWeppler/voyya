import { ApiError, unwrap } from "@pedilo/api-client";
import { isAdult, maskBirthDate, parseBirthDate } from "@pedilo/domain";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Icon } from "@/components/icon";
import { Text, TextInput } from "@/components/text";
import { Button } from "@/components/ui";
import { useAccount } from "@/lib/account";
import { setDeviceBirthDate } from "@/lib/age";
import { api, useAge } from "@/lib/api";
import { font, radius, space, useTheme } from "@/lib/theme";

/**
 * Fecha de nacimiento (spec 001): se pide la primera vez que alguien quiere ver productos +18, nunca al
 * registrarse. Se carga una vez; por eso el botón repite la fecha que se va a guardar.
 */
export default function AgeScreen() {
  const t = useTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { registered } = useAccount();
  const age = useAge();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const close = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const date = parseBirthDate(text);

  const save = useMutation({
    mutationFn: async (birthDate: string) => {
      if (!registered) return setDeviceBirthDate(birthDate);
      const profile = await unwrap(api.PUT("/v1/customer/me/birth-date", { body: { birthDate } }));
      queryClient.setQueryData(["customer", "me"], profile);
    },
    // Si es menor, la pantalla se lo dice; si no, vuelve a lo que estaba mirando.
    onSuccess: (_data, birthDate) => {
      if (isAdult(birthDate)) close();
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 409) void queryClient.invalidateQueries({ queryKey: ["customer", "me"] });
      setError(
        err instanceof ApiError && err.status === 409
          ? "Ya habías cargado tu fecha de nacimiento. Si está mal, escribinos a soporte."
          : "No pudimos guardar tu fecha. Revisá tu conexión y probá de nuevo.",
      );
    },
  });

  const minor = age === "minor";
  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: t.background }]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <View style={styles.topBar}>
          <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" onPress={close} hitSlop={8} style={[styles.close, { backgroundColor: t.surface }]}>
            <Icon name="close" size={20} color={t.text} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={[styles.title, { color: t.text }]} accessibilityRole="header">
            {minor ? "Son solo para mayores de 18" : "¿Cuándo naciste?"}
          </Text>
          <Text style={[styles.subtitle, { color: t.muted }]}>
            {minor
              ? "Por tu fecha de nacimiento no podemos mostrarte estos productos. Si la cargaste mal, escribinos a soporte@voyya.ar."
              : "Hay productos que solo pueden ver y comprar mayores de 18, como las bebidas con alcohol. Al recibirlos te van a pedir el DNI."}
          </Text>
          {minor ? (
            <Button label="Entendido" onPress={close} />
          ) : (
            <>
              <TextInput
                value={text}
                onChangeText={(next) => {
                  setError(null);
                  setText(maskBirthDate(next));
                }}
                placeholder="DD/MM/AAAA"
                placeholderTextColor={t.muted}
                accessibilityLabel="Fecha de nacimiento: día, mes y año"
                keyboardType="number-pad"
                maxLength={10}
                autoFocus
                style={[styles.input, { backgroundColor: t.surface, color: t.text }]}
              />
              <Text style={{ color: t.muted, fontSize: 13 }}>Revisala bien: se carga una sola vez. El comercio y el repartidor no la ven.</Text>
              {(error || (text.length === 10 && !date)) && (
                <Text accessibilityLiveRegion="polite" style={{ color: t.danger, fontWeight: "600" }}>
                  {error ?? "Esa fecha no existe. Escribí día, mes y año."}
                </Text>
              )}
              <Button
                label={save.isPending ? "Guardando…" : date ? `Nací el ${text}` : "Guardar"}
                disabled={!date || save.isPending || age === "loading"}
                onPress={() => date && save.mutate(date)}
                style={{ marginTop: space.sm }}
              />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topBar: { flexDirection: "row", justifyContent: "flex-end", paddingHorizontal: space.lg, paddingTop: space.sm },
  close: { width: 38, height: 38, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  content: { padding: space.lg, gap: space.md, paddingBottom: space.xl },
  title: { fontFamily: font.display, fontSize: 32, lineHeight: 36, fontWeight: "800", letterSpacing: -0.6 },
  subtitle: { fontSize: 16, lineHeight: 23, marginBottom: space.sm, maxWidth: 420 },
  input: { borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: 14, fontSize: 22, letterSpacing: 1 },
});
