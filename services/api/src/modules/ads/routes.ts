import { AD_MAX_HOURS, AD_MAX_PACKAGES, AdPlacement, AdTarget } from "@pedilo/domain";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";

import type { Db } from "../../db/client";
import { adultQuery } from "../../lib/adult-query";
import { eventChannelSchema } from "../../lib/event-channel";
import { errorResponses, errorResponseSchema, notFound } from "../../lib/errors";
import { readUpload } from "../../lib/uploads";
import { imageReviewSchema } from "../ad-review/queue";
import { authOf, requireAdmin, requireAuth } from "../identity/auth-plugin";
import { getMerchantAccess, merchantHiddenReason } from "../merchants/service";
import type { PaymentsContext } from "../payments/service";
import { buyFeatured, cancelFeatured, createFeatured, listFeatured, listMerchantFeatured, trackFeatured } from "./featured";
import { canPayOnline, confirmBannerTransfer, confirmFeaturedTransfer, createBannerCheckout, createFeaturedCheckout, getBannerStatus, getFeaturedStatus } from "./payments";
import { AdBannerStatus } from "./schema";
import {
  approveBanner,
  BANNER,
  createBanner,
  getAdSettings,
  listBannersForAdmin,
  listCityBanners,
  listMerchantBanners,
  rejectBanner,
  repeatBanner,
  setBannerImage,
  setBannerImageFromSubject,
  setBannerPaused,
  submitBanner,
  trackBanner,
  updateAdSettings,
  updateBanner,
} from "./service";
import { listAdSubjects } from "./subjects";

const security = [{ bearerAuth: [] }];
const actorOf = (request: Parameters<typeof authOf>[0]) => ({ userId: authOf(request).userId, requestId: request.id });
const statusSchema = z.enum(Object.values(AdBannerStatus) as [AdBannerStatus, ...AdBannerStatus[]]);

const targetSchema = z.enum(Object.values(AdTarget) as [AdTarget, ...AdTarget[]]);
const hoursSchema = z.number().int().min(1).max(AD_MAX_HOURS).describe("Duración: la de un paquete a la venta");
const packageSchema = z.object({
  placement: z.enum(Object.values(AdPlacement) as [AdPlacement, ...AdPlacement[]]).describe("BANNER: en el inicio. FEATURED: primeros lugares de la lista"),
  hours: z.number().int().min(1).max(AD_MAX_HOURS),
  priceMinor: z.number().int().min(0).max(100_000_000),
  recommended: z.boolean(),
});

const copySchema = z
  .object({
    title: z.string(),
    price: z.string().nullable().describe("«$ 18.500», «2 por $ 4.200»"),
    detail: z.string().describe("El comercio o, si se promociona el comercio, su rubro"),
    terms: z.string().nullable().describe("Mínimo de compra y tope de la oferta"),
    cta: z.enum(["Pedir", "Ver tienda"]),
    offer: z.boolean().describe("Promociona una oferta: va en coral"),
  })
  .describe("Lo que escribe la app al lado de la foto (ADR 0140)");

const bannerSchema = z.object({
  id: z.uuid(),
  merchantId: z.uuid(),
  merchantName: z.string(),
  cityId: z.uuid(),
  target: targetSchema.describe("Qué promociona"),
  targetId: z.uuid().nullable().describe("El producto o la oferta"),
  title: z.string().describe("El nombre de lo que promociona"),
  imageUrl: z.string().nullable(),
  status: statusSchema,
  phase: z
    .enum(["DRAFT", "IN_REVIEW", "AWAITING_PAYMENT", "REJECTED", "SCHEDULED", "LIVE", "PAUSED", "ENDED"])
    .describe("Derivado: SCHEDULED/LIVE/PAUSED/ENDED salen de las fechas y la pausa de un aprobado"),
  rejectionReason: z.string().nullable(),
  startsAt: z.string(),
  endsAt: z.string(),
  hours: z.number().int(),
  priceMinor: z.number().int().describe("El del paquete al enviarlo"),
  dueMinor: z.number().int().describe("Lo que falta pagar para publicarlo (ADR 0105)"),
  paused: z.boolean(),
  offerOff: z.boolean().describe("En fecha pero sin mostrarse: la oferta que promociona está pausada, terminó o no tiene productos disponibles (ADR 0128)"),
  impressions: z.number().int(),
  webImpressions: z.number().int().describe("De esas vistas, las de la web"),
  webClicks: z.number().int().describe("De esos toques, los de la web"),
  clicks: z.number().int(),
  events: z.array(z.object({ action: z.string(), reason: z.string().nullable(), createdAt: z.string() })).describe("Historial de moderación"),
  reviewer: z.enum(["AUTO", "PERSON"]).nullable().describe("En revisión: AUTO la mira la IA (segundos); PERSON, alguien de Voyya"),
  createdAt: z.string(),
});

const adminBannerSchema = bannerSchema.extend({ review: imageReviewSchema });

const bannerBody = z.object({
  cityId: z.uuid(),
  hours: hoursSchema,
  startsAt: z.iso.datetime({ offset: true }).optional().describe("Sin fecha, sale apenas se publica"),
  target: targetSchema.default("MERCHANT").describe("Qué promociona: define a dónde lleva el toque"),
  targetId: z.uuid().nullable().optional().describe("El producto o la oferta; no va si promociona el comercio"),
});

const featuredSchema = z.object({
  id: z.uuid(),
  merchantId: z.uuid(),
  merchantName: z.string(),
  cityId: z.uuid(),
  startsAt: z.string(),
  endsAt: z.string(),
  hours: z.number().int(),
  priceMinor: z.number().int(),
  phase: z.enum(["AWAITING_PAYMENT", "SCHEDULED", "LIVE", "ENDED", "CANCELLED"]),
  cancelledAt: z.string().nullable(),
  impressions: z.number().int().describe("Veces que se mostró, entre el inicio y la lista"),
  webImpressions: z.number().int().describe("De esas vistas, las de la web"),
  webClicks: z.number().int().describe("De esos toques, los de la web"),
  clicks: z.number().int().describe("Veces que lo tocaron"),
});
const featuredBody = z.object({
  cityId: z.uuid(),
  hours: hoursSchema,
  startsAt: z.iso.datetime({ offset: true }).optional().describe("Sin fecha, sale ahora"),
});

const merchantParams = z.object({ merchantId: z.uuid() });
const featuredParams = merchantParams.extend({ featuredId: z.uuid() });
const bannerParams = merchantParams.extend({ bannerId: z.uuid() });

/** Banners de los comercios con moderación (ADR 0048). */
export const adsRoutes: FastifyPluginAsyncZod<{ db: Db; payments: PaymentsContext | null }> = async (app, { db, payments }) => {
  app.get(
    "/merchants/:merchantId/banners/specs",
    {
      onRequest: requireAuth,
      schema: {
        tags: ["ads"],
        summary: "Reglas y paquetes de la publicidad",
        security,
        params: merchantParams,
        response: {
          200: z.object({
            minWidth: z.number().int(),
            minHeight: z.number().int(),
            recommendedWidth: z.number().int(),
            recommendedHeight: z.number().int(),
            maxBytes: z.number().int(),
            packages: z.array(packageSchema).describe("Del más corto al más largo; un lugar sin paquetes no está a la venta"),
            blockedReason: z.string().nullable().describe("Por qué no puede hacer publicidad ahora: la app no muestra su comercio (ADR 0128)"),
            payOnline: z.boolean().describe("true: se paga con Mercado Pago antes de publicarse; false: va a la liquidación semanal"),
          }),
          ...errorResponses,
        },
      },
    },
    async (request) => {
      await getMerchantAccess(db, request.params.merchantId, authOf(request).userId);
      return {
        minWidth: BANNER.minWidth,
        minHeight: BANNER.minHeight,
        recommendedWidth: BANNER.width,
        recommendedHeight: BANNER.height,
        maxBytes: BANNER.maxBytes,
        packages: (await getAdSettings(db)).packages,
        blockedReason: await merchantHiddenReason(db, request.params.merchantId),
        payOnline: canPayOnline(payments),
      };
    },
  );

  app.get(
    "/merchants/:merchantId/banners/subjects",
    {
      onRequest: requireAuth,
      schema: {
        tags: ["ads"],
        summary: "Qué puede promocionar el comercio",
        description: "El comercio, sus ofertas activas y sus productos disponibles, con la foto que se propone para el banner.",
        security,
        params: merchantParams,
        response: {
          200: z.array(
            z.object({
              target: targetSchema,
              id: z.uuid().nullable(),
              title: z.string(),
              detail: z.string().nullable(),
              priceMinor: z.number().int().nullable(),
              imageUrl: z.string().nullable(),
              endsAt: z.string().nullable().describe("Cuándo termina la oferta: la publicidad no puede durar más"),
              copy: copySchema,
            }),
          ),
          ...errorResponses,
        },
      },
    },
    (request) => listAdSubjects(db, request.params.merchantId, authOf(request).userId),
  );

  app.get(
    "/merchants/:merchantId/banners/:bannerId",
    {
      onRequest: requireAuth,
      schema: {
        tags: ["ads"],
        summary: "Un banner del comercio",
        description: "Con `sync`, antes confirma con Mercado Pago un pago que no se acreditó (al volver de pagar).",
        security,
        params: bannerParams,
        querystring: z.object({ sync: z.enum(["true", "false"]).default("false") }),
        response: { 200: bannerSchema, ...errorResponses },
      },
    },
    (request) =>
      getBannerStatus(db, payments, request.params.merchantId, request.params.bannerId, authOf(request).userId, { sync: request.query.sync === "true" }),
  );

  app.post(
    "/merchants/:merchantId/banners/:bannerId/checkout",
    {
      onRequest: requireAuth,
      schema: {
        tags: ["ads"],
        summary: "Link de Mercado Pago para pagar un banner aprobado",
        description: "Solo el dueño. Al acreditarse, el banner se publica solo. 409 NOT_AWAITING_PAYMENT o NO_SLOTS.",
        security,
        params: bannerParams,
        response: { 200: z.object({ url: z.string(), amountMinor: z.number().int() }), 503: errorResponseSchema, ...errorResponses },
      },
    },
    (request) => createBannerCheckout(db, payments, request.params.merchantId, request.params.bannerId, authOf(request).userId),
  );

  app.get(
    "/merchants/:merchantId/banners",
    {
      onRequest: requireAuth,
      schema: { tags: ["ads"], summary: "Banners del comercio", security, params: merchantParams, response: { 200: z.array(bannerSchema), ...errorResponses } },
    },
    (request) => listMerchantBanners(db, request.params.merchantId, authOf(request).userId),
  );

  app.post(
    "/merchants/:merchantId/banners",
    {
      onRequest: requireAuth,
      schema: {
        tags: ["ads"],
        summary: "Crear un banner (borrador)",
        description: "Solo el dueño. En una ciudad donde tenga sucursal, por la duración de un paquete (400 NO_PACKAGE).",
        security,
        params: merchantParams,
        body: bannerBody,
        response: { 201: bannerSchema, ...errorResponses },
      },
    },
    async (request, reply) => reply.code(201).send(await createBanner(db, request.params.merchantId, request.body, actorOf(request))),
  );

  app.put(
    "/merchants/:merchantId/banners/:bannerId",
    {
      onRequest: requireAuth,
      schema: {
        tags: ["ads"],
        summary: "Editar un borrador o un rechazado",
        description: "409 BANNER_LOCKED si ya está aprobado; BANNER_IN_REVIEW si está en revisión.",
        security,
        params: bannerParams,
        body: bannerBody,
        response: { 200: bannerSchema, ...errorResponses },
      },
    },
    (request) => updateBanner(db, request.params.merchantId, request.params.bannerId, request.body, actorOf(request)),
  );

  app.put(
    "/merchants/:merchantId/banners/:bannerId/image",
    {
      onRequest: requireAuth,
      schema: {
        tags: ["ads"],
        summary: "Subir la imagen del banner",
        description:
          "multipart/form-data con la imagen en `file`: JPG, PNG o WebP, hasta 2 MB. Se recorta a 2:1 alrededor de " +
          "focusX/focusY (0 a 100, default 50) y el recorte tiene que medir al menos 720 × 360 (400 LOW_RESOLUTION).",
        consumes: ["multipart/form-data"],
        security,
        params: bannerParams,
        querystring: z.object({ focusX: z.coerce.number().min(0).max(100).default(50), focusY: z.coerce.number().min(0).max(100).default(50) }),
        response: { 200: bannerSchema, ...errorResponses },
      },
    },
    async (request) =>
      setBannerImage(
        db,
        request.params.merchantId,
        request.params.bannerId,
        await readUpload(request),
        { x: request.query.focusX, y: request.query.focusY },
        actorOf(request),
      ),
  );

  app.put(
    "/merchants/:merchantId/banners/:bannerId/image/from-subject",
    {
      onRequest: requireAuth,
      schema: {
        tags: ["ads"],
        summary: "Usar la foto de lo que promociona",
        description: "La del producto, la oferta o la portada del comercio, con el mismo recorte y resolución mínima que una imagen propia.",
        security,
        params: bannerParams,
        body: z.object({ focusX: z.number().min(0).max(100).default(50), focusY: z.number().min(0).max(100).default(50) }),
        response: { 200: bannerSchema, ...errorResponses },
      },
    },
    (request) =>
      setBannerImageFromSubject(db, request.params.merchantId, request.params.bannerId, { x: request.body.focusX, y: request.body.focusY }, actorOf(request)),
  );

  app.post(
    "/merchants/:merchantId/banners/:bannerId/submit",
    {
      onRequest: requireAuth,
      schema: { tags: ["ads"], summary: "Enviar a revisión", security, params: bannerParams, response: { 200: bannerSchema, ...errorResponses } },
    },
    (request) => submitBanner(db, request.params.merchantId, request.params.bannerId, actorOf(request)),
  );

  app.post(
    "/merchants/:merchantId/banners/:bannerId/repeat",
    {
      onRequest: requireAuth,
      schema: {
        tags: ["ads"],
        summary: "Volver a publicar un banner que terminó",
        description: "Solo el dueño. Crea un borrador con lo mismo (imagen incluida) para revisarlo y enviarlo. 409 NOT_ENDED.",
        security,
        params: bannerParams,
        response: { 201: bannerSchema, ...errorResponses },
      },
    },
    async (request, reply) => reply.code(201).send(await repeatBanner(db, request.params.merchantId, request.params.bannerId, actorOf(request))),
  );

  app.post(
    "/merchants/:merchantId/banners/:bannerId/pause",
    {
      onRequest: requireAuth,
      schema: {
        tags: ["ads"],
        summary: "Pausar o reanudar un banner aprobado",
        description: "No vuelve a revisión; el cobro no se devuelve.",
        security,
        params: bannerParams,
        body: z.object({ paused: z.boolean() }),
        response: { 200: bannerSchema, ...errorResponses },
      },
    },
    (request) => setBannerPaused(db, request.params.merchantId, request.params.bannerId, request.body.paused, actorOf(request)),
  );

  // --- Destacado que compra el comercio (ADR 0106) ---

  app.get(
    "/merchants/:merchantId/featured",
    {
      onRequest: requireAuth,
      schema: { tags: ["ads"], summary: "Destacados del comercio", security, params: merchantParams, response: { 200: z.array(featuredSchema), ...errorResponses } },
    },
    (request) => listMerchantFeatured(db, request.params.merchantId, authOf(request).userId),
  );

  app.post(
    "/merchants/:merchantId/featured",
    {
      onRequest: requireAuth,
      schema: {
        tags: ["ads"],
        summary: "Destacar mi comercio en la lista de la ciudad",
        description: "Solo el dueño. Espera el pago para salir; si no se cobra en el momento, sale ya y va a la liquidación. 409 NO_SLOTS o ALREADY_FEATURED.",
        security,
        params: merchantParams,
        body: featuredBody,
        response: { 201: featuredSchema, ...errorResponses },
      },
    },
    async (request, reply) =>
      reply.code(201).send(await buyFeatured(db, request.params.merchantId, request.body, actorOf(request), { payOnline: canPayOnline(payments) })),
  );

  app.get(
    "/merchants/:merchantId/featured/:featuredId",
    {
      onRequest: requireAuth,
      schema: {
        tags: ["ads"],
        summary: "Un destacado del comercio",
        description: "Con `sync`, antes confirma con Mercado Pago un pago que no se acreditó (al volver de pagar).",
        security,
        params: featuredParams,
        querystring: z.object({ sync: z.enum(["true", "false"]).default("false") }),
        response: { 200: featuredSchema, ...errorResponses },
      },
    },
    (request) =>
      getFeaturedStatus(db, payments, request.params.merchantId, request.params.featuredId, authOf(request).userId, { sync: request.query.sync === "true" }),
  );

  app.post(
    "/merchants/:merchantId/featured/:featuredId/checkout",
    {
      onRequest: requireAuth,
      schema: {
        tags: ["ads"],
        summary: "Link de Mercado Pago para pagar un destacado",
        description: "Solo el dueño. Al acreditarse, sale solo. 409 NOT_AWAITING_PAYMENT, NO_SLOTS o ALREADY_FEATURED.",
        security,
        params: featuredParams,
        response: { 200: z.object({ url: z.string(), amountMinor: z.number().int() }), 503: errorResponseSchema, ...errorResponses },
      },
    },
    (request) => createFeaturedCheckout(db, payments, request.params.merchantId, request.params.featuredId, authOf(request).userId),
  );

  // --- Configuración (admin) ---

  const settingsSchema = z.object({
    packages: z.array(packageSchema),
    maxBannersPerCity: z.number().int().describe("Banners aprobados a la vez por ciudad"),
    maxFeaturedPerCity: z.number().int().describe("Comercios destacados a la vez por ciudad"),
    updatedAt: z.string().nullable(),
  });

  app.get(
    "/admin/ads/settings",
    {
      onRequest: requireAdmin,
      schema: { tags: ["ads"], summary: "Paquetes y cupo de la publicidad", security, response: { 200: settingsSchema, ...errorResponses } },
    },
    () => getAdSettings(db),
  );

  app.put(
    "/admin/ads/settings",
    {
      onRequest: requireAdmin,
      schema: {
        tags: ["ads"],
        summary: "Cambiar los paquetes y el cupo de la publicidad",
        description: "Los paquetes mandados reemplazan a todos. Lo ya enviado a revisión o comprado conserva su precio.",
        security,
        body: z.object({
          packages: z.array(packageSchema).max(AD_MAX_PACKAGES * 2).optional(),
          maxBannersPerCity: z.number().int().min(1).max(50),
          maxFeaturedPerCity: z.number().int().min(1).max(5).optional(),
        }),
        response: { 200: settingsSchema, ...errorResponses },
      },
    },
    (request) => updateAdSettings(db, request.body, actorOf(request)),
  );

  // --- Destacados en la lista de comercios (ADR 0073) ---

  app.get(
    "/admin/featured",
    {
      onRequest: requireAdmin,
      schema: { tags: ["ads"], summary: "Comercios destacados: sin pagar, vigentes, programados y anteriores", security, response: { 200: z.array(featuredSchema), ...errorResponses } },
    },
    () => listFeatured(db),
  );

  app.post(
    "/admin/featured",
    {
      onRequest: requireAdmin,
      schema: {
        tags: ["ads"],
        summary: "Destacar un comercio en la lista de su ciudad",
        description: "Al precio del paquete; se cobra ahora, en la liquidación. 409 si no hay cupo o ya está destacado en esas fechas.",
        security,
        body: featuredBody.extend({ merchantId: z.uuid() }),
        response: { 201: featuredSchema, ...errorResponses },
      },
    },
    async (request, reply) => reply.code(201).send(await createFeatured(db, request.body, actorOf(request))),
  );

  app.post(
    "/admin/featured/:id/cancel",
    {
      onRequest: requireAdmin,
      schema: {
        tags: ["ads"],
        summary: "Sacar un destacado de la lista (no devuelve el cobro)",
        security,
        params: z.object({ id: z.uuid() }),
        response: { 200: featuredSchema, ...errorResponses },
      },
    },
    (request) => cancelFeatured(db, request.params.id, actorOf(request)),
  );

  app.post(
    "/admin/featured/:id/confirm-transfer",
    {
      onRequest: requireAdmin,
      schema: {
        tags: ["ads"],
        summary: "Confirmar que se recibió la transferencia de un destacado",
        description: "Sale publicado, como si hubiera pagado con Mercado Pago. 409 NOT_AWAITING_PAYMENT.",
        security,
        params: z.object({ id: z.uuid() }),
        response: { 200: featuredSchema, ...errorResponses },
      },
    },
    (request) => confirmFeaturedTransfer(db, request.params.id, actorOf(request)),
  );

  // --- Moderación ---

  app.post(
    "/admin/banners/:bannerId/confirm-transfer",
    {
      onRequest: requireAdmin,
      schema: {
        tags: ["ads"],
        summary: "Confirmar que se recibió la transferencia de un banner",
        description: "Sale publicado, como si hubiera pagado con Mercado Pago. 409 NOT_AWAITING_PAYMENT.",
        security,
        params: z.object({ bannerId: z.uuid() }),
        response: { 200: bannerSchema, ...errorResponses },
      },
    },
    (request) => confirmBannerTransfer(db, request.params.bannerId, actorOf(request)),
  );

  app.get(
    "/admin/banners",
    {
      onRequest: requireAdmin,
      schema: {
        tags: ["ads"],
        summary: "Moderación publicitaria",
        description: "Sin `status`: todos menos los borradores.",
        security,
        querystring: z.object({ status: statusSchema.optional() }),
        response: { 200: z.array(adminBannerSchema), ...errorResponses },
      },
    },
    (request) => listBannersForAdmin(db, request.query.status),
  );

  app.post(
    "/admin/banners/:bannerId/approve",
    {
      onRequest: requireAdmin,
      schema: {
        tags: ["ads"],
        summary: "Aprobar un banner",
        description: "Queda esperando el pago del comercio (ADR 0105); si ya está pago, se publica. 409 NO_SLOTS si la ciudad no tiene lugar en esas fechas.",
        security,
        params: z.object({ bannerId: z.uuid() }),
        response: { 200: bannerSchema, ...errorResponses },
      },
    },
    (request) => approveBanner(db, request.params.bannerId, actorOf(request), { payOnline: canPayOnline(payments) }),
  );

  app.post(
    "/admin/banners/:bannerId/reject",
    {
      onRequest: requireAdmin,
      schema: {
        tags: ["ads"],
        summary: "Rechazar, pedir cambios o bajar un banner",
        description: "Con un motivo concreto: el comercio lo ve, corrige y reenvía. Lo que ya pagó le queda a favor en ese banner.",
        security,
        params: z.object({ bannerId: z.uuid() }),
        body: z.object({ reason: z.string().trim().min(10).max(500) }),
        response: { 200: bannerSchema, ...errorResponses },
      },
    },
    (request) => rejectBanner(db, request.params.bannerId, request.body.reason, actorOf(request)),
  );

  // --- App ---

  app.get(
    "/public/cities/:citySlug/banners",
    {
      config: { cacheSeconds: 30 },
      schema: {
        tags: ["ads"],
        summary: "Banners vigentes de la ciudad",
        description: "Se muestran con el ícono de potenciado, que explica que el comercio paga por aparecer.",
        params: z.object({ citySlug: z.string().min(1).max(100) }),
        querystring: z.object({ adult: adultQuery }),
        response: {
          200: z.array(
            z.object({
              id: z.uuid(),
              imageUrl: z.string(),
              title: z.string(),
              merchant: z.object({ slug: z.string(), name: z.string() }),
              productId: z.uuid().nullable().describe("El producto que abre el toque; null = el comercio"),
              copy: copySchema,
              ageRestricted: z.boolean().describe("Promociona algo para mayores de 18: solo viene con `adult`, y se muestra con la leyenda"),
            }),
          ),
          404: errorResponses[404],
        },
      },
    },
    async (request) => {
      const banners = await listCityBanners(db, request.params.citySlug, request.query.adult === "true");
      if (!banners) throw notFound("Ciudad");
      return banners;
    },
  );

  app.post(
    "/public/featured/:merchantId/events",
    {
      config: { rateLimit: { max: 600, timeWindow: "1 minute" } },
      schema: {
        tags: ["ads"],
        summary: "Registrar una vista o un toque de un comercio destacado",
        description: "Se suma al destacado que el comercio tiene vigente; si no tiene ninguno, se ignora.",
        params: z.object({ merchantId: z.uuid() }),
        body: z.object({ kind: z.enum(["impression", "click"]), surface: z.enum(["HOME", "LIST"]), channel: eventChannelSchema }),
        response: { 204: z.null() },
      },
    },
    async (request, reply) => {
      await trackFeatured(db, request.params.merchantId, request.body.surface, request.body.kind, request.body.channel);
      return reply.code(204).send(null);
    },
  );

  app.post(
    "/public/banners/:bannerId/events",
    {
      // Alto: con datos móviles muchas personas salen por la misma IP. Frena a quien infla el contador.
      config: { rateLimit: { max: 600, timeWindow: "1 minute" } },
      schema: {
        tags: ["ads"],
        summary: "Registrar una impresión o un clic",
        params: z.object({ bannerId: z.uuid() }),
        body: z.object({ kind: z.enum(["impression", "click"]), channel: eventChannelSchema }),
        response: { 204: z.null() },
      },
    },
    async (request, reply) => {
      await trackBanner(db, request.params.bannerId, request.body.kind, request.body.channel);
      return reply.code(204).send(null);
    },
  );
};
