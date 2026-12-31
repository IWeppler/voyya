import type { ReactElement } from "react";
import { Platform, StyleSheet, View } from "react-native";

import { routeWidth } from "@/lib/screen-width";
import { useTheme } from "@/lib/theme";

function ScreenColumn({ children, route }: { children: ReactElement; route: { name: string } }) {
  const t = useTheme();
  return (
    <View style={[styles.page, { backgroundColor: t.background }]}>
      <View style={[styles.column, { maxWidth: routeWidth(route.name) }]}>{children}</View>
    </View>
  );
}

/** En la web, cada pantalla va centrada con su ancho (ADR 0137). En la app no agrega nada. */
export const screenLayout =
  Platform.OS === "web" ? (props: { children: ReactElement; route: { name: string } }) => <ScreenColumn route={props.route}>{props.children}</ScreenColumn> : undefined;

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: "center" },
  column: { flex: 1, width: "100%" },
});
