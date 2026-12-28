import { ApiError, type Order } from "@pedilo/api-client";
import { isOrderFinal } from "@pedilo/domain";

import { type EnteredCard, rejectionMessage } from "./card-form";

/**
 * Qué pasa con el pedido y la tarjeta al tocar «Pagar» (ADR 0071): el rechazo, el reintento y el cambio
 * de medio. Sin pantalla ni red, para poder probarlo; `cart.tsx` le pasa cómo hablar con la API.
 */

/** Cómo eligió pagar. La cuenta de Mercado Pago y la tarjeta son el mismo medio para la API. */
export type PayChoice = "WALLET" | "CARD" | "CASH" | "TRANSFER";

/** Lo que el checkout usa del pedido recién hecho. */
export type PlacedOrder = Pick<Order, "id" | "code" | "createdAt" | "status" | "paymentMethod" | "totalMinor"> & { merchant: { name: string } };

export interface Placed {
  order: PlacedOrder;
  trackingToken: string;
  /** La API devolvió un pedido que ya había entrado con esta misma confirmación (ADR 0114). */
  replayed: boolean;
}

/** La tarjeta no pasó: el pedido queda esperando y se cobra con la siguiente. */
export class CardRejected extends Error {}

/** La confirmación encontró un pedido anterior que ya terminó (ADR 0114): no se hizo ninguno nuevo. */
export class EarlierOrderFinished extends Error {
  constructor(readonly placed: Placed) {
    super("EARLIER_ORDER_FINISHED");
  }
}

/** El comercio no puede cobrar online: la API lo avisa antes de intentar el cobro. */
const CARD_UNAVAILABLE: Record<string, string> = {
  MP_NOT_CONNECTED: "El comercio no puede cobrar con Mercado Pago en este momento. Elegí otro medio de pago.",
  MP_NEEDS_REAUTH: "El comercio no puede cobrar con Mercado Pago en este momento. Elegí otro medio de pago.",
  MP_DISABLED: "El pago online no está disponible en este momento. Elegí otro medio de pago.",
  MP_UNAVAILABLE: "Mercado Pago no responde. Probá en unos minutos o elegí otro medio de pago.",
};

export interface PaymentPorts {
  charge(placed: Placed, card: EnteredCard): Promise<{ status: string; statusDetail: string | null }>;
  /** Anula el pedido solo si sigue sin pagar. */
  cancelUnpaid(orderId: string, trackingToken: string): Promise<unknown>;
  /** El token de la tarjeta sirve una sola vez: se descarta antes de intentar el cobro. */
  onCardUsed(): void;
}

export interface PlaceInput {
  /** Lo que se manda a la API: si cambia después de un rechazo, el pedido anterior ya no sirve. */
  body: object;
  choice: PayChoice;
  card: EnteredCard | null;
  createOrder(): Promise<Placed>;
}

const errorDetails = (err: unknown) => (err instanceof ApiError ? ((err.details ?? {}) as { reason?: string; status?: string }) : {});

/** Uno por visita al checkout: recuerda el pedido cuya tarjeta fue rechazada. */
export function createCheckoutPayment(ports: PaymentPorts) {
  let unpaid: (Placed & { signature: string }) | null = null;
  const cancel = (p: Placed) => ports.cancelUnpaid(p.order.id, p.trackingToken).catch(() => {}); // Si no se pudo, vence solo.

  async function place({ body, choice, card, createOrder }: PlaceInput): Promise<Placed & { paid: boolean }> {
    const signature = JSON.stringify(body);
    if (unpaid && unpaid.signature !== signature) {
      await cancel(unpaid);
      unpaid = null;
    }
    const newOrder = async () => {
      const created = await createOrder();
      // Una confirmación anterior había llegado y ese pedido ya terminó: lo de ahora es otro pedido.
      if (created.replayed && isOrderFinal(created.order.status)) throw new EarlierOrderFinished(created);
      return created;
    };
    // Desde acá ese pedido se está pagando o sigue en su pantalla (por ejemplo, para pagarlo en Mercado Pago):
    // salir del checkout ya no lo anula. Solo otro rechazo lo vuelve a dejar pendiente.
    const retrying = unpaid;
    unpaid = null;
    let placed: Placed = retrying ? { order: retrying.order, trackingToken: retrying.trackingToken, replayed: false } : await newOrder();
    if (choice !== "CARD" || !card || placed.order.status !== "PENDING_PAYMENT") return { ...placed, paid: false };

    ports.onCardUsed();
    let result = await tryCharge(placed, card);
    if (result === "ENDED" && retrying) {
      // Venció mientras cargaba otra tarjeta: la API lo avisa sin usarla, así que se cobra un pedido nuevo.
      placed = await newOrder();
      if (placed.order.status !== "PENDING_PAYMENT") return { ...placed, paid: false };
      result = await tryCharge(placed, card);
    }
    if (typeof result === "object") {
      unpaid = { ...placed, signature };
      throw new CardRejected(result.rejected);
    }
    return { ...placed, paid: result === "PAID" };
  }

  /** `UNKNOWN`: en revisión o sin respuesta clara; pudo haber cobrado, así que se sigue desde el pedido. */
  async function tryCharge(placed: Placed, card: EnteredCard): Promise<"PAID" | "UNKNOWN" | "ENDED" | { rejected: string }> {
    try {
      const payment = await ports.charge(placed, card);
      if (payment.status === "REJECTED") return { rejected: rejectionMessage(payment.statusDetail) };
      return payment.status === "APPROVED" ? "PAID" : "UNKNOWN";
    } catch (err) {
      const { reason, status } = errorDetails(err);
      if (reason === "PAYMENT_FAILED") return { rejected: rejectionMessage(null) };
      if (reason && CARD_UNAVAILABLE[reason]) return { rejected: CARD_UNAVAILABLE[reason] };
      return reason === "NOT_PAYABLE" && (status === "EXPIRED" || status === "CANCELLED") ? "ENDED" : "UNKNOWN";
    }
  }

  return {
    place,
    /** Salió del checkout sin pagar: el pedido rechazado no queda esperando. */
    leave(): void {
      if (unpaid) void cancel(unpaid);
      unpaid = null;
    },
  };
}

/** Qué hace la app con el pedido recién hecho. */
export function afterPlacing({ order, replayed, paid }: Pick<Placed, "order" | "replayed"> & { paid: boolean }, choice: PayChoice) {
  const waiting = order.status === "PENDING_PAYMENT" && !paid;
  return {
    /** Falta pagar: se guarda el checkout por si quiere otro medio. */
    keepDraft: waiting,
    /** Con la cuenta de Mercado Pago el pago se termina allá. */
    openWallet: waiting && choice === "WALLET",
    // Con efectivo o transferencia el pedido ya está hecho: se celebra al llegar al seguimiento.
    // Con tarjeta se celebra cuando el pago se aprueba (lo ve la pantalla del pedido).
    params: replayed ? { recovered: "1" } : paid || order.paymentMethod !== "MERCADO_PAGO" ? { celebrate: "1" } : {},
  };
}
