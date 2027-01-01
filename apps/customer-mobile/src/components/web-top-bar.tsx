import { addressTitle, formatARSWhole, isOrderFinal } from "@pedilo/domain";
import { Image } from "expo-image";
import { usePathname, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";

import { Icon, type IconName } from "@/components/icon";
import { Text, TextInput } from "@/components/text";
import { useAccount } from "@/lib/account";
import { useDeliveryAddress } from "@/lib/addresses";
import { useAccountOrders } from "@/lib/api";
import { useCart } from "@/lib/cart";
import { CITY } from "@/lib/city";
import { setHomeSearch, useHomeSearch } from "@/lib/home-search";
import { PAGE_WIDTH } from "@/lib/screen-width";
import { font, radius, space, useTheme } from "@/lib/theme";
import { useCartTotal } from "@/lib/use-cart-total";

/**
 * El menú de la web en una computadora (ADR 0137): reemplaza a la barra de abajo y al encabezado del
 * inicio. Siempre a la vista, con el buscador, que sirve desde cualquier página, y el carrito con su total.
 */
export function WebTopBar() {
  const t = useTheme();
  const router = useRouter();
  const path = usePathname();
  const { registered, checking } = useAccount();
  const { selected: address } = useDeliveryAddress();
  const { itemCount } = useCart();
  const totalMinor = useCartTotal();
  const active = (useAccountOrders(registered).data ?? []).filter((o) => !isOrderFinal(o.status)).length;
  // `navigate` y no `push`: ir y venir por el menú no apila pantallas.
  const go = (to: string) => router.navigate(to as never);
  const search = useHomeSearch();
  const [focused, setFocused] = useState(false);
  const goHome = () => {
    setHomeSearch({ query: "", open: false });
    go("/");
  };
  // En una ventana angosta el lugar es para el buscador: los accesos quedan solo con el ícono.
  const compact = useWindowDimensions().width < 1280;

  return (
    <View style={[styles.bar, { backgroundColor: t.background, borderBottomColor: t.border }]} role="banner">
      <View style={styles.inner}>
        <Pressable accessibilityRole="link" accessibilityLabel="Voyya, ir al inicio" onPress={goHome} style={styles.brand}>
          <Image source={require("../../assets/images/icon-small.webp")} style={styles.logo} aria-hidden />
          <Text style={[styles.name, { color: t.text }]}>Voyya</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={address ? `Pedís desde ${addressTitle(address)}: ${address.line}. Cambiar` : `Elegí desde dónde pedís en ${CITY.name}`}
          onPress={() => go("/address")}
          style={({ pressed }) => [styles.where, { backgroundColor: t.surface, opacity: pressed ? 0.7 : 1 }]}
        >
          <Icon name="location" size={17} color={t.text} />
          <Text style={[styles.whereText, { color: t.text }]} numberOfLines={1}>
            {address ? `${addressTitle(address)}, ${address.line}` : CITY.name}
          </Text>
          <Icon name="chevronDown" size={16} color={t.text} />
        </Pressable>

        <View style={[styles.search, { backgroundColor: t.surface, borderColor: focused ? t.primary : t.surface }]}>
          <Icon name="search" size={19} color={t.muted} />
          <TextInput
            value={search.query}
            onFocus={() => {
              setFocused(true);
              if (path === "/") setHomeSearch({ open: true });
            }}
            onBlur={() => setFocused(false)}
            onChangeText={(query) => {
              setHomeSearch({ query, open: true });
              if (path !== "/") go("/");
            }}
            placeholder="Buscar comercios o platos"
            placeholderTextColor={t.muted}
            accessibilityLabel="Buscar comercios o platos"
            style={[styles.searchInput, { color: t.text }]}
          />
          {(search.open || search.query.length > 0) && (
            <Pressable accessibilityRole="button" accessibilityLabel="Salir de la búsqueda" hitSlop={10} onPress={() => setHomeSearch({ query: "", open: false })}>
              <Icon name="close" size={18} color={t.muted} />
            </Pressable>
          )}
        </View>

        <View style={styles.links} role="navigation">
          <NavLink compact={compact} label="Pedidos" icon="orders" on={path === "/orders"} count={active} onPress={() => go("/orders")} />
          {registered && <NavLink compact={compact} label="Favoritos" icon="heart" on={path === "/favorites"} onPress={() => go("/favorites")} />}
          {registered || checking ? (
            <NavLink compact={compact} label="Cuenta" icon="person" on={path === "/profile"} onPress={() => go("/profile")} />
          ) : (
            <NavLink compact={false} label="Ingresar" icon="person" on={path === "/login" || path === "/profile"} onPress={() => go("/profile")} />
          )}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={itemCount > 0 ? `Ver pedido: ${itemCount} productos, ${formatARSWhole(totalMinor)}` : "Carrito vacío"}
          onPress={() => go("/cart")}
          style={({ pressed }) => [styles.cart, { backgroundColor: itemCount > 0 ? t.primary : t.surface, opacity: pressed ? 0.85 : 1 }]}
        >
          <Icon name="cart" size={19} color={itemCount > 0 ? t.primaryText : t.text} />
          <Text style={[styles.cartText, { color: itemCount > 0 ? t.primaryText : t.text }]}>{itemCount > 0 ? formatARSWhole(totalMinor) : "Carrito"}</Text>
          {itemCount > 0 && <Text style={[styles.count, { color: t.accentText, backgroundColor: t.accent }]}>{itemCount}</Text>}
        </Pressable>
      </View>
    </View>
  );
}

function NavLink({ compact, label, icon, on, count = 0, onPress }: { compact: boolean; label: string; icon: IconName; on: boolean; count?: number; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={count > 0 ? `${label}, ${count} en curso` : label}
      aria-current={on ? "page" : undefined}
      onPress={onPress}
      style={({ pressed }) => [styles.link, { backgroundColor: on ? t.surface : "transparent", opacity: pressed ? 0.7 : 1 }]}
    >
      <Icon name={icon} size={19} color={on ? t.text : t.muted} />
      {!compact && <Text style={[styles.linkText, { color: on ? t.text : t.muted }]}>{label}</Text>}
      {count > 0 && <View style={[styles.dot, { backgroundColor: t.accent }]} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { width: "100%", alignItems: "center", borderBottomWidth: StyleSheet.hairlineWidth, zIndex: 1 },
  inner: { width: "100%", maxWidth: PAGE_WIDTH, height: 68, flexDirection: "row", alignItems: "center", gap: space.lg, paddingHorizontal: space.lg },
  brand: { flexDirection: "row", alignItems: "center", gap: space.sm },
  logo: { width: 34, height: 34, borderRadius: 9 },
  name: { fontFamily: font.display, fontSize: 23, fontWeight: "800", letterSpacing: -0.6 },
  where: { flexShrink: 1, flexDirection: "row", alignItems: "center", gap: 6, height: 42, maxWidth: 230, borderRadius: radius.pill, paddingHorizontal: space.md },
  whereText: { flexShrink: 1, fontSize: 14, fontWeight: "600" },
  search: { flex: 1, minWidth: 160, flexDirection: "row", alignItems: "center", gap: space.sm, height: 46, borderWidth: 2, borderRadius: radius.pill, paddingHorizontal: space.lg },
  // El foco lo marca el borde de toda la caja.
  searchInput: { flex: 1, minWidth: 0, fontSize: 15, height: "100%", outlineStyle: "none" as "solid" },
  links: { flexDirection: "row", gap: 2 },
  link: { flexDirection: "row", alignItems: "center", gap: 6, height: 42, borderRadius: radius.pill, paddingHorizontal: space.md },
  linkText: { fontSize: 14, fontWeight: "600" },
  dot: { width: 8, height: 8, borderRadius: radius.pill },
  cart: { flexDirection: "row", alignItems: "center", gap: space.sm, height: 42, borderRadius: radius.pill, paddingHorizontal: space.lg },
  cartText: { fontFamily: font.display, fontSize: 15, fontWeight: "700" },
  count: { minWidth: 22, textAlign: "center", borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1, overflow: "hidden", fontSize: 13, fontWeight: "700" },
});
