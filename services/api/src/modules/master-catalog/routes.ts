import { isAlcoholicProduct, isDrinkKind, packagedKind } from "@pedilo/domain";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";

import type { Db } from "../../db/client";
import { badRequest, errorResponses, errorResponseSchema, notFound, serviceUnavailable } from "../../lib/errors";
import { CategoryKind } from "../catalog/schema";
import { listPublicCategories } from "../catalog/service";
import { authOf, requireAuth } from "../identity/auth-plugin";
import { drinksOnly } from "../menu-starter/service";
import { productSchema } from "../menu/routes";
import { referencePricesFor } from "../reference-prices/service";
import { setProductImage } from "../menu/service";
import { getMerchantAccess, getMerchantCommissionCategory } from "../merchants/service";
import { looksLikeBarcode, type MasterCatalog, MasterCatalogError, type MasterItem } from "./client";

const masterItemSchema = z.object({
  gtin14: z.string(),
  barcode: z.string().describe("Código del envase (EAN-13 o EAN-8): el que se guarda en el producto"),
  name: z.string(),
  brand: z.string().nullable(),
  presentation: z.string().nullable().describe("«1,75 L», «6 × 500 g»"),
  category: z.object({ code: z.string(), name: z.string() }).nullable(),
  imageUrl: z
    .string()
    .nullable()
    .describe("Foto sugerida, en el servidor de la cadena: solo para mostrar en el panel. Para usarla, `PUT …/image/from-catalog`"),
  categoryId: z.uuid().nullable().describe("Tipo de producto sugerido por el nombre (ADR 0133)"),
  ageRestricted: z.boolean().describe("Lleva alcohol: solo para mayores (ADR 0037)"),
  referencePriceMinor: z.number().int().nullable().describe("Precio típico en supermercados (ADR 0134)"),
});

const merchantParams = z.object({ merchantId: z.uuid() });
const productParams = merchantParams.extend({ productId: z.uuid() });
const security = [{ bearerAuth: [] }];
const responses = { ...errorResponses, 503: errorResponseSchema };

const SEARCH_LIMIT = 20;
/** Lo máximo que devuelve el catálogo: después se queda con las bebidas. */
const DRINK_SEARCH_LIMIT = 50;

/** Catálogo maestro (ADR 0042). Sin `catalog` configurado, las rutas responden 503. */
export const masterCatalogRoutes: FastifyPluginAsyncZod<{ db: Db; catalog: MasterCatalog | null }> = async (app, { db, catalog }) => {
  const requireCatalog = (): MasterCatalog => {
    if (!catalog) throw serviceUnavailable("El catálogo de productos no está disponible", { reason: "NOT_CONFIGURED" });
    return catalog;
  };
  const upstream = <T>(p: Promise<T>): Promise<T> =>
    p.catch((err: unknown) => {
      if (err instanceof MasterCatalogError) {
        app.log.warn({ err }, "catálogo maestro");
        throw serviceUnavailable("El catálogo de productos no respondió. Probá de nuevo en un rato.");
      }
      throw err;
    });

  app.get(
    "/merchants/:merchantId/master-catalog/search",
    {
      onRequest: requireAuth,
      schema: {
        tags: ["menu"],
        summary: "Buscar en el catálogo de productos (por nombre o código de barras)",
        description:
          `Con 8 a 14 dígitos busca el código exacto; si no, por texto (hasta ${SEARCH_LIMIT}). Lo puede usar cualquier miembro del comercio. ` +
          "En comida y emprendedores la búsqueda por texto trae solo bebidas (ADR 0133).",
        security,
        params: merchantParams,
        querystring: z.object({ q: z.string().trim().min(2).max(100) }),
        response: { 200: z.object({ items: z.array(masterItemSchema) }), ...responses },
      },
    },
    async (request) => {
      const source = requireCatalog();
      await getMerchantAccess(db, request.params.merchantId, authOf(request).userId);
      const q = request.query.q;
      const [category, types] = await Promise.all([
        getMerchantCommissionCategory(db, request.params.merchantId),
        listPublicCategories(db, CategoryKind.PRODUCT),
      ]);
      const typeId = new Map(types.map((t) => [t.slug, t.id]));
      const describe = async (items: MasterItem[]) => {
        const prices = await referencePricesFor(db, items.map((i) => i.barcode));
        return {
          items: items.map((item) => ({
            ...item,
            categoryId: typeId.get(packagedKind(item.name) ?? "") ?? null,
            ageRestricted: isAlcoholicProduct(item.name),
            referencePriceMinor: prices.get(item.barcode) ?? null,
          })),
        };
      };
      // Un código escaneado es ese producto, sea lo que sea.
      if (looksLikeBarcode(q)) {
        const item = await upstream(source.byCode(q));
        return describe(item ? [item] : []);
      }
      if (!drinksOnly(category)) return describe(await upstream(source.search(q, SEARCH_LIMIT)));
      const found = await upstream(source.search(q, DRINK_SEARCH_LIMIT));
      return describe(found.filter((i) => isDrinkKind(packagedKind(i.name))).slice(0, SEARCH_LIMIT));
    },
  );

  app.put(
    "/merchants/:merchantId/menu/products/:productId/image/from-catalog",
    {
      onRequest: requireAuth,
      schema: {
        tags: ["menu"],
        summary: "Usar la foto del catálogo para el producto",
        description:
          "Busca la ficha por código, baja su foto y la guarda como si la hubiera subido el comercio (ADR 0017/0042). " +
          "404 si la ficha no existe, 400 (`NO_IMAGE`) si no tiene foto; 503 si el catálogo o la foto no responden.",
        security,
        params: productParams,
        body: z.object({ barcode: z.string().trim().regex(/^\d{8,14}$/, "Código de 8 a 14 dígitos") }),
        response: { 200: productSchema, ...responses },
      },
    },
    async (request) => {
      const { merchantId, productId } = request.params;
      const userId = authOf(request).userId;
      const source = requireCatalog();
      // Permiso antes de bajar nada (setProductImage lo vuelve a validar al guardar).
      await getMerchantAccess(db, merchantId, userId, { owner: true });
      const item = await upstream(source.byCode(request.body.barcode));
      if (!item) throw notFound("Producto del catálogo");
      if (!item.imageUrl) throw badRequest("Ese producto del catálogo no tiene foto", { reason: "NO_IMAGE" });
      const bytes = await upstream(source.fetchImage(item.imageUrl));
      return setProductImage(db, merchantId, productId, bytes, { userId, requestId: request.id });
    },
  );
};
