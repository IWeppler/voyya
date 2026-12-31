import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { Linking, Pressable, StyleSheet, View } from "react-native";

import { Icon } from "@/components/icon";
import { Text } from "@/components/text";
import { APP_QR } from "@/lib/app-qr";
import { BottomSheet } from "@/components/bottom-sheet";
import { androidAppUrl } from "@/lib/config";
import { isAndroidWeb as isAndroid, isAppleWeb as isApplePhone, phoneStore } from "@/lib/phone-store";
import { useDesktop } from "@/lib/screen-width";
import { kv } from "@/lib/storage";
import { font, radius, space, useTheme } from "@/lib/theme";

/**
 * Invitaciones a bajar la app desde la web (ADR 0137). El motivo es lo que la web no puede hacer: avisar
 * cómo va el pedido con la página cerrada. Aparecen recién cuando la app de ese teléfono está publicada.
 */
const COPY = {
  home: { title: "Tu pedido te avisa", text: "En la app, cuando lo aceptan y cuando sale." },
  order: { title: "No te quedes mirando la pantalla", text: "Bajá la app, ingresá con la misma cuenta y abrí este pedido: te avisamos en el celular cómo va." },
};

/** En una computadora, un QR; en un Android, el botón. */
export function GetAppCard({ place }: { place: "home" | "order" }) {
  const t = useTheme();
  const desktop = useDesktop();
  if (!phoneStore && (!desktop || isAndroid || isApplePhone || !androidAppUrl)) return null;
  const { title, text } = COPY[place];
  const row = place === "order";
  return (
    <View style={[styles.card, row ? styles.cardRow : styles.cardColumn, { backgroundColor: t.brandDeep }]}>
      <View style={[styles.copy, row && { flex: 1 }]}>
        <Text style={[styles.title, !row && styles.centered, { color: t.brandDeepText }]} numberOfLines={row ? 2 : 1}>{title}</Text>
        <Text style={[styles.text, !row && styles.centered, { color: t.brandDeepText }]}>{text}</Text>
        {!phoneStore && row && <Text style={[styles.hint, { color: t.brandDeepText }]}>Escaneá el código con tu celular.</Text>}
      </View>
      {phoneStore ? (
        <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(phoneStore!)} style={({ pressed }) => [styles.button, { backgroundColor: t.brand, opacity: pressed ? 0.8 : 1 }]}>
          <Text style={styles.buttonText}>Bajar la app</Text>
        </Pressable>
      ) : (
        <View style={[styles.qr, !row && styles.qrLarge]} role="img" aria-label="Código QR para bajar Voyya en el celular">
          <svg viewBox={`0 0 ${APP_QR.size} ${APP_QR.size}`} width="100%" height="100%" shapeRendering="crispEdges" aria-hidden>
            <path d={APP_QR.path} fill="#151515" />
          </svg>
        </View>
      )}
      {!phoneStore && !row && <Text style={[styles.hint, { color: t.brandDeepText }]}>Escaneá con tu celular</Text>}
    </View>
  );
}

const CLOSED_KEY = "pedilo.getApp.closedAt";
const INVITED_KEY = "pedilo.getApp.invitedAt";
/** Primero se ve la página; la invitación llega después de la entrada de marca. */
const INVITE_AFTER_MS = 2500;
const ASK_AGAIN_MS = 14 * 24 * 60 * 60 * 1000;

/**
 * En el navegador de un celular. La primera vez que abre el inicio, una hoja que se puede cerrar: nunca
 * tapa un link compartido ni obliga a instalar para pedir. Después queda la franja de arriba; cada una,
 * cerrada, no vuelve por dos semanas.
 */
export function GetAppBar() {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const [inviting, setInviting] = useState(false);
  useEffect(() => {
    if (!phoneStore) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const due = (at: string | null) => !at || Date.now() - Number(at) > ASK_AGAIN_MS;
    void Promise.all([kv.get(INVITED_KEY), kv.get(CLOSED_KEY)]).then(([invited, closed]) => {
      if (due(invited)) {
        timer = setTimeout(() => {
          setInviting(true);
          void kv.set(INVITED_KEY, String(Date.now()));
        }, INVITE_AFTER_MS);
      } else setOpen(due(closed));
    });
    return () => clearTimeout(timer);
  }, []);
  if (!phoneStore) return null;
  return (
    <>
    <BottomSheet visible={inviting} onClose={() => setInviting(false)}>
      <View style={styles.invite}>
        <Image source={require("../../assets/images/icon-small.webp")} style={styles.inviteLogo} aria-hidden />
        <Text style={[styles.inviteTitle, { color: t.text }]} accessibilityRole="header">Pedí desde la app de Voyya</Text>
        <Text style={[styles.inviteText, { color: t.muted }]}>Te avisa cuando aceptan tu pedido y cuando sale, aunque la tengas cerrada.</Text>
        <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(phoneStore!)} style={({ pressed }) => [styles.inviteButton, { backgroundColor: t.primary, opacity: pressed ? 0.85 : 1 }]}>
          <Text style={[styles.inviteButtonText, { color: t.primaryText }]}>{isAndroid ? "Bajarla en Google Play" : "Bajarla en el App Store"}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => setInviting(false)} style={({ pressed }) => [styles.inviteButton, { opacity: pressed ? 0.6 : 1 }]}>
          <Text style={[styles.inviteButtonText, { color: t.text }]}>Seguir en la web</Text>
        </Pressable>
      </View>
    </BottomSheet>
    {open && (
    <View style={[styles.bar, { backgroundColor: t.brandDeep }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Cerrar"
        hitSlop={8}
        onPress={() => {
          setOpen(false);
          void kv.set(CLOSED_KEY, String(Date.now()));
        }}
        style={styles.barClose}
      >
        <Icon name="close" size={18} color={t.brandDeepText} />
      </Pressable>
      <Image source={require("../../assets/images/icon-small.webp")} style={styles.barLogo} aria-hidden />
      <View style={{ flex: 1 }}>
        <Text style={[styles.barTitle, { color: t.brandDeepText }]}>Tu pedido te avisa</Text>
        <Text style={[styles.barText, { color: t.brandDeepText }]} numberOfLines={1}>Avisos de cada paso, en la app</Text>
      </View>
      <Pressable accessibilityRole="link" accessibilityLabel="Bajar la app" onPress={() => phoneStore && void Linking.openURL(phoneStore!)} style={({ pressed }) => [styles.barButton, { backgroundColor: t.brand, opacity: pressed ? 0.8 : 1 }]}>
        <Text style={styles.buttonText}>Bajar</Text>
      </Pressable>
    </View>
    )}
    </>
  );
}

const INK = "#0b2b2f";
const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, padding: space.lg, gap: space.md },
  cardColumn: { alignItems: "center" },
  centered: { textAlign: "center" },
  qrLarge: { width: 144, height: 144 },
  cardRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap" },
  copy: { gap: 4 },
  title: { fontFamily: font.display, fontSize: 18, lineHeight: 21, fontWeight: "800", letterSpacing: -0.3 },
  text: { fontSize: 13, lineHeight: 18 },
  hint: { fontSize: 12, fontWeight: "600" },
  qr: { width: 116, height: 116, padding: 10, borderRadius: radius.md, backgroundColor: "#ffffff" },
  button: { minHeight: 44, borderRadius: radius.pill, paddingHorizontal: space.lg, alignItems: "center", justifyContent: "center" },
  buttonText: { color: INK, fontSize: 14, fontWeight: "700" },
  invite: { alignItems: "center", gap: space.sm, paddingTop: space.sm },
  inviteLogo: { width: 64, height: 64, borderRadius: 16, marginBottom: space.sm },
  inviteTitle: { fontFamily: font.display, fontSize: 24, fontWeight: "800", letterSpacing: -0.4, textAlign: "center" },
  inviteText: { fontSize: 15, lineHeight: 21, textAlign: "center", maxWidth: 320, marginBottom: space.md },
  inviteButton: { alignSelf: "stretch", minHeight: 50, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  inviteButtonText: { fontSize: 16, fontWeight: "700" },
  bar: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingRight: space.md, paddingVertical: space.sm },
  barClose: { width: 40, height: 44, alignItems: "center", justifyContent: "center" },
  barLogo: { width: 36, height: 36, borderRadius: 9 },
  barTitle: { fontSize: 14, fontWeight: "700" },
  barText: { fontSize: 12 },
  barButton: { minHeight: 40, borderRadius: radius.pill, paddingHorizontal: space.lg, alignItems: "center", justifyContent: "center" },
});
