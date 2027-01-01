import type { CityMerchant } from "@pedilo/api-client";
import { addressTitle, isAlcoholicProduct, isOrderFinal, normalizeSearch, rankSearchResults } from "@pedilo/domain";
import { useRouter } from "expo-router";
import { type ComponentRef, Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Keyboard, type LayoutChangeEvent, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import { GetAppBar } from "@/components/get-app";
import { HomeAside } from "@/components/home-aside";
import { BannerCarousel } from "@/components/banner-carousel";
import { BoostSheet } from "@/components/boost";
import { BoostedCard } from "@/components/boosted-card";
import { CategoryHeader, ProductSection, ProductSectionSkeleton, type TypeTile, TypeTiles, TypeTilesSkeleton } from "@/components/category-view";
import { EmptyResults, MerchantRow } from "@/components/merchant-list-row";
import { FilterChip, FoodTypePill, OptionSheet, SectionHeader } from "@/components/home-filters";
import { foodTypeEmoji, foodTypeIllustration, Icon, rubroEmoji, rubroIllustration } from "@/components/icon";
import { MerchantShelf } from "@/components/merchant-shelf";
import { AgeNotice } from "@/components/age-notice";
import { MomentSection } from "@/components/moment-section";
import { OfferRow } from "@/components/offer-row";
import { illustrations } from "@pedilo/illustrations";
import { Text, TextInput } from "@/components/text";
import { MerchantListSkeleton } from "@/components/skeleton";
import { ErrorState } from "@/components/ui";
import { WebFooter } from "@/components/web-footer";
import { YourPlaces } from "@/components/your-places";
import { useAccount, useRequireAccount } from "@/lib/account";
import { trackOnce, track } from "@/lib/analytics";
import { trackFeatured, useAccountOrders, useCityBanners, useCityDishes, useCityMerchants, useCityMoment, useCityOffers, useCityPopularProducts, useCityProductIndex, useCustomerFavorites, useHomeCategories, useMerchantCategories, useProductCategories, useToggleCustomerFavorite } from "@/lib/api";
import { useDeliveryAddress } from "@/lib/addresses";
import { CITY } from "@/lib/city";
import { setHomeSearch, useHomeSearch } from "@/lib/home-search";
import { boostedFirst, homeShops } from "@/lib/home-shops";
import { markLaunchReady } from "@/lib/launch";
import { etaSortKey, PRICE_HINT, PRICE_LABEL } from "@/lib/merchant-labels";
import { categoryProducts, type IndexedProduct, typePhotos } from "@/lib/category-products";
import { sells, subcategoriesOf, typesOf } from "@/lib/subcategories";
import { AsideWidth, HOME_ASIDE_WIDTH, useDesktop, useListColumns, useScreenWidth } from "@/lib/screen-width";
import { radius, space, useTheme } from "@/lib/theme";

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
/** Filas que se dibujan de entrada y cuántas se suman al acercarse al final: la lista no se arma entera. */
const PAGE = 30;
/** Hasta acá se considera que está arriba de todo: lo que se suma al inicio no le mueve lo que mira. */
const AT_TOP = 24;

type Toggle = "deals" | "topRated" | "open" | "freeDelivery" | "pickup";
const TOGGLES: { id: Toggle; label: string; test: (m: CityMerchant) => boolean }[] = [
  { id: "deals", label: "Descuentos", test: (m) => m.offer !== null },
  { id: "topRated", label: "4,5 o más", test: (m) => (m.rating?.average ?? 0) >= 4.5 },
  { id: "open", label: "Abiertos", test: (m) => m.openNow },
  { id: "freeDelivery", label: "Envío gratis", test: (m) => m.acceptsDelivery && m.minDeliveryFeeMinor === 0 },
  { id: "pickup", label: "Retiro", test: (m) => m.acceptsPickup },
];

/** Con menos ofertas, «Hoy pagás menos» no llena una fila: se ven en cada comercio. */
const MIN_OFFERS = 3;
const HOUR = 60 * 60 * 1000;

const COMPLETED = new Set(["DELIVERED", "PICKED_UP"]);

const HOME_RUBROS: Partial<Record<string, { label: string; illustration?: number }>> = {
  gastronomia: { label: "Comida", illustration: illustrations["comida-hamburguesa"] },
  heladerias: { label: "Postres", illustration: illustrations.postres },
  panaderias: { label: "Panadería" },
  kioscos: { label: "Kiosco" },
  bebidas: { label: "Bebidas", illustration: illustrations["bebidas-vaso"] },
  supermercados: { label: "Súper", illustration: illustrations.super },
  farmacias: { label: "Farmacia" },
};

/**
 * Inicio (ADR 0107, ADR 0140). Arriba, los banners. Después cada bloque contesta una pregunta, en este
 * orden: qué como ahora (la campaña o la hora), lo tuyo, qué comercios hay, dónde pago menos y, al final,
 * todos los comercios con orden y filtros, con los potenciados primeros. Lo que no tiene datos no se muestra.
 */
export default function HomeScreen() {
  const t = useTheme();
  const router = useRouter();
  const desktop = useDesktop();
  const aside = desktop ? HOME_ASIDE_WIDTH : 0;
  const windowWidth = useScreenWidth() - aside;
  const columns = useListColumns(3);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const searchScrollAnchor = useRef(0);
  /** Alto de lo que va arriba del buscador: recién pasado eso queda pegado al borde y se puede esconder. */
  const headerHeight = useRef(0);
  const [webSearchHidden, setWebSearchHidden] = useState(false);
  const reduced = useReducedMotion();
  const isWeb = process.env.EXPO_OS === "web";

  // Lo elegido en «¿Qué tenés ganas de pedir?»: un tipo de comida (ADR 0027) o un rubro. Uno a la vez.
  const homeCategories = useHomeCategories();
  const [selectedPick, setPick] = useState<{ kind: "food" | "rubro"; id: string } | null>(null);
  const pick = selectedPick && (!homeCategories.data || homeCategories.data.some((category) => category.id === selectedPick.id)) ? selectedPick : null;
  const foodTypeId = pick?.kind === "food" ? pick.id : null;
  const selectedRubro = pick?.kind === "rubro" ? homeCategories.data?.find((c) => c.id === pick.id) : undefined;
  const postres = selectedRubro?.slug === "heladerias";
  const rubroId = pick?.kind === "rubro" && !postres ? pick.id : null;
  // Subcategoría elegida (ADR 0130): vale solo para la categoría en la que se eligió.
  const [selectedSub, setSub] = useState<{ pick: string; id: string } | null>(null);
  const productCategories = useProductCategories(selectedRubro !== undefined);
  const { open: directory, query } = useHomeSearch();
  const setDirectory = (open: boolean) => setHomeSearch({ open });
  const setQuery = (next: string) => setHomeSearch({ query: next });
  const [sort, setSort] = useState<SortId>("suggested");
  const [localType, setLocalType] = useState<string | null>(null);
  const [price, setPrice] = useState<1 | 2 | 3 | null>(null);
  const [toggles, setToggles] = useState<Set<Toggle>>(new Set());
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [sheet, setSheet] = useState<"sort" | "localType" | "price" | null>(null);

  const categories = useMerchantCategories();
  const merchants = useCityMerchants(CITY.slug, foodTypeId, rubroId, postres ? "postres" : undefined);
  const dishes = useCityDishes(CITY.slug);
  const popularProducts = useCityPopularProducts(CITY.slug);
  // El catálogo completo de la ciudad se pide recién al buscar o al elegir una categoría.
  const productIndex = useCityProductIndex(CITY.slug, directory || pick !== null);
  const offers = useCityOffers(CITY.slug);
  const banners = useCityBanners(CITY.slug);
  const moment = useCityMoment(CITY.slug);
  // Publicidad y promociones cuentan una vista recién cuando llegan a la pantalla, no al cargar.
  const [reached, setReached] = useState<Set<string>>(new Set());
  const placed = useRef(new Map<string, () => number>());
  const viewport = useRef({ top: 0, height: 0 });
  const checkReached = () => {
    const bottom = viewport.current.top + viewport.current.height;
    const now = [...placed.current].filter(([id, at]) => at() <= bottom && !reached.has(id)).map(([id]) => id);
    if (now.length) setReached((cur) => new Set([...cur, ...now]));
  };
  const place = (id: string, e: LayoutChangeEvent) => {
    const { y, height } = e.nativeEvent.layout;
    // La lista es larga: cuenta al llegar a sus primeras tarjetas.
    const middle = Math.min(height / 2, 120);
    // El navegador avisa si cambia el tamaño pero no si algo de arriba lo empuja: se lee dónde está ahora.
    const node = isWeb ? (e.nativeEvent as { target?: { offsetTop?: number } }).target : undefined;
    placed.current.set(id, () => (node?.offsetTop ?? y) + middle);
    checkReached();
  };
  const { registered } = useAccount();
  const requireAccount = useRequireAccount();
  const accountOrders = useAccountOrders(registered);
  const customerFavorites = useCustomerFavorites(registered);
  const toggleFavorite = useToggleCustomerFavorite();
  const favoriteIds = useMemo(() => new Set(registered ? (customerFavorites.data?.merchantIds ?? []) : []), [registered, customerFavorites.data]);
  // «Tus lugares» está arriba de la lista: si cambiara al tocar un corazón, empujaría todo lo que se
  // está mirando. Toma los favoritos nuevos recién cuando la pantalla está arriba de todo.
  const [atTop, setAtTop] = useState(true);
  const [placeIds, setPlaceIds] = useState(favoriteIds);
  if (atTop && placeIds !== favoriteIds) setPlaceIds(favoriteIds);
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

  const subcategories = useMemo(
    () => subcategoriesOf(selectedRubro?.slug, productCategories.data ?? [], merchants.data ?? []),
    [selectedRubro?.slug, productCategories.data, merchants.data],
  );
  const sub = selectedSub && selectedSub.pick === pick?.id ? subcategories.find((c) => c.id === selectedSub.id) : undefined;
  const subId = sub?.id;

  // Lo que se ve de la categoría además de los comercios (ADR 0138): fotos de cada tipo, ofertas y productos.
  const photos = useMemo(() => typePhotos(productIndex.data ?? []), [productIndex.data]);
  // Cada comercio trae su oferta más llamativa y, aparte, las demás: todas cambian el precio de algo.
  const cityOffers = useMemo(() => (offers.data ?? []).flatMap((o) => [o.offer, ...(o.others ?? [])].map((offer) => ({ merchant: o.merchant, offer }))), [offers.data]);
  const inCategory = useMemo(() => {
    if (!pick) return { deals: [], rest: [] };
    const types = subId ? [subId] : foodTypeId ? [foodTypeId] : typesOf(selectedRubro?.slug, productCategories.data ?? []).map((c) => c.id);
    return categoryProducts(productIndex.data ?? [], {
      typeIds: new Set(types),
      merchantSlugs: new Set((merchants.data ?? []).map((m) => m.slug)),
      offers: cityOffers,
    });
  }, [pick, subId, foodTypeId, selectedRubro?.slug, productCategories.data, productIndex.data, merchants.data, cityOffers]);

  // Mientras llegan, se guarda su lugar. Sin descuentos en los comercios del rubro, no hay fila que esperar.
  const typesLoading = merchants.isPending || productCategories.isPending;
  const categoryLoading = pick !== null && (typesLoading || productIndex.isPending || offers.isPending);
  const expectDeals = useMemo(() => {
    if (!merchants.data || offers.isPending) return true;
    const slugs = new Set(merchants.data.map((m) => m.slug));
    return cityOffers.some((o) => o.offer.discountType !== "FREE_DELIVERY" && slugs.has(o.merchant.slug));
  }, [merchants.data, offers.isPending, cityOffers]);

  const searching = normalizeSearch(query).length > 0;
  const exploring = directory && !searching;
  // Mientras llega el catálogo, se busca entre los platos y lo más pedido que ya están cargados.
  const products = useMemo<IndexedProduct[]>(() => productIndex.data ?? [...(dishes.data ?? []), ...(popularProducts.data ?? [])], [productIndex.data, dishes.data, popularProducts.data]);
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
        (!subId || sells(m, subId)) &&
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
    // Sugeridos: abiertos primero, lo resuelve la API.
    return list;
  }, [merchants.data, query, localType, price, toggles, sort, searching, subId, favoritesFilter, favoriteIds, matchingSlugs, categoryById]);

  // Todo lo que sale de los datos del inicio, calculado una vez por cambio de datos y no por cada
  // dibujo de la pantalla (que ocurre al scrollear, al escribir y al contar una vista).
  const home = useMemo(() => {
    const all = merchants.data ?? [];
    // Filas del inicio (ADR 0073): solo comercios abiertos, para no mostrar algo que no se puede pedir.
    const openMerchants = all.filter((m) => m.openNow);
    // Los favoritos van aunque estén cerrados (al final): se buscan por nombre, no para pedir ya.
    const favorites = all.filter((m) => placeIds.has(m.id)).sort((a, b) => Number(b.openNow) - Number(a.openNow));
    const merchantBySlug = new Map(all.map((m) => [m.slug, m]));
    const activeBanners = (banners.data ?? []).filter((b) => merchantBySlug.get(b.merchant.slug)?.openNow);
    const activeOffers = (offers.data ?? []).filter((o) => merchantBySlug.get(o.merchant.slug)?.openNow);
    return { openMerchants, favorites, activeBanners, activeOffers, merchantBySlug };
  }, [merchants.data, placeIds, banners.data, offers.data]);

  // Potenciados (ADR 0140): dos primeros en la lista, acá y en cada rubro, con una tarjeta más grande. Ni al
  // buscar ni al cambiar el orden: ahí manda lo que pidió la persona.
  const [now] = useState(() => Date.now());
  const boosting = !searching && !directory && sort === "suggested";
  const { boosted, rest } = useMemo(() => (boosting ? boostedFirst(results, Math.floor(now / HOUR)) : { boosted: [], rest: results }), [boosting, results, now]);
  const shops = useMemo(() => {
    const all = merchants.data ?? [];
    // El día de acá: a las 21 en UTC ya es mañana.
    return homeShops(all, boostedFirst(all, Math.floor(now / HOUR)).boosted, new Date(now - 3 * HOUR).toISOString().slice(0, 10));
  }, [merchants.data, now]);
  const [explaining, setExplaining] = useState(false);
  const explain = useCallback(() => setExplaining(true), [setExplaining]);

  // Estables, para que las filas memoizadas no se redibujen por cosas ajenas.
  const openMerchant = useCallback((slug: string) => router.push({ pathname: "/merchant/[slug]", params: { slug } }), [router]);
  const openProduct = useCallback(
    (slug: string, productId: string) => router.push({ pathname: "/product/[slug]/[productId]", params: { slug, productId, then: "merchant" } }),
    [router],
  );
  const { mutate: setFavorite } = toggleFavorite;
  const onToggleFavorite = useCallback(
    (merchantId: string, favorite: boolean) => {
      if (requireAccount("favorite")) setFavorite({ merchantId, favorite });
    },
    [requireAccount, setFavorite],
  );

  // Medición: lo que se vende (destacados) y los bloques del inicio. Cada vista cuenta cuando el
  // bloque llega a la pantalla, no al cargar; los destacados, una vez por comercio y sesión.
  const onHome = !directory && !searching && pick === null;
  const hasPlaces = reorders.length > 0 || home.favorites.length > 0;
  const hasCategories = (homeCategories.data?.length ?? 0) > 0;
  const { merchantBySlug: bySlug } = home;
  const surface = pick === null ? "HOME" : "LIST";
  const listPlace = `list-${pick?.id ?? "home"}`;
  const openBoosted = useCallback(
    (slug: string) => {
      const m = bySlug.get(slug);
      if (m) trackFeatured(m.id, surface, "click");
      openMerchant(slug);
    },
    [bySlug, surface, openMerchant],
  );
  const openBoostedProduct = useCallback(
    (slug: string, productId: string) => {
      const m = bySlug.get(slug);
      if (m) trackFeatured(m.id, surface, "click");
      openProduct(slug, productId);
    },
    [bySlug, surface, openProduct],
  );
  const openPlace = useCallback(
    (slug: string) => {
      track("your_place_opened", { merchant_slug: slug, source: reorders.some((o) => o.merchantSlug === slug) ? "reorder" : "favorite" });
      openMerchant(slug);
    },
    [reorders, openMerchant],
  );
  useEffect(() => {
    if (onHome && hasCategories) trackOnce("home_block_viewed", { block: "categories" });
  }, [onHome, hasCategories]);
  useEffect(() => {
    if (onHome && hasPlaces && reached.has("places")) trackOnce("home_block_viewed", { block: "your_places" });
  }, [onHome, hasPlaces, reached]);
  useEffect(() => {
    if (boosted.length === 0 || !reached.has(listPlace)) return;
    if (surface === "HOME") trackOnce("home_block_viewed", { block: "featured" });
    for (const m of boosted) trackFeatured(m.id, surface, "impression");
  }, [boosted, reached, listPlace, surface]);

  // La lista no se arma entera: se dibujan `PAGE` filas y se suman más al acercarse al final.
  // Al cambiar la búsqueda o los filtros se vuelve a la primera página (la clave cambia y el conteo no vale).
  const listKey = [query, sort, localType, price, [...toggles].join("+"), pick?.id, subId, favoritesFilter, directory].join("|");
  const [paged, setPaged] = useState({ key: listKey, count: PAGE });
  const visible = paged.key === listKey ? paged.count : PAGE;
  const showMore = () => setPaged({ key: listKey, count: visible + PAGE });
  const contentHeight = useRef(0);

  // Con comercios, categorías, banners y el momento en pantalla (o su error), la entrada de marca ya puede irse.
  const firstContent = !merchants.isPending && !homeCategories.isPending && !moment.isPending && !banners.isPending;
  useEffect(() => {
    if (firstContent) markLaunchReady();
  }, [firstContent]);


  const { openMerchants, favorites, activeBanners, activeOffers, merchantBySlug } = home;
  const rubroOf = (m: CityMerchant) => categoryById.get(m.categoryId)?.name ?? null;
  const coverOf = (slug: string) => merchantBySlug.get(slug)?.coverUrl;

  // Cerca de cinco categorías en el celular, sin agrandar demasiado los íconos en tablets.
  const wideCategory = Math.min((windowWidth - space.lg - 4 * space.sm) / 4.5, 96);
  const categoryWidth = (64 + wideCategory) / 2;
  // Dos platos enteros por pantalla; en una computadora, los que entren justos (de cuatro a seis).
  const perRow = windowWidth > 1100 ? 6 : windowWidth > 900 ? 5 : 4;
  const dishWidth = desktop ? Math.floor((windowWidth - space.lg * 2 - space.md * (perRow - 1)) / perRow) : Math.min(Math.floor((windowWidth - space.lg * 2 - space.md) / 2), 220);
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
  const togglePick = (kind: "food" | "rubro", id: string) => {
    const slug = pick?.kind === kind && pick.id === id ? null : homeCategories.data?.find((c) => c.id === id)?.slug;
    if (slug) track("home_category_selected", { kind, category_slug: slug });
    setPick((cur) => (cur?.kind === kind && cur.id === id ? null : { kind, id }));
  };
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
  // En una computadora se busca desde el menú de arriba: al empezar, se deja lo elegido.
  const [wasOpen, setWasOpen] = useState(directory);
  if (wasOpen !== directory) {
    setWasOpen(directory);
    if (desktop && directory) {
      setPick(null);
      clearFilters();
    }
  }
  const asideChoices = desktop
    ? [{ id: "todo", label: "Todo", emoji: "🍽️", illustration: illustrations.todo as number, selected: !directory && pick === null, onPress: returnHome }, ...choices.map((c) => ({
        ...c,
        selected: !directory && pick?.kind === c.kind && pick.id === c.id,
        onPress: () => {
          setHomeSearch({ query: "", open: false });
          scroll.current?.scrollTo({ y: 0, animated: false });
          togglePick(c.kind, c.id);
        },
      }))]
    : [];
  const browsing = !directory && !searching && pick === null;
  const hideSearch = isWeb && !desktop && !directory && webSearchHidden;
  // Solo opciones que hacen algo: «Más rápidos» con tiempos cargados; las de calificación con alguna pública.
  const anyRated = (merchants.data ?? []).some((m) => m.rating !== null);
  const sorts = ALL_SORTS.filter(
    (s) => (s.id !== "fastest" || (merchants.data ?? []).some((m) => m.prepMinutes != null)) && (s.id !== "rating" || anyRated),
  );
  const toggles_ = TOGGLES.filter((tg) => tg.id !== "topRated" || anyRated);
  // Pedido terminado sin calificar (el más reciente), para el aviso del inicio.
  const toRate = (accountOrders.data ?? []).find((o) => o.ratableUntil !== null);
  const listTitle = searching ? (merchants.isPending || merchants.isError ? "Resultados" : results.length + (results.length === 1 ? " resultado" : " resultados")) : pick ? "Comercios" : "Todos los comercios";
  const categoryTitle = sub?.name ?? foodTypeName ?? rubroName ?? "";
  const inType = (merchants.data ?? []).filter((m) => !subId || sells(m, subId));
  const openCount = inType.filter((m) => m.openNow).length;
  const categorySummary = merchants.data && inType.length > 0
    ? `${inType.length} ${inType.length === 1 ? "comercio" : "comercios"}, ${openCount === 0 ? (inType.length === 1 ? "cerrado ahora" : "ninguno abierto ahora") : openCount === inType.length ? (openCount === 1 ? "abierto ahora" : "todos abiertos ahora") : `${openCount} ${openCount === 1 ? "abierto" : "abiertos"} ahora`}`
    : null;
  const chosen = choices.find((c) => c.id === selectedRubro?.id);
  const typeTiles: TypeTile[] = selectedRubro && subcategories.length > 0
    ? [
        { id: null, label: "Todo", illustration: chosen?.illustration, selected: !subId, onPress: () => setSub(null) },
        ...subcategories.map((c) => ({
          id: c.id,
          slug: c.slug,
          label: c.name,
          photo: photos.get(c.id),
          selected: subId === c.id,
          onPress: () => {
            if (subId === c.id) return setSub(null);
            track("home_subcategory_selected", { category_slug: selectedRubro.slug, subcategory_slug: c.slug });
            setSub({ pick: selectedRubro.id, id: c.id });
          },
        })),
      ]
    : [];

  return (
    <SafeAreaView edges={["top"]} style={[styles.screen, { backgroundColor: t.background }]}>
      {!desktop && <GetAppBar />}
      <AsideWidth value={aside}>
      <View style={desktop ? styles.columns : styles.screen}>
      {desktop && <HomeAside choices={asideChoices} />}
      <ScrollView
        ref={scroll}
        style={{ flex: 1, backgroundColor: t.background }}
        contentContainerStyle={[styles.content, desktop && styles.contentDesktop, desktop && !browsing && { paddingTop: space.lg }]}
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
          if (atTop !== y <= AT_TOP) setAtTop(y <= AT_TOP);
          if (isWeb && !directory) {
            const delta = y - searchScrollAnchor.current;
            if (y === 0 || Math.abs(delta) >= 6) {
              searchScrollAnchor.current = y;
              // Cerca del inicio está en su lugar: esconderlo dejaría un hueco entre la ubicación y lo de abajo.
              setWebSearchHidden(delta > 0 && y > headerHeight.current + SEARCH_HEIGHT);
            }
          } else {
            searchScrollAnchor.current = y;
          }
          checkReached();
          if (visible < results.length && y + viewport.current.height > contentHeight.current - viewport.current.height * 1.5) showMore();
        }}
        onContentSizeChange={(_w, h) => { contentHeight.current = h; }}
        scrollEventThrottle={16}
        refreshControl={
          <RefreshControl
            refreshing={merchants.isRefetching}
            onRefresh={() => void Promise.all([merchants.refetch(), homeCategories.refetch(), dishes.refetch(), popularProducts.refetch(), accountOrders.refetch(), banners.refetch(), offers.refetch(), moment.refetch(), customerFavorites.refetch()])}
            tintColor={t.primary}
          />
        }
      >
        {/* Encabezado: dónde entregamos + avisos. En una computadora está en el menú de arriba. */}
        <View style={[styles.header, desktop && styles.hidden]} onLayout={(e) => (headerHeight.current = e.nativeEvent.layout.height)}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={address ? `Pedís desde ${addressTitle(address)}: ${address.line}. Cambiar` : `Elegí desde dónde pedís en ${CITY.name}`}
            onPress={() => router.push("/address")}
            hitSlop={8}
            style={styles.where}
          >
            <Text style={[styles.whereText, { color: t.text }]} numberOfLines={1}>
              {address ? `${addressTitle(address)} · ${address.line}` : CITY.name}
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
          style={[styles.searchBar, { backgroundColor: t.background }, desktop && styles.hidden, isWeb && webSlide(reduced), hideSearch && styles.searchBarHidden]}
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

        {/* Publicidad (ADR 0048, ADR 0140): los banners que compone la app con la foto del comercio. */}
        {browsing && activeBanners.length > 0 && (
          <View onLayout={(e) => place("ads", e)}>
            <BannerCarousel banners={activeBanners} onScreen={reached.has("ads")} onExplain={explain} onOpen={(slug, productId) => (productId ? openProduct(slug, productId) : openMerchant(slug))} />
          </View>
        )}

        {/* Tipos de comida y rubros, en una sola fila */}
        {!directory && (
          <>
            {/* Sin título: es una fila permanente y la ilustración ya dice qué es (menos alto, más inicio a la vista). */}
            {!desktop && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.fixedRow} contentContainerStyle={[styles.row, styles.categories]} accessibilityLabel="Categorías">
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
            )}
            {pick && !searching && <CategoryHeader title={categoryTitle} summary={categorySummary} loading={merchants.isPending} />}
            {typeTiles.length > 0 && <TypeTiles key={`types-${pick?.id}`} label={`Subcategorías de ${rubroName}`} tiles={typeTiles} />}
            {typeTiles.length === 0 && selectedRubro && !searching && typesLoading && <TypeTilesSkeleton />}
            {pick && !searching && (
              <Fragment key={`products-${subId ?? pick.id}`}>
                {categoryLoading && inCategory.deals.length === 0 && expectDeals && <ProductSectionSkeleton dishWidth={dishWidth} />}
                <ProductSection title="En oferta" products={inCategory.deals} dishWidth={dishWidth} onOpen={openProduct} />
                {/* Productos sueltos solo si eligió un tipo («Pizzas»): en el rubro entero tapaban a los comercios (ADR 0140). */}
                {(subId || foodTypeId) && <ProductSection title={selectedRubro?.slug === "gastronomia" ? "Platos" : "Productos"} products={inCategory.rest} dishWidth={dishWidth} onOpen={openProduct} />}
              </Fragment>
            )}
          </>
        )}

        {/* 1. Qué como ahora: la campaña de la ciudad o la colección de la hora. De madrugada, quién está abierto. */}
        {browsing && moment.data && <MomentSection key={moment.data.campaignId ?? moment.data.title} moment={moment.data} offers={cityOffers} dishWidth={dishWidth} openCount={merchants.data ? openMerchants.length : null} cityName={CITY.name} />}
        {browsing && !moment.isPending && !moment.data && (
          <MerchantShelf
            title="Abiertos ahora"
            lede={`Los que atienden a esta hora en ${CITY.name}.`}
            merchants={openMerchants}
            icon="store"
            note={rubroOf}
            onOpen={openMerchant}
          />
        )}

        {/* 2. Lo tuyo: repetir un pedido, tus favoritos y calificar el último (ADR 0031). */}
        {browsing && (
          <View onLayout={(e) => place("places", e)}>
            <YourPlaces
              orders={reorders}
              favorites={favorites}
              bySlug={merchantBySlug}
              favoriteIds={placeIds}
              onOpen={openPlace}
              onSeeFavorites={() => router.push({ pathname: "/favorites" } as never)}
            />
          </View>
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

        {/* 3. Los más pedidos o, hasta que haya pedidos, los del día (ADR 0140). De madrugada ya están en «Abiertos ahora». */}
        {browsing && !moment.isPending && shops && (shops.kind === "popular" || moment.data) && (
          <MerchantShelf
            title={shops.kind === "popular" ? `Populares en ${CITY.name}` : "Para conocer hoy"}
            merchants={shops.merchants}
            icon="store"
            note={rubroOf}
            onOpen={openMerchant}
          />
        )}

        {/* 4. Pagar menos (ADR 0030): con pocas ofertas no hay sección, se ven en cada comercio. */}
        {browsing && activeOffers.length >= MIN_OFFERS && (
          <View onLayout={(e) => place("offers", e)}>
            <OfferRow title="Hoy pagás menos" offers={activeOffers} onScreen={reached.has("offers")} coverOf={coverOf} onOpen={openMerchant} onOpenProduct={openProduct} />
          </View>
        )}

        {/* Comercios: una sola lista, con orden y filtros en una fila deslizable */}
        {exploring && activeOffers.length > 0 && (
          <View onLayout={(e) => place("search-offers", e)}>
            <OfferRow title="Hoy pagás menos" offers={activeOffers} onScreen={reached.has("search-offers")} coverOf={coverOf} onOpen={openMerchant} onOpenProduct={openProduct} />
          </View>
        )}
        {searching && isAlcoholicProduct(query) && <AgeNotice text="Las bebidas con alcohol son solo para mayores de 18." />}
        {exploring && discoveryTerms.length > 0 && (
          <>
            <SectionHeader title="Ideas para buscar" />
            <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} style={styles.fixedRow} contentContainerStyle={styles.chips}>
              {discoveryTerms.map((term) => <FilterChip key={term} label={term} icon="search" onPress={() => chooseTerm(term)} />)}
            </ScrollView>
          </>
        )}
        {!exploring && (
          <>
            {!searching && <SectionHeader title={listTitle} />}
            {toggleFavorite.isError && <Text accessibilityRole="alert" style={{ color: t.danger, marginHorizontal: space.lg }}>No pudimos actualizar tus favoritos. Probá de nuevo.</Text>}
            <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} style={styles.fixedRow} contentContainerStyle={styles.chips}>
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
                <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} style={styles.fixedRow} contentContainerStyle={styles.chips}>
                  {suggestions.map((term) => <FilterChip key={term} label={term} onPress={() => chooseTerm(term)} />)}
                </ScrollView>
              </>
            )}
            {searching && <SectionHeader title={listTitle} />}
            {merchants.isPending ? (
              <View style={[styles.state, styles.list]}>
                <MerchantListSkeleton />
              </View>
            ) : merchants.isError ? (
              <View style={styles.state}>
                <ErrorState message="No pudimos cargar los comercios. Revisá tu conexión." onRetry={() => void merchants.refetch()} />
              </View>
            ) : (
              // La clave cambia con la categoría: los potenciados cuentan su vista al llegar acá, una vez en cada lugar.
              <View key={listPlace} onLayout={(e) => place(listPlace, e)}>
              {boosted.length > 0 && (
                <View style={[styles.boosted, columns > 1 && styles.boostedRow]}>
                  {boosted.map((m) => (
                    <View key={m.id} style={columns > 1 && styles.boostedCell}>
                      <BoostedCard
                        merchant={m}
                        categorySlug={categoryById.get(m.categoryId)?.slug}
                        favorite={favoriteIds.has(m.id)}
                        favoritePending={toggleFavorite.isPending && toggleFavorite.variables?.merchantId === m.id}
                        onToggleFavorite={onToggleFavorite}
                        onOpen={openBoosted}
                        onOpenProduct={openBoostedProduct}
                        onExplain={explain}
                      />
                    </View>
                  ))}
                </View>
              )}
              <View style={[styles.list, columns > 1 && styles.grid, desktop && styles.gridBoxed]}>
                {results.length === 0 ? (
                  <EmptyResults
                    message={
                      searching
                        ? `No hay comercios que coincidan con «${query.trim()}».`
                        : favoritesFilter && favoriteIds.size === 0
                          ? "Todavía no guardaste favoritos. Tocá el corazón de un comercio para guardarlo."
                          : filtersActive
                          ? "Ningún comercio cumple esos filtros ahora."
                          : foodTypeName
                            ? `Todavía nadie vende ${foodTypeName.toLowerCase()} en ${CITY.name}. Probá con otra opción.`
                            : rubroName
                              ? `Todavía no hay comercios de ${rubroName.toLowerCase()} en ${CITY.name}.`
                              : `Todavía no hay comercios en ${CITY.name}.`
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
                  rest.slice(0, visible).map((m) => (
                    <View key={m.id} style={columns > 1 ? { width: `${100 / columns}%`, ...(desktop ? { padding: GAP } : { paddingRight: space.xl }) } : undefined}>
                    <MerchantRow
                      boxed={desktop}
                      merchant={m}
                      categorySlug={categoryById.get(m.categoryId)?.slug}
                      categoryName={categoryById.get(m.categoryId)?.name}
                      favorite={favoriteIds.has(m.id)}
                      favoritePending={toggleFavorite.isPending && toggleFavorite.variables?.merchantId === m.id}
                      onToggleFavorite={onToggleFavorite}
                      onOpen={openMerchant}
                    />
                    </View>
                  ))
                )}
              </View>
              </View>
            )}
          </>
        )}
        <WebFooter />
      </ScrollView>
      </View>
      </AsideWidth>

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
      <BoostSheet visible={explaining} onClose={() => setExplaining(false)} />
    </SafeAreaView>
  );
}

/** Lo que ocupa el buscador, con su aire. */
const SEARCH_HEIGHT = 66;
/** En la web se esconde corriéndose hacia arriba, como en la app; `transition` no está en los tipos de React Native. */
const webSlide = (reduced: boolean) => ({ transitionProperty: "transform", transitionDuration: reduced ? "0ms" : "200ms", transitionTimingFunction: "cubic-bezier(0.23, 1, 0.32, 1)" }) as object;

/** Media separación entre las tarjetas de comercios. */
const GAP = 6;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  columns: { flex: 1, flexDirection: "row" },
  gridBoxed: { marginRight: 0, paddingHorizontal: space.lg - GAP },
  content: { flexGrow: 1, paddingBottom: space.xl * 2 },
  contentDesktop: { paddingBottom: space.lg },

  header: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, paddingTop: space.md },
  where: { flex: 1, flexDirection: "row", alignItems: "center", gap: 4 },
  whereText: { fontSize: 16, fontWeight: "700", flexShrink: 1 },
  bell: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", borderWidth: StyleSheet.hairlineWidth },
  bellDot: { position: "absolute", top: 9, right: 10, width: 10, height: 10, borderRadius: radius.pill, borderWidth: 2 },

  searchBar: { height: SEARCH_HEIGHT, paddingVertical: space.sm },
  searchBarHidden: { transform: [{ translateY: -SEARCH_HEIGHT }] },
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


  row: { gap: space.md, paddingHorizontal: space.lg, paddingVertical: 4 },

  categories: { gap: space.sm, marginTop: space.md },

  rateNudge: { marginHorizontal: space.lg, marginTop: space.lg, borderRadius: radius.md, padding: space.md, gap: 4 },
  rateNudgeTitle: { fontSize: 15, fontWeight: "700" },
  rateNudgeStars: { flexDirection: "row", gap: space.sm },
  rateNudgeStar: { fontSize: 32, lineHeight: 38 },


  /** Con pocos resultados sobra alto, y una fila horizontal se estiraría para llenarlo. */
  fixedRow: { flexGrow: 0 },
  chips: { gap: space.sm, paddingHorizontal: space.lg, paddingBottom: space.sm },

  state: { paddingVertical: space.xl * 2 },
  boosted: { gap: space.lg, paddingHorizontal: space.lg, paddingBottom: space.md },
  boostedRow: { flexDirection: "row", gap: GAP * 2, paddingBottom: GAP },
  boostedCell: { flex: 1, minWidth: 0 },
  list: { paddingHorizontal: space.lg },
  // El aire entre columnas lo pone cada comercio a su derecha: el último sobra y se compensa acá.
  grid: { flexDirection: "row", flexWrap: "wrap", marginRight: -space.xl },
  hidden: { display: "none" },

});
