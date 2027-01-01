import { createHmac, randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { loadConfig } from "../src/config";
import { createWhatsAppSender, type WhatsAppResult } from "../src/modules/whatsapp/client";
import { validHookSignature } from "../src/modules/whatsapp/signatures";
import { createTestContext, type TestContext } from "./helpers";

const HOOK_KEY = Buffer.from("clave-del-hook-de-supabase");
const ANA = "5493491555123";

let ctx: TestContext;
let codes: { phone: string; code: string }[] = [];
let result: WhatsAppResult = { ok: true };
const sender = {
  sendLoginCode: async (phone: string, code: string) => (codes.push({ phone, code }), result),
};

beforeAll(async () => {
  ctx = await createTestContext({}, { whatsapp: { sender, hookSecret: `v1,whsec_${HOOK_KEY.toString("base64")}` } });
});
afterAll(() => ctx.close());
beforeEach(() => {
  codes = [];
  result = { ok: true };
});

const hook = (body: object, opts: { key?: Buffer; at?: number } = {}) => {
  const raw = JSON.stringify(body);
  const timestamp = String(Math.floor((opts.at ?? Date.now()) / 1000));
  const signature = createHmac("sha256", opts.key ?? HOOK_KEY).update(`msg_1.${timestamp}.${raw}`).digest("base64");
  return ctx.app.inject({
    method: "POST", url: "/v1/webhooks/supabase/send-sms", payload: raw,
    headers: { "content-type": "application/json", "webhook-id": "msg_1", "webhook-timestamp": timestamp, "webhook-signature": `v1,${signature}` },
  });
};

describe("código de ingreso", () => {
  const body = (phone: string) => ({ user: { id: randomUUID(), phone }, sms: { otp: "561166" } });
  it("manda por WhatsApp el código que generó Supabase", async () => {
    expect((await hook(body(ANA))).statusCode).toBe(200);
    expect(codes).toEqual([{ phone: `+${ANA}`, code: "561166" }]);
  });
  it("rechaza una firma ajena o vieja", async () => {
    expect((await hook(body(ANA), { key: Buffer.from("otra") })).statusCode).toBe(401);
    expect((await hook(body(ANA), { at: Date.now() - 600_000 })).statusCode).toBe(401);
    expect(codes).toEqual([]);
  });
  it("no manda códigos a otros países", async () => {
    for (const phone of ["13333631280", "59899123456", "543491555123"]) expect((await hook(body(phone))).statusCode).toBe(400);
    expect(codes).toEqual([]);
  });
  it("si WhatsApp falla, Supabase se entera", async () => {
    result = { ok: false, error: "caído" };
    const res = await hook(body(ANA));
    expect(res.statusCode).toBe(500);
    expect(res.json().error.http_code).toBe(500);
  });
  it("la firma cumple el estándar (ejemplo oficial de Standard Webhooks)", () => {
    const headers = { "webhook-id": "msg_p5jXN8AQM9LWM0D4loKWxJek", "webhook-timestamp": "1614265330", "webhook-signature": "v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=" };
    expect(validHookSignature('{"test": 2432232314}', headers, "v1,whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw", 1614265330_000)).toBe(true);
  });
});

it("lo que sale tiene el formato que pide Meta", async () => {
  const sent: { url: string; body: unknown }[] = [];
  const client = createWhatsAppSender({
    accessToken: "t", phoneNumberId: "111",
    fetch: (async (url: string, init: RequestInit) => (sent.push({ url, body: JSON.parse(init.body as string) }), new Response("{}"))) as unknown as typeof fetch,
  });
  await client.sendLoginCode(`+${ANA}`, "561166");
  expect(sent[0]).toMatchObject({
    url: expect.stringMatching(/\/111\/messages$/),
    body: { to: ANA, type: "template", template: { name: "codigo_de_ingreso", language: { code: "es_AR" }, components: [{ type: "body" }, { type: "button", sub_type: "url", index: "0", parameters: [{ text: "561166" }] }] } },
  });
});

describe("sin configurar", () => {
  const base = { DATABASE_URL: "postgres://x" };
  const all = { WHATSAPP_ACCESS_TOKEN: "x".repeat(30), WHATSAPP_PHONE_NUMBER_ID: "111", SUPABASE_SMS_HOOK_SECRET: "v1,whsec_abcd" };
  it("queda apagado; a medias no arranca; completo se enciende", () => {
    expect(loadConfig({ ...base, WHATSAPP_ACCESS_TOKEN: "" }).whatsapp).toBeNull();
    expect(() => loadConfig({ ...base, WHATSAPP_PHONE_NUMBER_ID: "111" })).toThrow(/van juntas/);
    expect(loadConfig({ ...base, ...all }).whatsapp).toEqual({ accessToken: "x".repeat(30), phoneNumberId: "111", hookSecret: "v1,whsec_abcd" });
  });
  it("la ruta responde 503 y el resto de la API sigue leyendo JSON", async () => {
    const off = await createTestContext();
    try {
      expect((await off.app.inject({ method: "POST", url: "/v1/webhooks/supabase/send-sms", payload: {} })).statusCode).toBe(503);
      const other = await off.app.inject({ method: "POST", url: "/v1/public/interest", payload: { audience: "CUSTOMER" } });
      expect(other.json().error.code).toBe("VALIDATION_ERROR");
    } finally {
      await off.close();
    }
  });
});
