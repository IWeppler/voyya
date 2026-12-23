import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";

import { courierProfiles, courierPushTokens, merchants, notificationOutbox, pushTickets, users } from "../src/db/schema";
import { type ExpoPushSender, type ExpoReceiptReader, processOutbox, processPushReceipts, type PushReceipt } from "../src/modules/notifications/service";
import { bearer, createTestContext, type TestContext } from "./helpers";

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestContext();
});
afterAll(() => ctx.close());

const MINUTE = 60_000;

it("los avisos aceptados se revisan después: se olvida el celular sin la app y se avisa si fallan", async () => {
  const headers = bearer(await ctx.adminToken());
  const post = async (url: string, payload: Record<string, unknown>) => (await ctx.app.inject({ method: "POST", url, headers, payload })).json().id as string;
  const cityId = await post("/v1/admin/cities", { name: "Tostado", province: "Santa Fe" });
  const categoryId = await post("/v1/admin/categories", { kind: "MERCHANT", name: "Kiosco", commissionCategory: "KIOSK" });
  const [merchant] = await ctx.db
    .insert(merchants)
    .values({ displayName: "Zeta", legalName: "Zeta", taxId: "20111111112", slug: "zeta", categoryId, contactPhone: "123" })
    .returning();
  const { userId } = await ctx.tokenFor();
  await ctx.db.insert(users).values({ id: userId });
  const [courier] = await ctx.db.insert(courierProfiles).values({ userId, cityId, displayName: "Reparto", phone: "3491555000", vehicle: "MOTO" }).returning();
  const tokens = ["ok", "gone", "bad", "slow"].map((n) => `ExponentPushToken[${n}]`);
  await ctx.db.insert(courierPushTokens).values(tokens.map((expoToken) => ({ courierId: courier!.id, expoToken })));
  const sender: ExpoPushSender = { send: async (token) => ({ ok: true, ticketId: `t-${token}` }) };
  await ctx.db
    .insert(notificationOutbox)
    .values({ kind: "DELIVERY_UPDATE", audience: "COURIER", merchantId: merchant!.id, courierId: courier!.id, payload: { title: "a", body: "b", url: "/", tag: "x" } });
  // Después de guardar el aviso: si la hora es anterior, todavía no le toca salir.
  const now = new Date();
  const known = new Map<string, PushReceipt>([
    [`t-${tokens[0]}`, { error: null, message: null }],
    [`t-${tokens[1]}`, { error: "DeviceNotRegistered", message: "sin app" }],
    [`t-${tokens[2]}`, { error: "InvalidCredentials", message: "Falta la clave de FCM" }],
  ]);
  const asked: string[][] = [];
  const reader: ExpoReceiptReader = {
    receipts: async (ids) => {
      asked.push(ids);
      return new Map([...known].filter(([id]) => ids.includes(id)));
    },
  };
  await processOutbox(ctx.db, null, now, 50, sender);
  expect(await ctx.db.select().from(pushTickets)).toHaveLength(4);

  // Todavía es temprano para preguntar.
  expect(await processPushReceipts(ctx.db, reader, new Date(now.getTime() + 5 * MINUTE))).toBe(0);
  expect(asked).toHaveLength(0);

  const failures: Array<Record<string, number>> = [];
  expect(await processPushReceipts(ctx.db, reader, new Date(now.getTime() + 16 * MINUTE), (e) => failures.push(e))).toBe(3);
  expect(failures).toEqual([{ InvalidCredentials: 1 }]);
  expect((await ctx.db.select().from(courierPushTokens)).map((t) => t.expoToken)).not.toContain(tokens[1]);
  expect((await ctx.db.select().from(courierPushTokens)).length).toBe(3);
  // El que no tiene resultado queda pendiente, y al día se descarta.
  expect(await ctx.db.select().from(pushTickets)).toMatchObject([{ id: `t-${tokens[3]}` }]);
  const alerts = () => ctx.db.select().from(notificationOutbox).where(eq(notificationOutbox.kind, "PUSH_FAILING"));
  expect(await alerts()).toMatchObject([{ audience: "ADMIN" }]);

  // Otra tanda que falla enseguida no repite la alerta.
  await ctx.db.insert(pushTickets).values({ id: `t-${tokens[2]}`, expoToken: tokens[2]!, checkAt: now });
  await processPushReceipts(ctx.db, reader, new Date(now.getTime() + 20 * MINUTE));
  expect(await alerts()).toHaveLength(1);
  await processPushReceipts(ctx.db, reader, new Date(now.getTime() + 25 * 60 * MINUTE));
  expect(await ctx.db.select().from(pushTickets)).toHaveLength(0);
});
