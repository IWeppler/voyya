import { unwrap } from "@pedilo/api-client";
import { mustUpdateApp } from "@pedilo/domain";
import { useQuery } from "@tanstack/react-query";
import * as Application from "expo-application";
import { type ReactNode, useEffect } from "react";
import { Linking, Platform, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Text } from "@/components/text";
import { Button } from "@/components/ui";
import { api } from "@/lib/api";
import { markLaunchReady } from "@/lib/launch";
import { font, space, useTheme } from "@/lib/theme";

/** Número de build de Android. En iPhone y web no se controla: tienen otra numeración. */
const BUILD = Platform.OS === "android" && !__DEV__ ? Application.nativeBuildVersion : null;
const STORE_URL = "https://play.google.com/store/apps/details?id=ar.voyya.customer";

/**
 * Actualización obligatoria (ADR 0114): si el admin fijó un build mínimo y este es más viejo, tapa la
 * app con un botón a la tienda. Si no se puede consultar, la app sigue andando.
 */
export function UpdateGate({ children }: { children: ReactNode }) {
  const t = useTheme();
  const versions = useQuery({
    queryKey: ["app-versions"],
    queryFn: () => unwrap(api.GET("/v1/public/app-versions")),
    enabled: BUILD !== null,
    refetchInterval: (q) => (mustUpdateApp(BUILD, q.state.data?.minCustomerBuild) ? 60_000 : 15 * 60_000),
  });
  const outdated = mustUpdateApp(BUILD, versions.data?.minCustomerBuild);
  const blocked = outdated;
  useEffect(() => {
    if (blocked) markLaunchReady();
  }, [blocked]);

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }} importantForAccessibility={blocked ? "no-hide-descendants" : "auto"}>
        {children}
      </View>
      {blocked && (
        <SafeAreaView accessibilityViewIsModal style={[StyleSheet.absoluteFill, styles.screen, { backgroundColor: t.background }]}>
          <Text style={[styles.title, { color: t.text }]} accessibilityRole="header">
            Actualizá Voyya
          </Text>
          <Text style={[styles.body, { color: t.muted }]}>Esta versión ya no funciona. Bajá la nueva para seguir pidiendo.</Text>
          <Button label="Actualizar" onPress={() => void Linking.openURL(STORE_URL)} />
        </SafeAreaView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { justifyContent: "center", gap: space.md, padding: space.xl },
  title: { fontFamily: font.display, fontSize: 24, fontWeight: "700", textAlign: "center" },
  body: { fontSize: 15, textAlign: "center" },
});
