import type { useRouter } from "expo-router";

import { API_URL } from "./config";

/**
 * Página de pago con tarjeta (Card Payment Brick, servida por la API, ADR 0021). El token de
 * seguimiento va en el fragmento de la URL: no llega a logs. Al terminar, la página navega a
 * `pedilo://order/{id}`, que la pantalla de pago intercepta para cerrarse.
 */
export function cardPaymentUrl(orderId: string, trackingToken: string, mode?: PayMode, theme?: "light" | "dark"): string {
  // `app=1`: va dentro de la app, que ya muestra el título y el total.
  const query = ["app=1", mode && `m=${mode}`, theme && `theme=${theme}`].filter(Boolean).join("&");
  return `${API_URL}/pay/${encodeURIComponent(orderId)}?${query}#t=${encodeURIComponent(trackingToken)}`;
}

/** Con qué eligió pagar en el checkout: la cuenta de Mercado Pago o una tarjeta. */
export type PayMode = "wallet" | "card";

/** Abre el pago dentro de la app, en una hoja que sube desde abajo (ADR 0071). */
export function openCardPayment(
  router: ReturnType<typeof useRouter>,
  orderId: string,
  trackingToken: string,
  { mode, totalMinor }: { mode?: PayMode; totalMinor?: number } = {},
): void {
  router.push({ pathname: "/pay/[orderId]", params: { orderId, t: trackingToken, ...(mode && { m: mode }), ...(totalMinor && { total: String(totalMinor) }) } });
}
