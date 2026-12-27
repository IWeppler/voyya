import { unwrap } from "@pedilo/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Alert } from "react-native";

import { api } from "./api";
import { useCart } from "./cart";
import { type CheckoutDraft, loadDraft, restoreDraft } from "./checkout-draft";

/**
 * «Elegir otro medio de pago» para un pedido sin pagar: lo anula (la API solo lo hace si sigue sin
 * pagar) y vuelve al checkout con todo cargado. Si el pago llegara tarde, la API lo devuelve.
 */
export function useChangePayment(orderId: string | undefined, token: string | undefined) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { cart, restore } = useCart();
  const [draft, setDraft] = useState<CheckoutDraft | null>(null);

  useEffect(() => {
    if (orderId) void loadDraft(orderId).then(setDraft);
  }, [orderId]);

  const mutation = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/v1/public/orders/{orderId}/cancel", {
          params: { path: { orderId: orderId! }, header: { "x-order-token": token! } },
          body: { reason: "Cambió el medio de pago", onlyIfUnpaid: true },
        }),
      ),
    onSuccess: () => {
      restore(draft!.cart);
      restoreDraft(draft!);
      void queryClient.invalidateQueries({ queryKey: ["order", orderId] });
      void queryClient.invalidateQueries({ queryKey: ["customer", "orders"] });
      if (router.canDismiss()) router.dismissAll();
      router.push("/cart");
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: ["order", orderId] });
      Alert.alert("No pudimos cambiar el medio de pago", "Fijate en el pedido si el pago ya entró y probá de nuevo.");
    },
  });

  const change = () => {
    if (mutation.isPending || !draft) return;
    if (!cart?.lines.length) return mutation.mutate();
    Alert.alert("¿Reemplazar el carrito?", "Volver a este pedido reemplaza los productos que cargaste después.", [
      { text: "Seguir con mi carrito", style: "cancel" },
      { text: "Reemplazar", style: "destructive", onPress: () => mutation.mutate() },
    ]);
  };

  return { canChange: Boolean(draft && token), change, changing: mutation.isPending };
}
