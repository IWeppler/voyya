import { useMerchantMenu } from "@/lib/api";
import { useCart } from "@/lib/cart";
import { cartDiscount } from "@/lib/cart-discount";

/** Lo que suman los productos del carrito, ya con la oferta del comercio: lo que dicen los botones «Ver pedido». */
export function useCartTotal(): number {
  const { cart, subtotalMinor } = useCart();
  const menu = useMerchantMenu(cart?.merchantSlug ?? "");
  return subtotalMinor - (cartDiscount(menu.data?.offers ?? [], cart?.lines ?? [])?.discountMinor ?? 0);
}
