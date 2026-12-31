import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";

import type { Db } from "../../db/client";
import { errorResponses, errorResponseSchema } from "../../lib/errors";
import { authOf, requireAuth } from "../identity/auth-plugin";
import { MAX_DISH_TYPES, PER_TYPE, starterCatalog, type StarterContext, starterIdeas, starterStatus } from "./service";

const merchantParams = z.object({ merchantId: z.uuid() });
const security = [{ bearerAuth: [] }];
const responses = { ...errorResponses, 503: errorResponseSchema };

const rowSchema = z.object({
  name: z.string(),
  description: z.string().nullable(),
  section: z.string(),
  categoryId: z.uuid().nullable().describe("Tipo de producto (ADR 0027)"),
  ageRestricted: z.boolean(),
  referencePriceMinor: z.number().int().nullable().describe("Precio típico en supermercados (Precios Claros, ADR 0134)"),
  catalog: z
    .object({ barcode: z.string(), brand: z.string().nullable(), presentation: z.string().nullable(), imageUrl: z.string().nullable() })
    .nullable()
    .describe("Ficha del catálogo maestro (ADR 0042): la foto es solo para mostrar en el panel"),
});

/** Armar el catálogo inicial (ADR 0133). Devuelve filas para revisar: se cargan con `POST …/menu/import`. */
export const menuStarterRoutes: FastifyPluginAsyncZod<{ db: Db } & StarterContext> = async (app, { db, ...ctx }) => {
  app.get(
    "/merchants/:merchantId/menu/starter",
    {
      onRequest: requireAuth,
      schema: {
        tags: ["menu"],
        summary: "¿Con qué se puede armar el catálogo inicial de este comercio?",
        security,
        params: merchantParams,
        response: {
          200: z.object({
            packaged: z.boolean().describe("Vende productos envasados (kiosco, súper): todo el catálogo maestro le sirve"),
            drinksOnly: z.boolean().describe("Al buscar en el catálogo maestro ve solo bebidas (comida y emprendedores)"),
            referencePricesAt: z.iso.datetime().nullable().describe("De cuándo son los precios de referencia. null = no hay, o son viejos"),
            priceable: z.number().int().describe("Productos sin precio que pueden tomar el de referencia (`POST …/menu/reference-prices`)"),
            groups: z
              .array(z.object({ key: z.string(), name: z.string(), suggested: z.boolean() }))
              .describe("Grupos del catálogo maestro. En comida, solo bebidas. Vacío = catálogo apagado"),
            ideas: z
              .object({
                types: z.array(z.object({ slug: z.string(), name: z.string() })),
                maxTypes: z.number().int(),
                minPerType: z.number().int(),
                maxPerType: z.number().int(),
                left: z.number().int().describe("Propuestas que quedan hoy"),
              })
              .nullable()
              .describe("Platos propuestos con IA. null = no corresponde o está apagado"),
          }),
          ...errorResponses,
        },
      },
    },
    (request) => starterStatus(db, ctx, request.params.merchantId, authOf(request).userId),
  );

  app.get(
    "/merchants/:merchantId/menu/starter/catalog",
    {
      onRequest: requireAuth,
      schema: {
        tags: ["menu"],
        summary: "Productos de un grupo del catálogo maestro que el comercio todavía no cargó",
        security,
        params: merchantParams,
        querystring: z.object({ group: z.string().min(1).max(40) }),
        response: { 200: z.object({ rows: z.array(rowSchema) }), ...responses },
      },
    },
    (request) => starterCatalog(db, ctx, request.params.merchantId, request.query.group, authOf(request).userId),
  );

  app.post(
    "/merchants/:merchantId/menu/starter/ideas",
    {
      onRequest: requireAuth,
      schema: {
        tags: ["menu"],
        summary: "Proponer los platos de un comercio con IA",
        description: "No cambia el menú ni pone precios. Gasta del cupo diario (429, `AI_DAILY_LIMIT`). 503 si está apagado o no respondió (ADR 0133).",
        security,
        params: merchantParams,
        body: z.object({
          types: z.array(z.string().max(60)).max(MAX_DISH_TYPES).describe("Slugs de `ideas.types`"),
          notes: z.string().trim().max(300).nullable().describe("Qué vende, con sus palabras"),
          perType: z.number().int().min(PER_TYPE.min).max(PER_TYPE.max),
        }),
        response: { 200: z.object({ rows: z.array(rowSchema), left: z.number().int() }), ...responses },
      },
    },
    (request) => {
      const writer = ctx.writer && {
        write: (input: Parameters<typeof ctx.writer.write>[0]) =>
          ctx.writer!.write(input).catch((err: unknown) => {
            request.log.warn({ err }, "propuesta de carta");
            throw err;
          }),
      };
      const { types, notes, perType } = request.body;
      return starterIdeas(db, { ...ctx, writer }, request.params.merchantId, { types: [...new Set(types)], notes: notes || null, perType }, { userId: authOf(request).userId, requestId: request.id });
    },
  );
};
