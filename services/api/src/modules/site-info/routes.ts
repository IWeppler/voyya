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

const opening = z.object({ open: z.boolean().describe("La web muestra el catálogo; si no, «Muy pronto»") });
const site = info.extend(opening.shape);

const build = z.number().int().min(1).max(2_100_000_000).nullable();
const appVersions = z.object({
  minCustomerBuild: build.describe("App de clientes: build de Android más viejo que sigue andando. Null: todos"),
  minCourierBuild: build.describe("App de repartidores: build de Android más viejo que sigue andando. Null: todos"),
});

export const siteInfoRoutes: FastifyPluginAsyncZod<{ db: Db }> = async (app, { db }) => {
  const read = async () => {
    const [row] = await db.select().from(siteInfo).where(eq(siteInfo.id, 1));
    return {
      contactEmail: row?.contactEmail ?? null,
      contactPhone: row?.contactPhone ?? null,
      playStoreUrl: row?.playStoreUrl ?? null,
      appStoreUrl: row?.appStoreUrl ?? null,
      open: row?.open ?? false,
    };
  };

  app.get(
    "/public/site-info",
    {
      config: { rateLimit: { max: 120, timeWindow: "1 minute" }, cacheSeconds: 60 },
      schema: { tags: ["site"], summary: "Contacto, tiendas y apertura de la web", response: { 200: site, ...errorResponses } },
    },
    read,
  );

  app.get("/admin/site-info", { onRequest: requireAdmin, schema: { tags: ["site"], summary: "Contacto, tiendas y apertura de la web", security, response: { 200: site, ...errorResponses } } }, read);

  app.put(
    "/admin/site-info",
    { onRequest: requireAdmin, schema: { tags: ["site"], summary: "Cambiar contacto y tiendas de la web", security, body: info, response: { 200: site, ...errorResponses } } },
    async (request) => {
      const values = { ...request.body, updatedAt: new Date() };
      await db.transaction(async (tx) => {
        await tx.insert(siteInfo).values({ id: 1, ...values }).onConflictDoUpdate({ target: siteInfo.id, set: values });
        await recordAudit(tx, { userId: authOf(request).userId, requestId: request.id }, { action: "site_info.update", entityType: "site_info", entityId: "1" });
      });
      return read();
    },
  );

  app.put(
    "/admin/site-opening",
    { onRequest: requireAdmin, schema: { tags: ["site"], summary: "Abrir la web o volver a «Muy pronto»", security, body: opening, response: { 200: site, ...errorResponses } } },
    async (request) => {
      const { open } = request.body;
      const values = { open, updatedAt: new Date() };
      const before = { open: (await read()).open };
      await db.transaction(async (tx) => {
        await tx.insert(siteInfo).values({ id: 1, ...values }).onConflictDoUpdate({ target: siteInfo.id, set: values });
        await recordAudit(tx, { userId: authOf(request).userId, requestId: request.id }, { action: open ? "site.open" : "site.close", entityType: "site_info", entityId: "1", before, after: { open } });
      });
      return read();
    },
  );

  // --- Actualización obligatoria de las apps (ADR 0114) ---

  const readVersions = async () => {
    const [row] = await db.select().from(siteInfo).where(eq(siteInfo.id, 1));
    return { minCustomerBuild: row?.minCustomerBuild ?? null, minCourierBuild: row?.minCourierBuild ?? null };
  };

  app.get(
    "/public/app-versions",
    {
      config: { rateLimit: { max: 600, timeWindow: "1 minute" }, cacheSeconds: 60 },
      schema: { tags: ["site"], summary: "Desde qué build funcionan las apps", response: { 200: appVersions, ...errorResponses } },
    },
    readVersions,
  );

  app.get("/admin/app-versions", { onRequest: requireAdmin, schema: { tags: ["site"], summary: "Desde qué build funcionan las apps", security, response: { 200: appVersions, ...errorResponses } } }, readVersions);

  app.put(
    "/admin/app-versions",
    { onRequest: requireAdmin, schema: { tags: ["site"], summary: "Obligar a actualizar las apps", security, body: appVersions, response: { 200: appVersions, ...errorResponses } } },
    async (request) => {
      const values = { ...request.body, updatedAt: new Date() };
      const before = await readVersions();
      await db.transaction(async (tx) => {
        await tx.insert(siteInfo).values({ id: 1, ...values }).onConflictDoUpdate({ target: siteInfo.id, set: values });
        await recordAudit(tx, { userId: authOf(request).userId, requestId: request.id }, { action: "app_versions.update", entityType: "site_info", entityId: "1", before, after: request.body });
      });
      return readVersions();
    },
  );
};
