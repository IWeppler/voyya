import type { CityMerchant } from "@pedilo/api-client";
import { addressTitle, formatARSWhole, isOrderFinal, normalizeSearch, rankSearchResults } from "@pedilo/domain";
import { Redirect, useRouter } from "expo-router";
import { Image } from "expo-image";
import { type ComponentRef, useEffect, useMemo, useRef, useState } from "react";
import { Keyboard, type LayoutChangeEvent, Pressable, RefreshControl, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { BannerCarousel } from "@/components/banner-carousel";
import { BottomSheet } from "@/components/bottom-sheet";
import { Discover, type DiscoverTab } from "@/components/discover";
import { foodTypeEmoji, foodTypeIllustration, Icon, type IconName, rubroEmoji, rubroIllustration } from "@/components/icon";
import { MerchantShelf } from "@/components/merchant-shelf";
import { MomentSection } from "@/components/moment-section";
import { OfferRow } from "@/components/offer-row";
import { illustrations } from "@pedilo/illustrations";
import { RubroArt } from "@/components/rubro-art";
import { Photo } from "@/components/photo";
import { Text, TextInput } from "@/components/text";
import { MerchantListSkeleton } from "@/components/skeleton";
import { Button, ErrorState } from "@/components/ui";
import { YourPlaces } from "@/components/your-places";
import { useAccount, useRequireAccount } from "@/lib/account";
import { useAccountOrders, useCityBanners, useCityDishes, useCityMerchants, useCityMoment, useCityOffers, useCityPopularProducts, useCustomerFavorites, useHomeCategories, useMerchantCategories, useToggleCustomerFavorite } from "@/lib/api";
import { useDeliveryAddress } from "@/lib/addresses";
import { useCity } from "@/lib/city";
import { markLaunchReady } from "@/lib/launch";
import { closedLabel, etaLabel, etaSortKey } from "@/lib/merchant-labels";
import { font, radius, space, type Theme, useColorSchemeName, useTheme } from "@/lib/theme";

// ---------------------------------------------------------------------------
// Orden y filtros de la lista de comercios (ADR 0028)
// ---------------------------------------------------------------------------

type SortId = "suggested" | "rating" | "fastest" | "cheapDelivery" | "cheapest";
/**
 * Formas de ordenar con datos que existen. «Más rápidos» aparece cuando algún comercio cargó su
 * tiempo de preparación (ADR 0029); «Mejor puntuados», cuando haya calificaciones. No se muestran
 * opciones que no hacen nada.
 */
const ALL_SORTS: { id: SortId; label: string }[] = [
  { id: "suggested", label: "Sugeridos" },
  { id: "rating", label: "Mejor puntuados" },
  { id: "fastest", label: "Más rápidos" },
  { id: "cheapDelivery", label: "Envío más barato" },
  { id: "cheapest", label: "Más económicos" },
];
const PRICE_LABEL: Record<1 | 2 | 3, string> = { 1: "$", 2: "$$", 3: "$$$" };
const PRICE_HINT: Record<1 | 2 | 3, string> = { 1: "Económico", 2: "Intermedio", 3: "Para darse un gusto" };

type Toggle = "deals" | "topRated" | "open" | "freeDelivery" | "pickup";
const TOGGLES: { id: Toggle; label: string; test: (m: CityMerchant) => boolean }[] = [
  { id: "deals", label: "Descuentos", test: (m) => m.offer !== null },
  { id: "topRated", label: "4,5 o más", test: (m) => (m.rating?.average ?? 0) >= 4.5 },
  { id: "open", label: "Abiertos", test: (m) => m.openNow },
  { id: "freeDelivery", label: "Envío gratis", test: (m) => m.acceptsDelivery && m.minDeliveryFeeMinor === 0 },
  { id: "pickup", label: "Retiro", test: (m) => m.acceptsPickup },
];

const COMPLETED = new Set(["DELIVERED", "PICKED_UP"]);

const HOME_RUBROS: Partial<Record<string, { label: string; illustration?: number }>> = {
  gastronomia: { label: "Comida", illustration: illustrations["comida-hamburguesa"] },
  heladerias: { label: "Postres", illustration: illustrations.postres },
  panaderias: { label: "Panadería" },
  kioscos: { label: "Kiosco" },
  bebidas: { label: "Bebidas", illustration: illustrations["bebidas-vaso"] },
  supermercados: { label: "Súper", illustration: illustrations.super },
};

/**
 * Inicio (ADR 0107). Cada bloque contesta una pregunta, en este orden: qué como ahora (la campaña o
 * la hora), lo tuyo, quién se anuncia, qué pruebo, dónde pago menos y, al final, todos los comercios
 * con orden y filtros. Lo que no tiene datos no se muestra y ningún bloque repite al anterior.
 */
export default function HomeScreen() {
  const t = useTheme();
  const router = useRouter();
  const { city, ready } = useCity();
  const { width: windowWidth } = useWindowDimensions();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const searchScrollAnchor = useRef(0);
  const [webSearchHidden, setWebSearchHidden] = useState(false);
  const isWeb = process.env.EXPO_OS === "web";

  // Lo elegido en «¿Qué tenés ganas de pedir?»: un tipo de comida (ADR 0027) o un rubro. Uno a la vez.
  const homeCategories = useHomeCategories();
  const [selectedPick, setPick] = useState<{ kind: "food" | "rubro"; id: string } | null>(null);
  const pick = selectedPick && (!homeCategories.data || homeCategories.data.some((category) => category.id === selectedPick.id)) ? selectedPick : null;
  const foodTypeId = pick?.kind === "food" ? pick.id : null;
  const selectedRubro = pick?.kind === "rubro" ? homeCategories.data?.find((c) => c.id === pick.id) : undefined;
  const postres = selectedRubro?.slug === "heladerias";
  const rubroId = pick?.kind === "rubro" && !postres ? pick.id : null;
  const [directory, setDirectory] = useState(false);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortId>("suggested");
  const [localType, setLocalType] = useState<string | null>(null);
  const [price, setPrice] = useState<1 | 2 | 3 | null>(null);
  const [toggles, setToggles] = useState<Set<Toggle>>(new Set());
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [sheet, setSheet] = useState<"sort" | "localType" | "price" | null>(null);

  const categories = useMerchantCategories();
  const merchants = useCityMerchants(city?.slug ?? null, foodTypeId, rubroId, postres ? "postres" : undefined);
  const dishes = useCityDishes(city?.slug ?? null);
  const popularProducts = useCityPopularProducts(city?.slug ?? null);
  const offers = useCityOffers(city?.slug ?? null);
  const banners = useCityBanners(city?.slug ?? null);
  const moment = useCityMoment(city?.slug ?? null);
  // Publicidad y promociones cuentan una vista recién cuando llegan a la pantalla, no al cargar.
  const [reached, setReached] = useState<Set<string>>(new Set());
  const placed = useRef(new Map<string, number>());
  const viewport = useRef({ top: 0, height: 0 });
  const checkReached = () => {
    const bottom = viewport.current.top + viewport.current.height;
    const now = [...placed.current].filter(([id, middle]) => middle <= bottom && !reached.has(id)).map(([id]) => id);
    if (now.length) setReached((cur) => new Set([...cur, ...now]));
  };
  const place = (id: string, e: LayoutChangeEvent) => {
    placed.current.set(id, e.nativeEvent.layout.y + e.nativeEvent.layout.height / 2);
    checkReached();
  };
  const { registered } = useAccount();
  const requireAccount = useRequireAccount();
  const accountOrders = useAccountOrders(registered);
  const customerFavorites = useCustomerFavorites(registered);
  const toggleFavorite = useToggleCustomerFavorite();
  const favoriteIds = useMemo(() => new Set(registered ? (customerFavorites.data?.merchantIds ?? []) : []), [registered, customerFavorites.data]);
  // Sin cuenta no hay favoritos: si cierra sesión, el filtro deja de aplicar.
  const favoritesFilter = onlyFavorites && registered;
  const { selected: address } = useDeliveryAddress();

  const categoryById = useMemo(() => new Map((categories.data ?? []).map((c) => [c.id, c])), [categories.data]);
  const activeOrders = (accountOrders.data ?? []).filter((o) => !isOrderFinal(o.status)).length;
  // Último pedido entregado de cada comercio, para «Volver a pedir».
  const reorders = useMemo(() => {
    const seen = new Set<string>();
    return (accountOrders.data ?? []).filter((o) => COMPLETED.has(o.status) && !seen.has(o.merchantSlug) && seen.add(o.merchantSlug)).slice(0, 8);
  }, [accountOrders.data]);

  const searching = normalizeSearch(query).length > 0;
  const exploring = directory && !searching;
  const products = useMemo(() => [...(dishes.data ?? []), ...(popularProducts.data ?? [])], [dishes.data, popularProducts.data]);
  const matches = useMemo(() => searching ? rankSearchResults(products, query, (product) => product.name) : [], [products, query, searching]);
  const matchingSlugs = useMemo(() => new Set(matches.map((product) => product.merchant.slug)), [matches]);
  const suggestions = [...new Set(matches.map((product) => product.name))]
    .filter((name) => normalizeSearch(name) !== normalizeSearch(query)).slice(0, 6);
  const popularTerms = [...new Set((popularProducts.data ?? []).map((product) => product.name))].slice(0, 6);
  const discoveryTerms = popularTerms.length ? popularTerms : (homeCategories.data ?? []).slice(0, 6).map((category) => category.name);
  const chooseTerm = (term: string) => { setQuery(term); Keyboard.dismiss(); };
  const filtersActive = sort !== "suggested" || localType !== null || price !== null || toggles.size > 0 || favoritesFilter;
  const results = useMemo(() => {
    const filtered = (merchants.data ?? []).filter(
      (m) =>
        (!favoritesFilter || favoriteIds.has(m.id)) &&
        (!localType || m.categoryId === localType) &&
        (!price || m.priceLevel === price) &&
        TOGGLES.every((tg) => !toggles.has(tg.id) || tg.test(m)),
    );
    const direct = rankSearchResults(filtered, query, (merchant) => [merchant.displayName, categoryById.get(merchant.categoryId)?.name].filter(Boolean).join(" "));
    const directIds = new Set(direct.map((merchant) => merchant.id));
    const list = searching ? [...direct, ...filtered.filter((merchant) => matchingSlugs.has(merchant.slug) && !directIds.has(merchant.id))] : direct;
    if (sort === "rating") {
      return [...list].sort((a, b) => (b.rating?.average ?? 0) - (a.rating?.average ?? 0) || (b.rating?.count ?? 0) - (a.rating?.count ?? 0));
    }
    if (sort === "fastest") {
      return [...list].sort((a, b) => Number(b.openNow) - Number(a.openNow) || etaSortKey(a) - etaSortKey(b));
    }
    if (sort === "cheapDelivery") {
      const fee = (m: CityMerchant) => (m.acceptsDelivery ? (m.minDeliveryFeeMinor ?? 0) : Number.MAX_SAFE_INTEGER);
      return [...list].sort((a, b) => Number(b.openNow) - Number(a.openNow) || fee(a) - fee(b));
    }
    if (sort === "cheapest") {
      return [...list].sort((a, b) => Number(b.openNow) - Number(a.openNow) || (a.priceLevel ?? 4) - (b.priceLevel ?? 4));
    }
    // Sugeridos: abiertos primero (lo resuelve la API). Sin búsqueda, los destacados pagos van
    // arriba, con «Publicidad» (ADR 0073); la API ya deja afuera a los cerrados.
    // Al recorrer el inicio tienen su fila justo arriba: la lista no los repite primeros.
    if (searching || pick === null) return list;
    const rank = (m: CityMerchant) => m.featuredRank ?? Number.MAX_SAFE_INTEGER;
    return [...list].sort((a, b) => rank(a) - rank(b));
  }, [merchants.data, query, localType, price, toggles, sort, searching, pick, favoritesFilter, favoriteIds, matchingSlugs, categoryById]);

  // Con comercios, categorías y el momento en pantalla (o su error), la entrada de marca ya puede irse.
  const firstContent = city !== null && !merchants.isPending && !homeCategories.isPending && !moment.isPending;
  useEffect(() => {
    if (firstContent) markLaunchReady();
  }, [firstContent]);

  if (!ready) return <View style={{ flex: 1, backgroundColor: t.background }} />;
  if (!city) return <Redirect href="/city" />;

  const openMerchant = (slug: string) => router.push({ pathname: "/merchant/[slug]", params: { slug } });
  // Filas del inicio (ADR 0073): solo comercios abiertos, para no mostrar algo que no se puede pedir.
  const openMerchants = (merchants.data ?? []).filter((m) => m.openNow);
  const freeDelivery = openMerchants.filter((m) => m.acceptsDelivery && (m.freeDelivery || m.minDeliveryFeeMinor === 0));
  const homemade = openMerchants.filter((m) => m.homemade);
  // Los favoritos van aunque estén cerrados (al final): se buscan por nombre, no para pedir ya.
  const favorites = (merchants.data ?? []).filter((m) => favoriteIds.has(m.id)).sort((a, b) => Number(b.openNow) - Number(a.openNow));
  const newcomers = openMerchants.filter((m) => m.isNew);
  // Destacados pagos (ADR 0073), en su orden: ya van arriba en la lista, y ahora también en el inicio.
  const featured = openMerchants.filter((m) => m.featuredRank != null).sort((a, b) => a.featuredRank! - b.featuredRank!);
  const merchantBySlug = new Map((merchants.data ?? []).map((m) => [m.slug, m]));
  const activeBanners = (banners.data ?? []).filter((b) => merchantBySlug.get(b.merchant.slug)?.openNow);
  const activeOffers = (offers.data ?? []).filter((o) => merchantBySlug.get(o.merchant.slug)?.openNow);
  const shown = new Set((moment.data?.products ?? []).map((p) => p.productId));
  const popular = (popularProducts.data ?? []).filter((p) => !shown.has(p.productId) && p.orderCount >= 10 && merchantBySlug.get(p.merchant.slug)?.openNow);
  const rubro = (m: CityMerchant) => categoryById.get(m.categoryId)?.name ?? null;
  const allTabs: DiscoverTab[] = [
    // Sin pedidos suficientes para un ranking, platos para probar.
    popular.length >= 4 && new Set(popular.map((p) => p.merchant.slug)).size >= 3
      ? { id: "popular", label: "Lo más pedido", products: popular }
      : { id: "dishes", label: "Recomendados", products: (dishes.data ?? []).filter((d) => !shown.has(d.productId) && merchantBySlug.get(d.merchant.slug)?.openNow) },
    { id: "homemade", label: "Hecho en casa", merchants: homemade, note: rubro },
    { id: "new", label: "Nuevos", merchants: newcomers, note: rubro },
    { id: "free", label: "Envío gratis", merchants: freeDelivery, note: rubro },
  ];
  const discoverTabs = allTabs.filter((tab) => ("products" in tab ? tab.products.length : tab.merchants.length) > 0);
  // Cerca de cinco categorías en el celular, sin agrandar demasiado los íconos en tablets.
  const wideCategory = Math.min((windowWidth - space.lg - 4 * space.sm) / 4.5, 96);
  const categoryWidth = (64 + wideCategory) / 2;
  const dishWidth = Math.min(Math.floor((windowWidth - space.lg * 2 - space.md) / 2), 220);
  const foodTypeName = postres ? "Postres" : foodTypeId ? homeCategories.data?.find((c) => c.id === foodTypeId)?.name : undefined;
  const rubroName = selectedRubro ? HOME_RUBROS[selectedRubro.slug]?.label ?? selectedRubro.name : undefined;
  const choices = (homeCategories.data ?? []).map((c) => c.kind === "PRODUCT"
    ? { kind: "food" as const, id: c.id, label: c.name, emoji: foodTypeEmoji(c.slug), illustration: foodTypeIllustration(c.slug) }
    : {
      kind: "rubro" as const,
      id: c.id,
      label: HOME_RUBROS[c.slug]?.label ?? c.name,
      emoji: rubroEmoji(c.slug),
      illustration: HOME_RUBROS[c.slug]?.illustration ?? rubroIllustration(c.slug),
    });
  const togglePick = (kind: "food" | "rubro", id: string) => setPick((cur) => (cur?.kind === kind && cur.id === id ? null : { kind, id }));
  const toggle = (id: Toggle) =>
    setToggles((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const clearFilters = () => {
    setSort("suggested");
    setLocalType(null);
    setPrice(null);
    setToggles(new Set());
    setOnlyFavorites(false);
  };
  const returnHome = () => {
    Keyboard.dismiss();
    setWebSearchHidden(false);
    scroll.current?.scrollTo({ y: 0, animated: false });
    setDirectory(false);
    setQuery("");
    setPick(null);
    clearFilters();
  };
  const browsing = !directory && !searching && pick === null;
  const hideSearch = isWeb && !directory && webSearchHidden;
  // Solo opciones que hacen algo: «Más rápidos» con tiempos cargados; las de calificación con alguna pública.
  const anyRated = (merchants.data ?? []).some((m) => m.rating !== null);
  const sorts = ALL_SORTS.filter(
    (s) => (s.id !== "fastest" || (merchants.data ?? []).some((m) => m.prepMinutes != null)) && (s.id !== "rating" || anyRated),
  );
  const toggles_ = TOGGLES.filter((tg) => tg.id !== "topRated" || anyRated);
  // Pedido terminado sin calificar (el más reciente), para el aviso del inicio.
  const toRate = (accountOrders.data ?? []).find((o) => o.ratableUntil !== null);
  const listTitle = searching ? (merchants.isPending || merchants.isError ? "Resultados" : results.length + (results.length === 1 ? " resultado" : " resultados")) : (foodTypeName ?? rubroName ?? "Todos los comercios");

  return (
    <SafeAreaView edges={["top"]} style={[styles.screen, { backgroundColor: t.background }]}>
      <ScrollView
        ref={scroll}
        style={{ backgroundColor: t.background }}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        stickyHeaderIndices={[1]}
        stickyHeaderHiddenOnScroll={!isWeb && !directory}
        onLayout={(e) => {
          viewport.current.height = e.nativeEvent.layout.height;
          checkReached();
        }}
        onScroll={(e) => {
          const y = Math.max(0, e.nativeEvent.contentOffset.y);
          viewport.current.top = y;
          if (isWeb && !directory) {
            const delta = y - searchScrollAnchor.current;
            if (y === 0 || Math.abs(delta) >= 6) {
              searchScrollAnchor.current = y;
              setWebSearchHidden(y > 0 && delta > 0);
            }
          } else {
            searchScrollAnchor.current = y;
          }
          checkReached();
        }}
        scrollEventThrottle={16}
        refreshControl={
          <RefreshControl
            refreshing={merchants.isRefetching}
            onRefresh={() => void Promise.all([merchants.refetch(), homeCategories.refetch(), dishes.refetch(), popularProducts.refetch(), accountOrders.refetch(), banners.refetch(), offers.refetch(), moment.refetch(), customerFavorites.refetch()])}
            tintColor={t.primary}
          />
        }
      >
        {/* Encabezado: dónde entregamos + avisos */}
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={address ? `Pedís desde ${addressTitle(address)}: ${address.line}. Cambiar` : `Ciudad: ${city.name}. Elegí desde dónde pedís`}
            onPress={() => router.push("/address")}
            hitSlop={8}
            style={styles.where}
          >
            <Text style={[styles.whereText, { color: t.text }]} numberOfLines={1}>
              {address ? `${addressTitle(address)} · ${address.line}` : city.name}
            </Text>
            <Icon name="chevronDown" size={18} color={t.text} />
          </Pressable>
          {registered && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Favoritos"
              onPress={() => router.push({ pathname: "/favorites" } as never)}
              style={({ pressed }) => [styles.bell, { borderColor: t.border, opacity: pressed ? 0.7 : 1 }]}
            >
              <Icon name="heart" size={21} color={t.text} />
            </Pressable>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={activeOrders > 0 ? `Avisos: ${activeOrders} pedido${activeOrders === 1 ? "" : "s"} en curso` : "Avisos"}
            onPress={() => router.push("/notifications")}
            hitSlop={8}
            style={({ pressed }) => [styles.bell, { backgroundColor: t.background, borderColor: t.border, opacity: pressed ? 0.7 : 1 }]}
          >
            <Icon name="bell" size={22} color={t.text} />
            {activeOrders > 0 && <View style={[styles.bellDot, { backgroundColor: t.accent, borderColor: t.background }]} />}
          </Pressable>
        </View>

        {/* Búsqueda */}
        <View
          pointerEvents={hideSearch ? "none" : "auto"}
          accessibilityElementsHidden={hideSearch}
          importantForAccessibility={hideSearch ? "no-hide-descendants" : "auto"}
          style={{
            backgroundColor: t.background,
            paddingTop: isWeb ? space.lg : 0,
            paddingBottom: space.sm,
            opacity: hideSearch ? 0 : 1,
          }}
        >
          <View style={[styles.search, { backgroundColor: t.surface, borderColor: t.border }]}>
            {browsing ? (
              <Icon name="search" size={20} color={t.muted} />
            ) : (
              <Pressable accessibilityRole="button" accessibilityLabel="Volver al inicio" hitSlop={10} onPress={returnHome}>
                <Icon name="back" size={22} color={t.text} />
              </Pressable>
            )}
            <TextInput
              value={query}
              tabIndex={hideSearch ? -1 : 0}
              onFocus={() => {
                if (!directory) {
                  scroll.current?.scrollTo({ y: 0, animated: false });
                  clearFilters();
                  setPick(null);
                  setDirectory(true);
                }
              }}
              onChangeText={setQuery}
              placeholder="Buscar comercios o platos"
              placeholderTextColor={t.muted}
              accessibilityLabel="Buscar comercios o platos"
              style={[styles.searchInput, { color: t.text }]}
              returnKeyType="search"
            />
            {query.length > 0 && (
              <Pressable accessibilityRole="button" accessibilityLabel="Borrar búsqueda" hitSlop={8} onPress={() => setQuery("")}>
                <Icon name="close" size={20} color={t.muted} />
              </Pressable>
            )}
          </View>
        </View>

        {/* Tipos de comida y rubros, en una sola fila */}
        {!directory && (
          <>
            {/* Sin título: es una fila permanente y la ilustración ya dice qué es (menos alto, más inicio a la vista). */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.row, styles.categories]} accessibilityLabel="Categorías">
              <FoodTypePill width={categoryWidth} label="Todo" emoji="🍽️" illustration={illustrations.todo} selected={pick === null} onPress={() => setPick(null)} />
              {choices.map((c) => (
                <FoodTypePill
                  width={categoryWidth}
                  key={`${c.kind}-${c.id}`}
                  label={c.label}
                  emoji={c.emoji}
                  illustration={c.illustration}
                  selected={pick?.kind === c.kind && pick.id === c.id}
                  onPress={() => togglePick(c.kind, c.id)}
                />
              ))}
            </ScrollView>
          </>
        )}

        {/* 1. Qué como ahora: la campaña de la ciudad o la colección de la hora. De madrugada, quién está abierto. */}
        {browsing && moment.data && <MomentSection key={moment.data.campaignId ?? moment.data.title} moment={moment.data} dishWidth={dishWidth} openCount={merchants.data ? openMerchants.length : null} cityName={city.name} />}
        {browsing && !moment.isPending && !moment.data && (
          <MerchantShelf
            title="Abiertos ahora"
            lede={`Los que atienden a esta hora en ${city.name}.`}
            merchants={openMerchants}
            icon="store"
            note={(m) => categoryById.get(m.categoryId)?.name ?? null}
            onOpen={openMerchant}
          />
        )}

        {/* 2. Lo tuyo: repetir un pedido, tus favoritos y calificar el último (ADR 0031). */}
        {browsing && (
          <YourPlaces
            orders={reorders}
            favorites={favorites}
            bySlug={merchantBySlug}
            favoriteIds={favoriteIds}
            onOpen={openMerchant}
            onSeeFavorites={() => router.push({ pathname: "/favorites" } as never)}
          />
        )}
        {browsing && toRate && (
          <View style={[styles.rateNudge, { backgroundColor: t.surface }]}>
            <Text style={[styles.rateNudgeTitle, { color: t.text }]} numberOfLines={1}>
              ¿Cómo estuvo {toRate.merchantName}?
            </Text>
            <View style={styles.rateNudgeStars} accessibilityRole="radiogroup" accessibilityLabel="Calificar de 1 a 5 estrellas">
              {[1, 2, 3, 4, 5].map((n) => (
                <Pressable
                  key={n}
                  accessibilityRole="radio"
                  accessibilityLabel={`${n} ${n === 1 ? "estrella" : "estrellas"}`}
                  onPress={() => router.push({ pathname: "/order/[id]", params: { id: toRate.id, rate: String(n) } })}
                  hitSlop={4}
                >
                  <Text style={[styles.rateNudgeStar, { color: t.muted }]}>☆</Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {/* 3. Publicidad (ADR 0048): una sola, con quién anuncia. */}
        {browsing && activeBanners.length > 0 && (
          <View onLayout={(e) => place("ads", e)}>
            <BannerCarousel
              banners={activeBanners}
              onScreen={reached.has("ads")}
              onOpen={(slug, productId) => (productId ? router.push({ pathname: "/product/[slug]/[productId]", params: { slug, productId } }) : openMerchant(slug))}
            />
          </View>
        )}

        {/* 4. Probar algo distinto: una fila con pestañas, sin repetir los platos del momento. */}
        {browsing && (
          <Discover
            cityName={city.name}
            tabs={discoverTabs}
            dishWidth={dishWidth}
            onOpenMerchant={openMerchant}
            onOpenProduct={(slug, productId) => router.push({ pathname: "/product/[slug]/[productId]", params: { slug, productId, then: "merchant" } })}
          />
        )}

        {/* 5. Pagar menos (ADR 0030): en su propia franja, para no confundirlas con la publicidad. */}
        {browsing && activeOffers.length > 0 && (
          <View onLayout={(e) => place("offers", e)}>
            <OfferRow offers={activeOffers} onScreen={reached.has("offers")} onOpen={openMerchant} />
          </View>
        )}

        {/* 6. Destacados pagos (ADR 0073): los primeros lugares, justo arriba de la lista. */}
        {browsing && (!activeBanners.length || discoverTabs.length > 0 || activeOffers.length > 0) && (
          <MerchantShelf
            title="Comercios destacados"
            merchants={featured}
            icon="store"
            sponsored
            note={(m) => categoryById.get(m.categoryId)?.name ?? null}
            onOpen={openMerchant}
          />
        )}

        {/* Comercios: una sola lista, con orden y filtros en una fila deslizable */}
        {exploring && activeOffers.length > 0 && (
          <View onLayout={(e) => place("search-offers", e)}>
            <OfferRow title="Ofertas para hoy" offers={activeOffers} onScreen={reached.has("search-offers")} onOpen={openMerchant} />
          </View>
        )}
        {exploring && discoveryTerms.length > 0 && (
          <>
            <SectionHeader title={popularTerms.length ? "Lo más pedido" : "Ideas para buscar"} />
            <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {discoveryTerms.map((term) => <FilterChip key={term} label={term} icon="search" onPress={() => chooseTerm(term)} />)}
            </ScrollView>
          </>
        )}
        {!exploring && (
          <>
            {!searching && <SectionHeader title={listTitle} />}
            {toggleFavorite.isError && <Text accessibilityRole="alert" style={{ color: t.danger, marginHorizontal: space.lg }}>No pudimos actualizar tus favoritos. Probá de nuevo.</Text>}
            <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {filtersActive && <FilterChip label="Limpiar" icon="close" onPress={clearFilters} />}
              <FilterChip
                label="Favoritos"
                icon={favoritesFilter ? "heartFilled" : "heart"}
                selected={favoritesFilter}
                onPress={() => {
                  if (requireAccount("favorite")) setOnlyFavorites((on) => !on);
                }}
              />
              {TOGGLES.filter((tg) => tg.id === "freeDelivery" || tg.id === "pickup").map((tg) => (
                <FilterChip key={tg.id} label={tg.label} selected={toggles.has(tg.id)} onPress={() => toggle(tg.id)} />
              ))}
              <FilterChip label={(sorts.find((s) => s.id === sort) ?? sorts[0]!).label} icon="filter" selected={sort !== "suggested"} dropdown onPress={() => setSheet("sort")} />
              <FilterChip
                label={localType ? (categoryById.get(localType)?.name ?? "Tipo de local") : "Tipo de local"}
                selected={localType !== null}
                dropdown
                onPress={() => setSheet("localType")}
              />
              <FilterChip label={price ? PRICE_LABEL[price] : "Precio"} selected={price !== null} dropdown onPress={() => setSheet("price")} />
              {toggles_.filter((tg) => tg.id !== "freeDelivery" && tg.id !== "pickup").map((tg) => (
                <FilterChip key={tg.id} label={tg.label} selected={toggles.has(tg.id)} onPress={() => toggle(tg.id)} />
              ))}
            </ScrollView>

            {searching && suggestions.length > 0 && (
              <>
                <SectionHeader title="Sugerencias para tu búsqueda" />
                <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                  {suggestions.map((term) => <FilterChip key={term} label={term} onPress={() => chooseTerm(term)} />)}
                </ScrollView>
              </>
            )}
            {searching && <SectionHeader title={listTitle} />}
            {merchants.isPending ? (
              <View style={styles.state}>
                <MerchantListSkeleton />
              </View>
            ) : merchants.isError ? (
              <View style={styles.state}>
                <ErrorState message="No pudimos cargar los comercios. Revisá tu conexión." onRetry={() => void merchants.refetch()} />
              </View>
            ) : (
              <View style={styles.list}>
                {results.length === 0 ? (
                  <EmptyResults
                    t={t}
                    message={
                      searching
                        ? `No hay comercios que coincidan con «${query.trim()}».`
                        : favoritesFilter && favoriteIds.size === 0
                          ? "Todavía no guardaste favoritos. Tocá el corazón de un comercio para guardarlo."
                          : filtersActive
                          ? "Ningún comercio cumple esos filtros ahora."
                          : foodTypeName
                            ? `Todavía nadie vende ${foodTypeName.toLowerCase()} en ${city.name}. Probá con otra opción.`
                            : rubroName
                              ? `Todavía no hay comercios de ${rubroName.toLowerCase()} en ${city.name}.`
                              : `Todavía no hay comercios en ${city.name}.`
                    }
                    onClear={
                      searching || filtersActive
                        ? () => {
                            setQuery("");
                            clearFilters();
                          }
                        : undefined
                    }
                  />
                ) : (
                  results.map((m) => (
                    <MerchantRow
                      key={m.id}
                      merchant={m}
                      categorySlug={categoryById.get(m.categoryId)?.slug}
                      categoryName={categoryById.get(m.categoryId)?.name}
                      sponsored={pick !== null && !searching && sort === "suggested" && m.featuredRank != null}
                      favorite={favoriteIds.has(m.id)}
                      favoritePending={toggleFavorite.isPending && toggleFavorite.variables?.merchantId === m.id}
                      onToggleFavorite={() => {
                        if (requireAccount("favorite")) toggleFavorite.mutate({ merchantId: m.id, favorite: !favoriteIds.has(m.id) });
                      }}
                      onPress={() => openMerchant(m.slug)}
                    />
                  ))
                )}
              </View>
            )}
          </>
        )}
      </ScrollView>

      <OptionSheet
        visible={sheet === "sort"}
        title="Ordenar por"
        options={sorts.map((s) => ({ id: s.id, label: s.label }))}
        selected={sort}
        onSelect={(id) => setSort((id as SortId | null) ?? "suggested")}
        onClose={() => setSheet(null)}
      />
      <OptionSheet
        visible={sheet === "localType"}
        title="Tipo de local"
        options={[{ id: null, label: "Todos" }, ...(categories.data ?? []).map((c) => ({ id: c.id, label: c.name }))]}
        selected={localType}
        onSelect={setLocalType}
        onClose={() => setSheet(null)}
      />
      <OptionSheet
        visible={sheet === "price"}
        title="Rango de precio"
        options={[
          { id: null, label: "Todos" },
          ...([1, 2, 3] as const).map((p) => ({ id: String(p), label: PRICE_LABEL[p], hint: PRICE_HINT[p] })),
        ]}
        selected={price ? String(price) : null}
        onSelect={(id) => setPrice(id ? (Number(id) as 1 | 2 | 3) : null)}
        onClose={() => setSheet(null)}
      />
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------------------
// Piezas de la pantalla
// ---------------------------------------------------------------------------

function SectionHeader({ title }: { title: string }) {
  const t = useTheme();
  return (
    <Text style={[styles.sectionTitle, { color: t.text }]} accessibilityRole="header">
      {title}
    </Text>
  );
}

/**
 * Fondo del círculo de las ilustraciones (ADR 0073): crema cálido en claro, en vez del gris que las
 * apagaba; en oscuro, un marrón medio para que los colores no se pierdan sobre el fondo.
 */
const PILL_BG = { light: "#FFF1E2", dark: "#3A3129" } as const;

/** Categoría del inicio con su ilustración y el nombre debajo. */
function FoodTypePill({
  width,
  label,
  emoji,
  illustration,
  selected,
  onPress,
}: {
  width: number;
  label: string;
  emoji: string;
  illustration?: number;
  selected: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  const scheme = useColorSchemeName();
  const diameter = Math.round(width * 0.85);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      style={({ pressed }) => [styles.pill, { width, opacity: pressed ? 0.7 : 1 }]}
    >
      <View style={[styles.pillIcon, { width: diameter, height: diameter, backgroundColor: selected ? t.brandSoft : scheme === "dark" ? PILL_BG.dark : PILL_BG.light, borderColor: selected ? t.brand : "transparent" }]}>
        {illustration ? (
          <Image source={illustration} style={styles.pillIllustration} contentFit="contain" aria-hidden />
        ) : (
          <Text style={{ fontSize: Math.round(diameter * 0.46), lineHeight: Math.round(diameter * 0.56) }} aria-hidden>
            {emoji}
          </Text>
        )}
      </View>
      <Text style={[styles.pillText, { color: selected ? t.text : t.muted, fontWeight: selected ? "700" : "500" }]} numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Chip de la fila de orden y filtros: alterna, o abre opciones (con la flecha). */
function FilterChip({
  label,
  icon,
  selected,
  dropdown,
  onPress,
}: {
  label: string;
  icon?: IconName;
  selected?: boolean;
  dropdown?: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  const fg = selected ? t.primaryText : t.text;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: Boolean(selected) }}
      accessibilityLabel={dropdown ? `${label}. Cambiar` : label}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: selected ? t.primary : t.background, borderColor: selected ? t.primary : t.border, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      {icon && <Icon name={icon} size={16} color={fg} />}
      <Text style={[styles.chipText, { color: fg }]}>{label}</Text>
      {dropdown && <Icon name="chevronDown" size={16} color={fg} />}
    </Pressable>
  );
}

/** Hoja de opciones desde abajo (orden, tipo de local, precio). Elegir cierra. */
function OptionSheet({
  visible,
  title,
  options,
  selected,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title: string;
  options: { id: string | null; label: string; hint?: string }[];
  selected: string | null;
  onSelect: (id: string | null) => void;
  onClose: () => void;
}) {
  const t = useTheme();
  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <Text style={[styles.sheetTitle, { color: t.text }]} accessibilityRole="header">
        {title}
      </Text>
      {options.map((o) => {
        const isSelected = o.id === selected;
        return (
          <Pressable
            key={o.id ?? "all"}
            accessibilityRole="radio"
            accessibilityState={{ checked: isSelected }}
            onPress={() => {
              onSelect(o.id);
              onClose();
            }}
            style={({ pressed }) => [styles.option, { opacity: pressed ? 0.6 : 1 }]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.optionLabel, { color: t.text, fontWeight: isSelected ? "700" : "500" }]}>{o.label}</Text>
              {o.hint && <Text style={[styles.meta, { color: t.muted }]}>{o.hint}</Text>}
            </View>
            <View style={[styles.radio, { borderColor: isSelected ? t.primary : t.border }]}>
              {isSelected && <View style={[styles.radioDot, { backgroundColor: t.primary }]} />}
            </View>
          </Pressable>
        );
      })}
    </BottomSheet>
  );
}

function deliveryText(m: CityMerchant): string | null {
  if (!m.acceptsDelivery) return null;
  return m.minDeliveryFeeMinor === 0 ? "Envío gratis" : `Envío ${formatARSWhole(m.minDeliveryFeeMinor ?? 0)}`;
}

/** Fila de la lista de comercios. */
function MerchantRow({
  merchant: m,
  categorySlug,
  categoryName,
  sponsored,
  favorite,
  favoritePending,
  onToggleFavorite,
  onPress,
}: {
  merchant: CityMerchant;
  categorySlug: string | undefined;
  categoryName: string | undefined;
  /** Destacado pago (ADR 0073): lleva «Publicidad», como los banners. */
  sponsored: boolean;
  favorite: boolean;
  favoritePending: boolean;
  onToggleFavorite: () => void;
  onPress: () => void;
}) {
  const t = useTheme();
  const delivery = deliveryText(m);
  const eta = etaLabel(m);
  const closed = m.openNow ? null : closedLabel(m);
  return (
    <View style={styles.merchant}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={[m.displayName, sponsored ? "publicidad" : null, m.isNew ? "nuevo en Voyya" : null, m.openNow && m.delayMinutes != null ? "con demora" : null, m.openNow ? eta ?? "abierto" : closed].filter(Boolean).join(", ")}
        style={({ pressed }) => [styles.merchantMain, { opacity: pressed ? 0.65 : 1 }]}
      >
      <View style={[styles.merchantLogo, { backgroundColor: t.surface }]}>
        <Photo
          small
          url={m.logoUrl}
          style={[StyleSheet.absoluteFill, { opacity: m.openNow ? 1 : 0.5 }]}
          fallback={<RubroArt slug={categorySlug} size={44} dim={!m.openNow} />}
        />
      </View>
      <View style={styles.merchantBody}>
        <View style={styles.merchantTop}>
          <Text style={[styles.merchantName, { color: t.text }]} numberOfLines={1}>
            {m.displayName}
          </Text>
          {m.offer && (
            <View style={[styles.newTag, { backgroundColor: t.accent }]}>
              <Text style={[styles.newTagText, { color: t.accentText }]}>{m.offer.label}</Text>
            </View>
          )}
        </View>
        <Text style={[styles.meta, { color: t.muted }]} numberOfLines={1}>
          {sponsored && <Text style={{ color: t.muted, fontWeight: "600" }}>Publicidad{"  "}</Text>}
          {m.rating && (
            <Text style={{ color: t.text, fontWeight: "700" }}>
              <Text style={{ color: t.accent }}>★</Text> {m.rating.average.toLocaleString("es-AR", { minimumFractionDigits: 1 })} ({m.rating.count}){"  "}
            </Text>
          )}
          {[categoryName, m.priceLevel ? PRICE_LABEL[m.priceLevel] : null].filter(Boolean).join("  ")}
        </Text>
        {closed ? (
          <Text style={[styles.closedText, { color: m.schedulingEnabled ? t.text : t.muted }]} numberOfLines={1}>
            {closed}
          </Text>
        ) : (
          <View style={styles.merchantInfo}>
            {eta && <InfoBit icon="clock" label={eta} t={t} strong />}
            {delivery && <InfoBit icon="delivery" label={delivery} t={t} />}
            {m.acceptsPickup && !delivery && <InfoBit icon="pickup" label="Solo retiro" t={t} />}
          </View>
        )}
        {((m.openNow && m.delayMinutes != null) || m.isNew || m.homemade || m.scheduledOnly) && (
          <View style={styles.merchantTags}>
          {m.openNow && m.delayMinutes != null && (
            <View style={[styles.newTag, { backgroundColor: t.accentSoft }]}>
              <Text style={[styles.newTagText, { color: t.accent }]}>Con demora</Text>
            </View>
          )}
          {m.isNew && (
            <View style={[styles.newTag, { backgroundColor: t.brandSoft }]}>
              <Text style={[styles.newTagText, { color: t.brandInk }]}>Nuevo</Text>
            </View>
          )}
          {m.homemade && (
            <View style={[styles.newTag, { backgroundColor: t.brandSoft }]}>
              <Text style={[styles.newTagText, { color: t.brandInk }]}>Hecho en casa</Text>
            </View>
          )}
          {m.scheduledOnly && (
            <View style={[styles.newTag, { backgroundColor: t.surface }]}>
              <Text style={[styles.newTagText, { color: t.text }]}>Solo programados</Text>
            </View>
          )}
          </View>
        )}
      </View>
      </Pressable>
      <Pressable
        onPress={onToggleFavorite}
        disabled={favoritePending}
        accessibilityRole="button"
        accessibilityLabel={favorite ? `Quitar ${m.displayName} de favoritos` : `Guardar ${m.displayName} en favoritos`}
        accessibilityState={{ selected: favorite, disabled: favoritePending }}
        hitSlop={8}
        style={({ pressed }) => [styles.favorite, { backgroundColor: favorite ? t.brandSoft : t.surface, opacity: pressed || favoritePending ? 0.65 : 1 }]}
      >
        <Icon name={favorite ? "heartFilled" : "heart"} size={21} color={favorite ? t.brandInk : t.muted} />
      </Pressable>
    </View>
  );
}

function InfoBit({ icon, label, t, strong }: { icon: IconName; label: string; t: Theme; strong?: boolean }) {
  return (
    <View style={styles.infoBit}>
      <Icon name={icon} size={14} color={strong ? t.text : t.muted} />
      <Text style={[styles.infoText, { color: strong ? t.text : t.muted, fontWeight: strong ? "700" : "400" }]}>{label}</Text>
    </View>
  );
}

function EmptyResults({ t, message, onClear }: { t: Theme; message: string; onClear?: () => void }) {
  return (
    <View style={styles.empty}>
      <Icon name="store" size={40} color={t.muted} />
      <Text style={{ color: t.muted, textAlign: "center" }}>{message}</Text>
      {onClear && <Button label="Ver todos" variant="outline" onPress={onClear} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingBottom: space.xl * 2 },

  header: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.md },
  where: { flex: 1, flexDirection: "row", alignItems: "center", gap: 4 },
  whereText: { fontSize: 16, fontWeight: "700", flexShrink: 1 },
  bell: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", borderWidth: StyleSheet.hairlineWidth },
  bellDot: { position: "absolute", top: 9, right: 10, width: 10, height: 10, borderRadius: radius.pill, borderWidth: 2 },

  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    height: 50,
    marginHorizontal: space.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  searchInput: { flex: 1, fontSize: 16, height: "100%" },


  sectionTitle: {
    fontFamily: font.display,
    fontSize: 21,
    fontWeight: "700",
    letterSpacing: -0.3,
    paddingHorizontal: space.lg,
    marginTop: space.xl,
    marginBottom: space.md,
  },
  row: { gap: space.md, paddingHorizontal: space.lg, paddingVertical: 4 },

  categories: { gap: space.sm, marginTop: space.md },
  pill: { alignItems: "center", gap: 4 },
  pillIcon: { borderRadius: radius.pill, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  pillIllustration: { width: "88%", height: "88%" },
  pillText: { alignSelf: "stretch", fontSize: 12, lineHeight: 15, textAlign: "center" },

  rateNudge: { marginHorizontal: space.lg, marginTop: space.lg, borderRadius: radius.md, padding: space.md, gap: 4 },
  rateNudgeTitle: { fontSize: 15, fontWeight: "700" },
  rateNudgeStars: { flexDirection: "row", gap: space.sm },
  rateNudgeStar: { fontSize: 32, lineHeight: 38 },


  chips: { gap: space.sm, paddingHorizontal: space.lg, paddingBottom: space.sm },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: space.md, height: 38 },
  chipText: { fontSize: 14, fontWeight: "600" },

  state: { paddingVertical: space.xl * 2 },
  list: { paddingHorizontal: space.lg },
  merchant: { flexDirection: "row", gap: space.md, paddingVertical: space.md },
  merchantMain: { flex: 1, minWidth: 0, flexDirection: "row", gap: space.md },
  favorite: { width: 42, height: 42, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  merchantLogo: { width: 64, height: 64, borderRadius: radius.md, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  merchantBody: { flex: 1, gap: 3 },
  merchantTop: { flexDirection: "row", alignItems: "center", gap: space.sm },
  merchantTags: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 },
  merchantName: { flex: 1, fontSize: 16, fontWeight: "700" },
  merchantInfo: { flexDirection: "row", flexWrap: "wrap", gap: space.md, marginTop: 2 },
  meta: { fontSize: 13 },
  newTag: { borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 2 },
  newTagText: { fontSize: 12, fontWeight: "700" },
  closedText: { fontSize: 13, fontWeight: "600", marginTop: 2 },
  infoBit: { flexDirection: "row", alignItems: "center", gap: 4 },
  infoText: { fontSize: 13 },
  empty: { alignItems: "center", gap: space.md, paddingVertical: space.xl * 2 },

  sheetTitle: { fontFamily: font.display, fontSize: 20, fontWeight: "700", marginBottom: space.sm },
  option: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.md },
  optionLabel: { fontSize: 16 },
  radio: { width: 22, height: 22, borderRadius: radius.pill, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  radioDot: { width: 10, height: 10, borderRadius: radius.pill },
});
