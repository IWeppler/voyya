import type { ColorValue, StyleProp, ViewStyle } from "react-native";
import type { IconComponent, IconWeight } from "reicon-react-native";
import BagIcon from "reicon-react-native/icons/Bag";
import BankIcon from "reicon-react-native/icons/Bank";
import BanknoteIcon from "reicon-react-native/icons/Banknote";
import BellIcon from "reicon-react-native/icons/Bell";
import BicycleIcon from "reicon-react-native/icons/Bicycle";
import BoltIcon from "reicon-react-native/icons/Bolt";
import CakeIcon from "reicon-react-native/icons/Cake";
import CalendarIcon from "reicon-react-native/icons/Calendar";
import CartIcon from "reicon-react-native/icons/Cart";
import CategoryIcon from "reicon-react-native/icons/Category";
import ChatDotsIcon from "reicon-react-native/icons/ChatDots";
import CheckIcon from "reicon-react-native/icons/Check";
import ChevronDownIcon from "reicon-react-native/icons/ChevronDown";
import ChevronLeftIcon from "reicon-react-native/icons/ChevronLeft";
import ChevronRightIcon from "reicon-react-native/icons/ChevronRight";
import ClockIcon from "reicon-react-native/icons/Clock";
import CupHotIcon from "reicon-react-native/icons/CupHot";
import EnvelopeIcon from "reicon-react-native/icons/Envelope";
import ForkKnifeIcon from "reicon-react-native/icons/ForkKnife";
import HeadphonesIcon from "reicon-react-native/icons/Headphones";
import HomeIcon from "reicon-react-native/icons/Home";
import InfoCircleIcon from "reicon-react-native/icons/InfoCircle";
import LogoutIcon from "reicon-react-native/icons/Logout";
import MapIcon from "reicon-react-native/icons/Map";
import PinIcon from "reicon-react-native/icons/Pin";
import MinusIcon from "reicon-react-native/icons/Minus";
import MoreHIcon from "reicon-react-native/icons/MoreH";
import PenSquareIcon from "reicon-react-native/icons/PenSquare";
import PhoneIcon from "reicon-react-native/icons/Phone";
import PlusIcon from "reicon-react-native/icons/Plus";
import ReceiptIcon from "reicon-react-native/icons/Receipt";
import RefreshIcon from "reicon-react-native/icons/Refresh";
import SearchIcon from "reicon-react-native/icons/Search";
import SendIcon from "reicon-react-native/icons/Send";
import ShoppingBagIcon from "reicon-react-native/icons/ShoppingBag";
import SlidersIcon from "reicon-react-native/icons/Sliders";
import StoreIcon from "reicon-react-native/icons/Store";
import Trash6Icon from "reicon-react-native/icons/Trash6";
import TriangleWarningIcon from "reicon-react-native/icons/TriangleWarning";
import UserCircleIcon from "reicon-react-native/icons/UserCircle";
import XIcon from "reicon-react-native/icons/X";

/**
 * Íconos de la app: Reicon (https://reicon.dev), iguales en iOS, Android y web. Se importan de a uno
 * porque Metro no descarta lo que no se usa.
 * Se nombran por intención, no por dibujo.
 */
const ICONS = {
  home: { glyph: HomeIcon, weight: "Filled" },
  orders: { glyph: ReceiptIcon },
  cart: { glyph: ShoppingBagIcon, weight: "Filled" },
  search: { glyph: SearchIcon },
  location: { glyph: PinIcon },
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
  pickup: { glyph: BagIcon },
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
  trash: { glyph: Trash6Icon },
  cash: { glyph: BanknoteIcon },
  bank: { glyph: BankIcon },
  calendar: { glyph: CalendarIcon },
  bolt: { glyph: BoltIcon, weight: "Filled" },
  warning: { glyph: TriangleWarningIcon, weight: "Filled" },
  note: { glyph: PenSquareIcon },
  info: { glyph: InfoCircleIcon },
  bell: { glyph: BellIcon },
  person: { glyph: UserCircleIcon },
  phone: { glyph: PhoneIcon, weight: "Filled" },
  mail: { glyph: EnvelopeIcon, weight: "Filled" },
  map: { glyph: MapIcon },
  logout: { glyph: LogoutIcon },
  sync: { glyph: RefreshIcon },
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
