import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { emailOutbox, merchantListingSettings, merchants, notificationOutbox } from "../src/db/schema";
import { type EmailMessage, processEmailOutbox } from "../src/modules/notifications/email";
import { bearer, createTestContext, type TestContext } from "./helpers";

/** Avisos del alta (ADR 0121): al admin cuando llega, al dueño cuando se resuelve. */

let ctx: TestContext;
let admin: string;
let owner: string;
let merchantId: string;
const PANEL = "https://panel.test";

const post = (url: string, token: string, payload: Record<string, unknown> = {}) => ctx.app.inject({ method: "POST", url, headers: bearer(token), payload });
const review = (what: "approve" | "reject", payload = {}) => post(`/v1/admin/merchants/${merchantId}/${what}`, admin, payload);
const submit = () => post(`/v1/merchants/${merchantId}/submit`, owner);
const pushes = () => ctx.db.select().from(notificationOutbox);

async function sentEmails(): Promise<EmailMessage[]> {
  const sent: EmailMessage[] = [];
  await processEmailOutbox(ctx.db, { send: async (m) => (sent.push(m), { ok: true, id: "x" }) }, { appUrl: null, panelUrl: PANEL });
  return sent;
}

beforeAll(async () => {
  ctx = await createTestContext();
  admin = await ctx.adminToken();
  owner = (await ctx.tokenFor({ email: "ana@test.local" })).token;
  const cityId = (await post("/v1/admin/cities", admin, { name: "Tostado", province: "Santa Fe" })).json().id;
  const categoryId = (await post("/v1/admin/categories", admin, { kind: "MERCHANT", name: "Comida" })).json().id;
  merchantId = (await post("/v1/merchants", owner, { displayName: "Tortas <Ana>", legalName: "Ana Gómez", taxId: "12.345.678", categoryId, contactPhone: "3491 123456" })).json().id;
  const branchId = (await post(`/v1/merchants/${merchantId}/branches`, owner, { name: "Centro", cityId, addressLine: "San Martín 123", acceptsPickup: true, acceptsDelivery: false })).json().id;
  await ctx.app.inject({
    method: "PUT",
    url: `/v1/merchants/${merchantId}/branches/${branchId}/hours`,
    headers: bearer(owner),
    payload: { ranges: [{ weekday: 1, opensAt: "09:00", closesAt: "13:00" }] },
  });
  await ctx.placeholderProduct(merchantId);
});
afterAll(() => ctx.close());
beforeEach(async () => {
  await ctx.db.delete(emailOutbox);
  await ctx.db.delete(notificationOutbox);
  await ctx.db.update(merchants).set({ status: "DRAFT" }).where(eq(merchants.id, merchantId));
});

describe("avisos del alta de un comercio", () => {
  it("al enviarlo, avisa al admin; el dueño no recibe nada", async () => {
    expect((await submit()).statusCode).toBe(200);
    expect(await pushes()).toMatchObject([
      { kind: "MERCHANT_SUBMITTED", audience: "ADMIN", payload: { title: "Comercio nuevo para revisar", url: `/merchants/${merchantId}` } },
    ]);
    expect(await sentEmails()).toHaveLength(0);
  });

  it("rechazado: el dueño recibe el motivo y el link al alta; al reenviarlo, el admin sabe que es una corrección", async () => {
    await submit();
    expect((await review("reject", { reason: "Falta la foto <del local>" })).statusCode).toBe(200);
    const [m, ...rest] = await sentEmails();
    expect(rest).toHaveLength(0);
    expect(m!.to).toBe("ana@test.local");
    expect(m!.text).toContain("Falta la foto <del local>");
    expect(m!.html).toContain("Falta la foto &lt;del local&gt;");
    expect(m!.html).toContain(`href="${PANEL}/alta/${merchantId}"`);

    await ctx.db.delete(notificationOutbox);
    await submit();
    expect(await pushes()).toMatchObject([{ payload: { title: "Un comercio corrigió sus datos" } }]);
  });

  it("aprobado: link al panel", async () => {
    await submit();
    expect((await review("approve")).statusCode).toBe(200);
    const [m] = await sentEmails();
    expect(m!.subject).toBe("Tortas <Ana> está aprobado en Voyya");
    expect(m!.html).toContain(`href="${PANEL}/m/${merchantId}"`);
    expect(m!.text).not.toContain("Mercado Pago");
    expect((await pushes()).at(-1)).toMatchObject({ kind: "MERCHANT_REVIEWED", audience: "MERCHANT", merchantId });
  });

  it("aprobado sin Mercado Pago cuando se exige: dice que todavía no aparece", async () => {
    await ctx.db.insert(merchantListingSettings).values({ id: 1, requireCardPayment: true }).onConflictDoUpdate({ target: merchantListingSettings.id, set: { requireCardPayment: true } });
    await submit();
    await review("approve");
    const [m] = await sentEmails();
    expect(m!.text).toContain("conectar Mercado Pago");
    expect(m!.html).toContain(`href="${PANEL}/m/${merchantId}/profile"`);
  });
});
