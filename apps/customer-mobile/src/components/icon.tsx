import { type IllustrationName, illustrations } from "@pedilo/illustrations";
import { type ColorValue, type StyleProp, type ViewStyle } from "react-native";
import type { IconComponent, IconWeight } from "reicon-react-native";
import BankIcon from "reicon-react-native/icons/Bank";
import BanknoteIcon from "reicon-react-native/icons/Banknote";
import Notification3Icon from "reicon-react-native/icons/Notification3";
import BicycleIcon from "reicon-react-native/icons/Bicycle";
import BoltIcon from "reicon-react-native/icons/Bolt";
import BriefcaseIcon from "reicon-react-native/icons/Briefcase";
import CakeIcon from "reicon-react-native/icons/Cake";
import CalendarIcon from "reicon-react-native/icons/Calendar";
import WalletIcon from "reicon-react-native/icons/Wallet";
import CardIcon from "reicon-react-native/icons/Card";
import CartIcon from "reicon-react-native/icons/Cart";
import Cart3Icon from "reicon-react-native/icons/Cart3";
import CategoryIcon from "reicon-react-native/icons/Category";
import ChartBarIcon from "reicon-react-native/icons/ChartBar";
import ChatDotsIcon from "reicon-react-native/icons/ChatDots";
import CopyIcon from "reicon-react-native/icons/Copy";
import CheckIcon from "reicon-react-native/icons/Check";
import ChevronDownIcon from "reicon-react-native/icons/ChevronDown";
import ChevronLeftIcon from "reicon-react-native/icons/ChevronLeft";
import ChevronRightIcon from "reicon-react-native/icons/ChevronRight";
import ClockIcon from "reicon-react-native/icons/Clock";
import CupHotIcon from "reicon-react-native/icons/CupHot";
import ForkKnifeIcon from "reicon-react-native/icons/ForkKnife";
import HeadphonesIcon from "reicon-react-native/icons/Headphones";
import HeartIcon from "reicon-react-native/icons/Heart";
import Home6Icon from "reicon-react-native/icons/Home6";
import InfoCircleIcon from "reicon-react-native/icons/InfoCircle";
import LockIcon from "reicon-react-native/icons/Lock";
import LogoutIcon from "reicon-react-native/icons/Logout";
import MapIcon from "reicon-react-native/icons/Map";
import PinIcon from "reicon-react-native/icons/Pin";
import MinusIcon from "reicon-react-native/icons/Minus";
import MoreHIcon from "reicon-react-native/icons/MoreH";
import PenSquareIcon from "reicon-react-native/icons/PenSquare";
import PlusIcon from "reicon-react-native/icons/Plus";
import ReceiptIcon from "reicon-react-native/icons/Receipt";
import SearchIcon from "reicon-react-native/icons/Search";
import SendIcon from "reicon-react-native/icons/Send";
import ShareIcon from "reicon-react-native/icons/Share";
import ShieldIcon from "reicon-react-native/icons/Shield";
import SlidersIcon from "reicon-react-native/icons/Sliders";
import StarIcon from "reicon-react-native/icons/Star";
import StoreIcon from "reicon-react-native/icons/Store";
import SunIcon from "reicon-react-native/icons/Sun";
import TicketIcon from "reicon-react-native/icons/Ticket";
import Trash6Icon from "reicon-react-native/icons/Trash6";
import TriangleWarningIcon from "reicon-react-native/icons/TriangleWarning";
import UserCircleIcon from "reicon-react-native/icons/UserCircle";
import VolumeHighIcon from "reicon-react-native/icons/VolumeHigh";
import WifiOffIcon from "reicon-react-native/icons/WifiOff";
import XIcon from "reicon-react-native/icons/X";

/**
 * Íconos de la app: Reicon (https://reicon.dev), iguales en iOS, Android y web. Se importan de a uno
 * porque Metro no descarta lo que no se usa.
 * Se nombran por intención, no por dibujo.
 */
const ICONS = {
  home: { glyph: Home6Icon },
  work: { glyph: BriefcaseIcon, weight: "Filled" },
  orders: { glyph: ReceiptIcon },
  cart: { glyph: Cart3Icon },
  search: { glyph: SearchIcon },
  location: { glyph: PinIcon },
  map: { glyph: MapIcon },
  chevronDown: { glyph: ChevronDownIcon },
  chevronRight: { glyph: ChevronRightIcon },
  filter: { glyph: SlidersIcon },
  store: { glyph: StoreIcon, weight: "Filled" },
  food: { glyph: ForkKnifeIcon },
  kiosk: { glyph: CupHotIcon, weight: "Filled" },
  grocery: { glyph: CartIcon, weight: "Filled" },
  electronics: { glyph: HeadphonesIcon },
  handmade: { glyph: CakeIcon, weight: "Filled" },
  delivery: { glyph: BicycleIcon },
  pickup: { glyph: StoreIcon },
  clock: { glyph: ClockIcon },
  grid: { glyph: CategoryIcon, weight: "Filled" },
  back: { glyph: ChevronLeftIcon },
  more: { glyph: MoreHIcon },
  chat: { glyph: ChatDotsIcon, weight: "Filled" },
  send: { glyph: SendIcon, weight: "Filled" },
  add: { glyph: PlusIcon },
  remove: { glyph: MinusIcon },
  close: { glyph: XIcon },
  check: { glyph: CheckIcon },
  copy: { glyph: CopyIcon },
  trash: { glyph: Trash6Icon },
  cash: { glyph: BanknoteIcon },
  bank: { glyph: BankIcon },
  card: { glyph: CardIcon, weight: "Filled" },
  wallet: { glyph: WalletIcon },
  lock: { glyph: LockIcon, weight: "Filled" },
  calendar: { glyph: CalendarIcon },
  bolt: { glyph: BoltIcon, weight: "Filled" },
  warning: { glyph: TriangleWarningIcon, weight: "Filled" },
  note: { glyph: PenSquareIcon },
  info: { glyph: InfoCircleIcon },
  ticket: { glyph: TicketIcon },
  bell: { glyph: Notification3Icon },
  offline: { glyph: WifiOffIcon },
  sound: { glyph: VolumeHighIcon },
  contrast: { glyph: SunIcon },
  person: { glyph: UserCircleIcon },
  star: { glyph: StarIcon, weight: "Filled" },
  share: { glyph: ShareIcon },
  heart: { glyph: HeartIcon },
  heartFilled: { glyph: HeartIcon, weight: "Filled" },
  logout: { glyph: LogoutIcon },
  shield: { glyph: ShieldIcon },
  chart: { glyph: ChartBarIcon },
} satisfies Record<string, { glyph: IconComponent; weight?: IconWeight }>;

export type IconName = keyof typeof ICONS;

export function Icon({
  name,
  size = 22,
  color,
  style,
}: {
  name: IconName;
  size?: number;
  color: ColorValue;
  style?: StyleProp<ViewStyle>;
}) {
  const { glyph: Glyph, weight }: { glyph: IconComponent; weight?: IconWeight } = ICONS[name];
  return <Glyph size={size} weight={weight} color={color as string} style={style} />;
}

/** Ícono de cada rubro según su slug (los define el seed). Rubros nuevos caen en «comercio». */
/** Emoji de cada tipo de comida del inicio (ADR 0027). Uno nuevo del admin usa el plato. */
const FOOD_EMOJI: Record<string, string> = {
  hamburguesas: "🍔",
  pizzas: "🍕",
  snacks: "🍿",
  bebidas: "🥤",
  postres: "🍰",
  saludable: "🥗",
  empanadas: "🥟",
  helados: "🍦",
  sushi: "🍣",
  cafeteria: "☕",
  "lomitos-y-sandwiches": "🥪",
  milanesas: "🍽️",
  pastas: "🍝",
  parrilla: "🥩",
  cervezas: "🍺",
  panaderia: "🥐",
  minutas: "🍳",
  ensaladas: "🥗",
  guarniciones: "🍟",
  pollo: "🍗",
  picadas: "🧀",
  viandas: "🍱",
  pan: "🥖",
  "alfajores-y-budines": "🍪",
  "box-dulces": "🎁",
  "desayunos-y-meriendas": "🥐",
  "gaseosas-y-aguas": "🥤",
  jugos: "🧃",
  vinos: "🍷",
  energizantes: "⚡",
  hielo: "🧊",
  golosinas: "🍬",
  galletitas: "🍪",
  "helados-envasados": "🍦",
  almacen: "🥫",
  "lacteos-y-fiambres": "🧀",
  carnes: "🥩",
  "frutas-y-verduras": "🥦",
  panificados: "🍞",
  congelados: "🧊",
  limpieza: "🧽",
  perfumeria: "🧴",
  mascotas: "🐾",
  bebes: "🍼",
  "cuidado-personal": "🧴",
  "cremas-y-belleza": "💄",
  "primeros-auxilios": "🩹",
  "vitaminas-y-suplementos": "💪",
  "bebes-y-maternidad": "🍼",
};

/** Emoji de cada rubro para las tarjetas grandes del inicio. Uno nuevo del admin usa la tienda. */
const RUBRO_EMOJI: Record<string, string> = {
  gastronomia: "🍔",
  panaderias: "🥐",
  kioscos: "🍫",
  supermercados: "🛒",
  emprendedores: "🎁",
  heladerias: "🍦",
  farmacias: "💊",
  bebidas: "🥤",
};

/**
 * Ilustración de marca de cada rubro (packages/illustrations). Los que todavía no tienen la suya
 * (uno nuevo del admin) siguen con el emoji. Hoja 02 (ADR 0073): dos objetos por rubro, un color dominante cada uno.
 */
const RUBRO_ILLUSTRATION: Record<string, IllustrationName> = {
  gastronomia: "comida",
  panaderias: "panaderia",
  kioscos: "kiosco",
  supermercados: "almacen",
  emprendedores: "emprendedores",
  heladerias: "heladeria",
  farmacias: "farmacia",
  bebidas: "bebidas",
};

/** Ilustración de cada tipo de comida del inicio; los que no tienen la suya siguen con el emoji. */
const FOOD_ILLUSTRATION: Record<string, IllustrationName> = {
  bebidas: "bebidas",
  postres: "pasteleria",
  pasteleria: "pasteleria",
  helados: "heladeria",
  cafeteria: "cafeteria",
  panaderia: "panaderia",
};

export function foodTypeIllustration(slug: string | undefined): number | undefined {
  const name = slug ? FOOD_ILLUSTRATION[slug] : undefined;
  return name ? illustrations[name] : undefined;
}

export function rubroIllustration(slug: string | undefined): number | undefined {
  const name = slug ? RUBRO_ILLUSTRATION[slug] : undefined;
  return name ? illustrations[name] : undefined;
}

export function rubroEmoji(slug: string | undefined): string {
  return (slug && RUBRO_EMOJI[slug]) || "🏪";
}

export function foodTypeEmoji(slug: string | undefined): string {
  return (slug && FOOD_EMOJI[slug]) || "🍽️";
}

export function categoryIcon(slug: string | undefined): IconName {
  switch (slug) {
    case "gastronomia":
      return "food";
    case "kioscos":
      return "kiosk";
    case "supermercados":
      return "grocery";
    case "emprendedores":
      return "handmade";
    default:
      return "store";
  }
}
