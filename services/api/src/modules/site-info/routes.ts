import { eq } from "drizzle-orm";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";

import type { Db } from "../../db/client";
import { errorResponses } from "../../lib/errors";
import { recordAudit } from "../audit/service";
import { authOf, requireAdmin } from "../identity/auth-plugin";
import { siteInfo } from "./schema";

const security = [{ bearerAuth: [] }];
const httpsUrl = z.url({ protocol: /^https$/ }).max(300);
const info = z.object({
  contactEmail: z.email().max(254).nullable(),
  contactPhone: z.string().trim().regex(/^\+?[0-9 ()-]{6,30}$/).nullable(),
  playStoreUrl: httpsUrl.nullable().describe("Null: la web dice «Muy pronto»"),
  appStoreUrl: httpsUrl.nullable().describe("Null: la web dice «Muy pronto en iPhone»"),
});

export const siteInfoRoutes: FastifyPluginAsyncZod<{ db: Db }> = async (app, { db }) => {
  const read = async () => {
    const [row] = await db.select().from(siteInfo).where(eq(siteInfo.id, 1));
    return {
      contactEmail: row?.contactEmail ?? null,
      contactPhone: row?.contactPhone ?? null,
      playStoreUrl: row?.playStoreUrl ?? null,
      appStoreUrl: row?.appStoreUrl ?? null,
    };
  };

  app.get(
    "/public/site-info",
    {
      config: { rateLimit: { max: 120, timeWindow: "1 minute" }, cacheSeconds: 60 },
      schema: { tags: ["site"], summary: "Contacto y tiendas de la web", response: { 200: info, ...errorResponses } },
    },
    read,
  );

  app.get("/admin/site-info", { onRequest: requireAdmin, schema: { tags: ["site"], summary: "Contacto y tiendas de la web", security, response: { 200: info, ...errorResponses } } }, read);

  app.put(
    "/admin/site-info",
    { onRequest: requireAdmin, schema: { tags: ["site"], summary: "Cambiar contacto y tiendas de la web", security, body: info, response: { 200: info, ...errorResponses } } },
    async (request) => {
      const values = { ...request.body, updatedAt: new Date() };
      await db.transaction(async (tx) => {
        await tx.insert(siteInfo).values({ id: 1, ...values }).onConflictDoUpdate({ target: siteInfo.id, set: values });
        await recordAudit(tx, { userId: authOf(request).userId, requestId: request.id }, { action: "site_info.update", entityType: "site_info", entityId: "1" });
      });
      return read();
    },
  );
};
