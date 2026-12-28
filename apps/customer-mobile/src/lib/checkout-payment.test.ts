import { ApiError } from "@pedilo/api-client";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { EnteredCard } from "./card-form";
import { afterPlacing, CardRejected, createCheckoutPayment, EarlierOrderFinished, type PayChoice, type Placed, type PlacedOrder } from "./checkout-payment";

vi.mock("./config", () => ({ API_URL: "https://api.test" }));

const card = (token = "tok-1"): EnteredCard => ({
  token,
  paymentMethodId: "visa",
  issuerId: null,
  lastFour: "4242",
  payer: { email: "a@b.test", identification: { type: "DNI", number: "12345678" } },
});
const order = (id: string, over: Partial<PlacedOrder> = {}): PlacedOrder => ({
  id,
  code: id.toUpperCase(),
  createdAt: "2026-12-27T12:00:00.000Z",
  status: "PENDING_PAYMENT",
  paymentMethod: "MERCADO_PAGO",
  totalMinor: 100_000,
  merchant: { name: "Pizzería" },
  ...over,
});
const conflict = (reason: string, details: object = {}) => new ApiError(409, "CONFLICT", "no", { reason, ...details });
const APPROVED = { status: "APPROVED", statusDetail: "accredited" };
const REJECTED = { status: "REJECTED", statusDetail: "cc_rejected_insufficient_amount" };

const charge = vi.fn<(p: Placed, c: EnteredCard) => Promise<{ status: string; statusDetail: string | null }>>();
const cancelUnpaid = vi.fn<(id: string, token: string) => Promise<unknown>>();
const onCardUsed = vi.fn();
let created = 0;
const createOrder = vi.fn<() => Promise<Placed>>();
let checkout: ReturnType<typeof createCheckoutPayment>;

beforeEach(() => {
  vi.resetAllMocks();
  created = 0;
  createOrder.mockImplementation(async () => {
    created += 1;
    return { order: order(`o${created}`), trackingToken: `t${created}`, replayed: false };
  });
  cancelUnpaid.mockResolvedValue({});
  checkout = createCheckoutPayment({ charge, cancelUnpaid, onCardUsed });
});

const place = (choice: PayChoice = "CARD", body: object = { items: 1 }, withCard: EnteredCard | null = card()) =>
  checkout.place({ body, choice, card: withCard, createOrder });
const reject = async () => {
  charge.mockResolvedValueOnce(REJECTED);
  await expect(place()).rejects.toBeInstanceOf(CardRejected);
};

describe("pagar con tarjeta", () => {
  it("aprobada: queda pagado, y salir no lo anula", async () => {
    charge.mockResolvedValueOnce(APPROVED);
    expect(await place()).toMatchObject({ order: { id: "o1" }, trackingToken: "t1", paid: true });
    checkout.leave();
    expect(cancelUnpaid).not.toHaveBeenCalled();
  });

  it("el token se descarta antes de cobrar: no se usa dos veces aunque se corte", async () => {
    charge.mockImplementationOnce(async () => {
      expect(onCardUsed).toHaveBeenCalledTimes(1);
      return APPROVED;
    });
    await place();
    expect(charge).toHaveBeenCalledTimes(1);
  });

  it("en revisión: sigue desde el pedido, sin darlo por pagado", async () => {
    charge.mockResolvedValueOnce({ status: "PENDING", statusDetail: null });
    expect(await place()).toMatchObject({ paid: false });
    checkout.leave();
    expect(cancelUnpaid).not.toHaveBeenCalled();
  });

  it.each([new TypeError("Network request failed"), new ApiError(500, "INTERNAL", "x"), conflict("PAYMENT_IN_PROGRESS")])(
    "sin respuesta clara (%s) pudo haber cobrado: ni se reintenta ni se anula",
    async (err) => {
      charge.mockRejectedValueOnce(err);
      expect(await place()).toMatchObject({ order: { id: "o1" }, paid: false });
      checkout.leave();
      expect(charge).toHaveBeenCalledTimes(1);
      expect(cancelUnpaid).not.toHaveBeenCalled();
    },
  );
});

describe("rechazo y reintento", () => {
  it("explica el rechazo y el reintento cobra el mismo pedido con la tarjeta nueva", async () => {
    charge.mockResolvedValueOnce(REJECTED);
    await expect(place()).rejects.toThrow("La tarjeta no tiene fondos suficientes.");
    charge.mockResolvedValueOnce(APPROVED);
    expect(await place("CARD", { items: 1 }, card("tok-2"))).toMatchObject({ order: { id: "o1" }, paid: true });
    expect(createOrder).toHaveBeenCalledTimes(1);
    expect(charge.mock.lastCall).toMatchObject([{ trackingToken: "t1" }, { token: "tok-2" }]);
    expect(cancelUnpaid).not.toHaveBeenCalled();
  });

  it("si cambió el pedido, anula el anterior y cobra uno nuevo", async () => {
    await reject();
    charge.mockResolvedValueOnce(APPROVED);
    expect(await place("CARD", { items: 2 })).toMatchObject({ order: { id: "o2" }, paid: true });
    expect(cancelUnpaid.mock.calls).toEqual([["o1", "t1"]]);
  });

  it("que falle la anulación no frena el pedido nuevo: el anterior vence solo", async () => {
    await reject();
    cancelUnpaid.mockRejectedValueOnce(new TypeError("Network request failed"));
    charge.mockResolvedValueOnce(APPROVED);
    expect(await place("CARD", { items: 2 })).toMatchObject({ order: { id: "o2" }, paid: true });
  });

  it("salir del checkout anula el rechazado, una sola vez", async () => {
    await reject();
    checkout.leave();
    checkout.leave();
    expect(cancelUnpaid.mock.calls).toEqual([["o1", "t1"]]);
  });

  it("salir mientras se cobra el reintento no anula el pedido que se está pagando", async () => {
    await reject();
    let answer!: (r: typeof APPROVED) => void;
    charge.mockReturnValueOnce(new Promise((r) => (answer = r)));
    const retry = place();
    await vi.waitFor(() => expect(charge).toHaveBeenCalledTimes(2));
    checkout.leave();
    answer(APPROVED);
    expect(await retry).toMatchObject({ paid: true });
    expect(cancelUnpaid).not.toHaveBeenCalled();
  });

  it.each(["EXPIRED", "CANCELLED"])("si el pedido rechazado ya terminó (%s), hace uno nuevo y lo cobra con esa tarjeta", async (status) => {
    await reject();
    charge.mockRejectedValueOnce(conflict("NOT_PAYABLE", { status })).mockResolvedValueOnce(APPROVED);
    expect(await place()).toMatchObject({ order: { id: "o2" }, paid: true });
    expect(createOrder).toHaveBeenCalledTimes(2);
    expect(onCardUsed).toHaveBeenCalledTimes(2); // uno por cada «Pagar»
  });

  it("si resulta que ya estaba pagado, va a ese pedido y no hace otro", async () => {
    await reject();
    charge.mockRejectedValueOnce(conflict("NOT_PAYABLE", { status: "PLACED" }));
    expect(await place()).toMatchObject({ order: { id: "o1" } });
    expect(createOrder).toHaveBeenCalledTimes(1);
  });
});

describe("cambiar de medio", () => {
  it("de tarjeta rechazada a la cuenta de Mercado Pago: el mismo pedido, y salir no lo anula", async () => {
    await reject();
    const placed = await place("WALLET", { items: 1 }, null);
    expect(placed).toMatchObject({ order: { id: "o1" }, trackingToken: "t1", paid: false });
    expect(afterPlacing(placed, "WALLET")).toMatchObject({ openWallet: true, keepDraft: true });
    checkout.leave();
    expect(cancelUnpaid).not.toHaveBeenCalled();
    expect(charge).toHaveBeenCalledTimes(1);
  });

  it("de tarjeta rechazada a efectivo: anula el anterior y hace uno en efectivo, sin cobrar", async () => {
    await reject();
    createOrder.mockResolvedValueOnce({ order: order("o2", { status: "PLACED", paymentMethod: "CASH" }), trackingToken: "t2", replayed: false });
    expect(await place("CASH", { items: 1, paymentMethod: "CASH" })).toMatchObject({ order: { id: "o2" }, paid: false });
    expect(cancelUnpaid.mock.calls).toEqual([["o1", "t1"]]);
    expect(charge).toHaveBeenCalledTimes(1);
  });

  it.each(["MP_NOT_CONNECTED", "MP_NEEDS_REAUTH", "MP_DISABLED", "MP_UNAVAILABLE"])("el comercio no puede cobrar online (%s): se queda y propone otro medio", async (reason) => {
    charge.mockRejectedValueOnce(conflict(reason));
    await expect(place()).rejects.toThrow(/otro medio de pago/);
    checkout.leave();
    expect(cancelUnpaid).toHaveBeenCalledTimes(1);
  });
});

describe("al hacer el pedido", () => {
  it("si falla, no queda nada por anular y el error llega tal cual", async () => {
    const err = conflict("BRANCH_CLOSED");
    createOrder.mockRejectedValueOnce(err);
    await expect(place()).rejects.toBe(err);
    checkout.leave();
    expect(charge).not.toHaveBeenCalled();
    expect(cancelUnpaid).not.toHaveBeenCalled();
  });

  it("la confirmación encontró uno anterior ya terminado: avisa y no cobra", async () => {
    createOrder.mockResolvedValueOnce({ order: order("viejo", { status: "DELIVERED" }), trackingToken: "t", replayed: true });
    await expect(place()).rejects.toBeInstanceOf(EarlierOrderFinished);
    expect(charge).not.toHaveBeenCalled();
  });

  it("la confirmación encontró uno anterior ya pagado y en curso: no lo cobra otra vez", async () => {
    createOrder.mockResolvedValueOnce({ order: order("o1", { status: "PLACED" }), trackingToken: "t1", replayed: true });
    expect(await place()).toMatchObject({ order: { id: "o1" }, replayed: true });
    expect(charge).not.toHaveBeenCalled();
  });
});

describe("afterPlacing", () => {
  const cash = order("o1", { status: "PLACED", paymentMethod: "CASH" });
  it.each([
    ["efectivo", cash, false, false, "CASH", { keepDraft: false, openWallet: false, params: { celebrate: "1" } }],
    ["tarjeta aprobada", order("o1"), false, true, "CARD", { keepDraft: false, openWallet: false, params: { celebrate: "1" } }],
    ["tarjeta en revisión", order("o1"), false, false, "CARD", { keepDraft: true, openWallet: false, params: {} }],
    ["cuenta de Mercado Pago", order("o1"), false, false, "WALLET", { keepDraft: true, openWallet: true, params: {} }],
    ["recuperado tras un corte", cash, true, false, "CASH", { keepDraft: false, openWallet: false, params: { recovered: "1" } }],
  ] as const)("%s", (_name, o, replayed, paid, choice, expected) => {
    expect(afterPlacing({ order: o, replayed, paid }, choice)).toEqual(expected);
  });
});
