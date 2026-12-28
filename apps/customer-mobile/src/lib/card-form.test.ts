import { describe, expect, it, vi } from "vitest";

import { cardFormUrl, cardLabel, parseCardMessage, rejectionMessage } from "./card-form";

vi.mock("./config", () => ({ API_URL: "https://api.test" }));

const message = { type: "card", token: "tok", paymentMethodId: "debvisa", issuerId: "1", lastFour: "4242", payer: { email: "a@b.test", identification: { type: "DNI", number: "1" } } };

describe("tarjeta cargada en el checkout", () => {
  it("lee lo que manda el formulario", () => {
    const card = parseCardMessage(JSON.stringify(message))!;
    expect(card).toMatchObject({ token: "tok", issuerId: "1" });
    expect(cardLabel(card)).toBe("Visa débito terminada en 4242");
    expect(cardLabel({ ...card, paymentMethodId: "otra", lastFour: null })).toBe("Tarjeta");
  });

  it.each([undefined, 5, "", "{", "null", "{}", JSON.stringify({ ...message, type: "otro" }), JSON.stringify({ ...message, token: "" }), JSON.stringify({ ...message, payer: undefined })])(
    "ignora cualquier otro mensaje: %s",
    (data) => expect(parseCardMessage(data)).toBeNull(),
  );

  it("el correo va en el fragmento de la dirección, que no llega a los logs", () => {
    const url = new URL(cardFormUrl(1000, "dark", "a+b@c.test"));
    expect(url.search).toBe("?amount=1000&theme=dark");
    expect(url.hash).toBe("#email=a%2Bb%40c.test");
  });

  it("un motivo desconocido igual dice qué hacer", () => {
    expect(rejectionMessage("cc_rejected_bad_filled_date")).toMatch(/^El vencimiento no coincide\. Cargala de nuevo/);
    expect(rejectionMessage("nuevo")).toBe(rejectionMessage(null));
    expect(rejectionMessage(null)).toMatch(/^El pago con tarjeta fue rechazado\./);
  });
});
