import { unwrap } from "@pedilo/api-client";
import { type Vehicle, VEHICLE_LABELS } from "@pedilo/domain";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { KeyboardAvoidingView, ScrollView, StyleSheet, Switch, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ContactVoyya } from "@/components/contact-voyya";
import { Text } from "@/components/text";
import { Button, Card, Chip, Field, Loading } from "@/components/ui";
import { api, type Courier, useMe, useMyDeliveries } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useUsageSharing } from "@/lib/analytics";
import { privacyPolicyUrl, termsUrl } from "@/lib/config";
import { useOutbox } from "@/lib/outbox";
import { cleanPhoneInput, isValidPhone, toE164 } from "@/lib/phone";
import { font, space, useTheme } from "@/lib/theme";

/** Tus datos, tu pago mínimo, tu calificación y la cuenta. La plata está en «Ganancias» (ADR 0084). */
export default function ProfileScreen() {
  const t = useTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { email, signOut } = useAuth();
  const me = useMe();
  const usage = useUsageSharing();
  const ratings = useQuery({ queryKey: ["courier", "ratings"], queryFn: () => unwrap(api.GET("/v1/courier/ratings")) });
  const [minFee, setMinFee] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  const save = useMutation({
    mutationFn: (minFeeMinor: number) => unwrap(api.PATCH("/v1/courier/me", { body: { minFeeMinor } })),
    onSuccess: (data) => {
      queryClient.setQueryData<Courier | null>(["courier", "me"], (old) => (old ? { ...old, ...data } : old));
      setMinFee(null);
    },
  });

  if (!me.data) return <Loading />;
  const c = me.data;
  const minFeeValue = minFee ?? String(c.minFeeMinor / 100);
  const parsed = Math.round(Number(minFeeValue.replace(",", ".")) * 100);

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: t.background }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={[styles.title, { color: t.text }]}>Perfil</Text>
        <Card>
          <Text style={[styles.name, { color: t.text }]}>{c.displayName}</Text>
          {!editing && (
          <View>
            {[VEHICLE_LABELS[c.vehicle], c.phone, ...(email ? [email] : [])].map((line) => (
              <Text key={line} style={{ color: t.muted, fontSize: 16, lineHeight: 23 }}>
                {line}
              </Text>
            ))}
          </View>
          )}
          {editing ? (
            <EditData courier={c} onClose={() => setEditing(false)} />
          ) : (
            <Button label="Cambiar celular o vehículo" variant="outline" onPress={() => setEditing(true)} />
          )}
        </Card>

        <Card>
          <Field
            label="Pago mínimo por envío ($)"
            value={minFeeValue}
            onChangeText={setMinFee}
            keyboardType="decimal-pad"
          />
          <Text style={{ color: t.muted, fontSize: 13 }}>No vas a ver ofertas que paguen menos que esto.</Text>
          {minFee !== null && (
            <Button
              label={save.isPending ? "Guardando…" : "Guardar"}
              disabled={save.isPending || !Number.isSafeInteger(parsed) || parsed < 0}
              onPress={() => save.mutate(parsed)}
            />
          )}
          {save.isError && <Text style={{ color: t.danger }}>No pudimos guardar. Revisá tu conexión.</Text>}
        </Card>

        {/* Comercios que te sumaron a su equipo (ADR 0052). Una API anterior no manda el campo. */}
        {(c.teams ?? []).length > 0 && (
          <Card>
            <Text style={{ color: t.text, fontWeight: "700" }}>Sos repartidor de {c.teams.map((m) => m.name).join(", ")}</Text>
            <Text style={{ color: t.muted, fontSize: 13 }}>
              Sus pedidos te llegan primero: durante 90 segundos nadie más los ve. Si no los tomás, siguen para todos.
            </Text>
          </Card>
        )}

        {ratings.data && ratings.data.count > 0 && (
          <>
            <Text style={[styles.section, { color: t.text }]}>Tu calificación</Text>
            <Card>
              {ratings.data.summary ? (
                <Text style={{ color: t.text }}>
                  <Text style={{ fontSize: 28, fontWeight: "800" }}>{ratings.data.summary.average.toLocaleString("es-AR")}</Text> de 5, con{" "}
                  {ratings.data.summary.count} calificaciones de clientes y comercios
                </Text>
              ) : (
                <Text style={{ color: t.muted }}>
                  Te calificaron {ratings.data.count} {ratings.data.count === 1 ? "vez" : "veces"}. El promedio aparece con 5, para que no se sepa quién calificó.
                </Text>
              )}
              {ratings.data.comments.slice(0, 5).map((c, i) => (
                <Text key={i} style={{ color: t.text, fontSize: 14 }}>
                  <Text style={{ color: t.accent }}>{"★".repeat(c.stars)}</Text> «{c.comment}»
                </Text>
              ))}
            </Card>
          </>
        )}

        <Card>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: t.text, fontWeight: "700" }}>Compartir datos de uso</Text>
              <Text style={{ color: t.muted, fontSize: 13 }}>Nos ayuda a mejorar la app. Sin tu nombre, teléfono, direcciones ni ubicación GPS.</Text>
            </View>
            <Switch value={usage.sharing} disabled={!usage.preference.data || usage.save.isPending}
              onValueChange={(value) => usage.save.mutate(value)} accessibilityLabel="Compartir datos de uso"
              trackColor={{ true: t.accent, false: t.border }} />
          </View>
          {(usage.save.isError || usage.preference.isError) && <Text style={{ color: t.danger }}>No pudimos guardar o cargar tu preferencia. Revisá tu conexión.</Text>}
        </Card>
        <Button label="Términos de uso" variant="outline" onPress={() => void WebBrowser.openBrowserAsync(termsUrl)} />
        {privacyPolicyUrl && (
          <Button label="Política de privacidad" variant="outline" onPress={() => void WebBrowser.openBrowserAsync(privacyPolicyUrl!)} />
        )}
        <ContactVoyya subject="Consulta de un repartidor" />
        <SignOut onSignOut={signOut} />
        <Button label="Eliminar mi cuenta" variant="outline" onPress={() => router.push("/delete-account")} />
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function EditData({ courier: c, onClose }: { courier: Courier; onClose: () => void }) {
  const t = useTheme();
  const queryClient = useQueryClient();
  const [phone, setPhone] = useState(() => cleanPhoneInput(c.phone));
  const [vehicle, setVehicle] = useState<Vehicle>(c.vehicle);
  const save = useMutation({
    mutationFn: () => unwrap(api.PATCH("/v1/courier/me", { body: { phone: toE164(phone), vehicle } })),
    onSuccess: (data) => {
      queryClient.setQueryData<Courier | null>(["courier", "me"], (old) => (old ? { ...old, ...data } : old));
      onClose();
    },
  });
  return (
    <View style={{ gap: space.md }}>
      <Field
        label="Celular"
        prefix="+54"
        value={phone}
        onChangeText={(v) => setPhone(cleanPhoneInput(v))}
        keyboardType="number-pad"
        maxLength={13}
        hint="Código de área y número, todo junto: sin 0 ni 15."
      />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
        {(Object.keys(VEHICLE_LABELS) as Vehicle[]).map((v) => (
          <Chip key={v} label={VEHICLE_LABELS[v]} selected={vehicle === v} onPress={() => setVehicle(v)} />
        ))}
      </View>
      <Button label={save.isPending ? "Guardando…" : "Guardar"} disabled={save.isPending || !isValidPhone(phone)} onPress={() => save.mutate()} />
      <Button label="Cancelar" variant="outline" disabled={save.isPending} onPress={onClose} />
      {save.isError && <Text style={{ color: t.danger }}>No pudimos guardar. Revisá tu conexión.</Text>}
    </View>
  );
}

/** Con un envío en curso o cambios sin mandar, primero dice qué pasa si sale (ADR 0126). */
function SignOut({ onSignOut }: { onSignOut: () => Promise<void> }) {
  const t = useTheme();
  const carrying = useMyDeliveries("active").data?.length ?? 0;
  const unsent = useOutbox().pending.length;
  const [asking, setAsking] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const leave = () => {
    setLeaving(true);
    void onSignOut().catch(() => setLeaving(false));
  };
  if (!asking || carrying + unsent === 0) {
    return (
      <Button
        label={leaving ? "Cerrando…" : "Cerrar sesión"}
        variant="outline"
        disabled={leaving}
        onPress={() => (carrying + unsent > 0 ? setAsking(true) : leave())}
      />
    );
  }
  return (
    <Card>
      <View accessibilityLiveRegion="polite" style={{ gap: space.sm }}>
        <Text style={{ color: t.text, fontWeight: "700" }}>¿Cerrar sesión igual?</Text>
        {carrying > 0 && <Text style={{ color: t.text }}>Tenés un envío en curso: el cliente deja de ver por dónde vas.</Text>}
        {unsent > 0 && <Text style={{ color: t.text }}>Hay cambios sin enviar. Se mandan recién cuando vuelvas a entrar en este celular.</Text>}
      </View>
      <Button label="Seguir en la app" onPress={() => setAsking(false)} disabled={leaving} />
      <Button label={leaving ? "Cerrando…" : "Cerrar sesión"} variant="outline" onPress={leave} disabled={leaving} />
    </Card>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.md },
  title: { fontFamily: font.display, fontSize: 28, fontWeight: "800", letterSpacing: -0.4 },
  name: { fontSize: 20, fontWeight: "800" },
  section: { fontSize: 18, fontWeight: "800", marginTop: space.sm },
  row: { flexDirection: "row", gap: space.sm, justifyContent: "space-between" },
});
