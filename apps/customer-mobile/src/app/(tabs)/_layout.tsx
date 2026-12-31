import { Tabs, useRouter } from "expo-router";
import { Platform } from "react-native";

import { Icon } from "@/components/icon";
import { screenLayout } from "@/components/screen-column";
import { useCart } from "@/lib/cart";
import { useDesktop } from "@/lib/screen-width";
import { useTheme } from "@/lib/theme";

/**
 * Barra de pestañas: Inicio, Pedidos, Carrito y Cuenta.
 * «Carrito» no es una pestaña real: abre la pantalla del carrito encima (así el pedido
 * se arma y se confirma sin la barra de abajo).
 */
export default function TabsLayout() {
  const t = useTheme();
  const router = useRouter();
  const { itemCount } = useCart();
  const desktop = useDesktop();

  return (
    <Tabs
      screenLayout={screenLayout}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.primary,
        tabBarInactiveTintColor: t.muted,
        // En una computadora el menú va arriba (`WebTopBar`). En la web no hay márgenes del sistema y el texto quedaba cortado abajo.
        tabBarStyle: { backgroundColor: t.background, borderTopColor: t.border, elevation: 0, ...(Platform.OS === "web" && { height: 60, paddingBottom: 6 }), ...(desktop && { display: "none" }) },
        ...(Platform.OS === "web" && { tabBarLabelPosition: "below-icon" as const }),
        tabBarLabelStyle: { fontSize: 11, fontFamily: "HankenGrotesk_600SemiBold" },
        sceneStyle: { backgroundColor: t.background },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: "Inicio", tabBarIcon: ({ color }) => <Icon name="home" color={color} /> }}
      />
      <Tabs.Screen
        name="orders"
        options={{ title: "Pedidos", tabBarIcon: ({ color }) => <Icon name="orders" color={color} /> }}
      />
      <Tabs.Screen
        name="bag"
        options={{
          title: "Carrito",
          tabBarIcon: ({ color }) => <Icon name="cart" color={color} />,
          tabBarBadge: itemCount > 0 ? itemCount : undefined,
          tabBarBadgeStyle: { backgroundColor: t.accent, color: t.accentText, fontSize: 11 },
        }}
        listeners={{
          tabPress: (e) => {
            e.preventDefault();
            router.push("/cart");
          },
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: "Cuenta", tabBarIcon: ({ color }) => <Icon name="person" color={color} /> }}
      />
    </Tabs>
  );
}
