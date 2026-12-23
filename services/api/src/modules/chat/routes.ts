import { CHAT_MAX_LENGTH, CHAT_REPORT_NOTE_MAX, ChatReportReason, ChatThread } from "@pedilo/domain";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";

import type { Db } from "../../db/client";
import { errorResponses } from "../../lib/errors";
import { perAccount, perOrder } from "../../lib/rate-key";
import { authOf, requireAdmin, requireAuth } from "../identity/auth-plugin";
import {
  getCourierChat,
  getCustomerChat,
  getMerchantChat,
  listChatReports,
  reportAsCourier,
  reportAsCustomer,
  resolveChatReport,
  sendCourierMessage,
  sendCustomerMessage,
  sendMerchantMessage,
  setCourierBlock,
  setCustomerBlock,
} from "./service";

const threadSchema = z.enum([ChatThread.MERCHANT, ChatThread.COURIER]);
const chatSchema = z.object({
  thread: threadSchema,
  open: z.boolean().describe("Se puede escribir; cerrada = el pedido (o el envío) terminó y queda para leer"),
  blocked: z.enum(["MINE", "OTHER"]).nullable().describe("Conversación bloqueada (ADR 0112): MINE = la bloqueó quien lee y puede deshacerlo"),
  counterpart: z.string().describe("Con quién se habla: el comercio o el primer nombre del repartidor o del cliente"),
  orderCode: z.string(),
  messages: z.array(
    z.object({
      id: z.uuid(),
      from: z.enum(["CUSTOMER", "MERCHANT", "COURIER"]),
      mine: z.boolean(),
      body: z.string(),
      hidden: z.boolean().describe("Se ocultó un teléfono, un mail o un link"),
      createdAt: z.string(),
    }),
  ),
});
const messageBody = z.object({
  body: z.string().trim().min(1).max(CHAT_MAX_LENGTH),
  clientKey: z.string().min(8).max(100).optional().describe("Clave del mensaje: repetirla al reintentar no lo guarda dos veces (ADR 0113)"),
});
const reportBody = z.object({
  reason: z.enum(ChatReportReason),
  note: z.string().trim().max(CHAT_REPORT_NOTE_MAX).optional(),
});
const blockBody = z.object({ blocked: z.boolean() });
const roleSchema = z.enum(["CUSTOMER", "MERCHANT", "COURIER"]);
const namedSchema = z.object({ id: z.uuid(), name: z.string() });
const chatReportSchema = z.object({
  id: z.uuid(),
  reason: z.enum(ChatReportReason),
  note: z.string().nullable(),
  thread: threadSchema,
  reporter: roleSchema.describe("Quién denunció"),
  order: z.object({ id: z.uuid(), code: z.string() }),
  customerName: z.string(),
  merchant: namedSchema,
  courier: namedSchema.nullable(),
  messages: z.array(z.object({ id: z.uuid(), from: roleSchema, body: z.string(), createdAt: z.string() })),
  createdAt: z.string(),
  resolvedAt: z.string().nullable(),
  resolution: z.string().nullable(),
});
const blockDescription = "Bloquear corta la conversación para los dos, también en pedidos futuros. Escribir bloqueado: 409 CHAT_BLOCKED.";
const tokenHeaders = z.object({ "x-order-token": z.string().min(10).max(200) });
const security = [{ bearerAuth: [] }];
const description =
  "Chat del pedido (ADR 0058). Leer marca la conversación como leída. Los teléfonos, mails y links se reemplazan por «[dato oculto]». " +
  "Escribir con la conversación cerrada: 409 CHAT_CLOSED.";
// Escribir es barato pero no gratis: alcanza para charlar, no para inundar.
const sendLimit = { max: 20, timeWindow: "1 minute", keyGenerator: perAccount };
const customerSendLimit = { ...sendLimit, keyGenerator: perOrder };

export const chatRoutes: FastifyPluginAsyncZod<{ db: Db; orderTokenSecret: string }> = async (app, { db, orderTokenSecret: secret }) => {
  const customerParams = z.object({ orderId: z.uuid(), thread: threadSchema });

  app.get(
    "/public/orders/:orderId/chat/:thread",
    {
      schema: { tags: ["chat"], summary: "Leer una conversación del pedido (cliente)", description, headers: tokenHeaders, params: customerParams, response: { 200: chatSchema, ...errorResponses } },
    },
    (request) => getCustomerChat(db, request.params.orderId, request.headers["x-order-token"], secret, request.params.thread),
  );

  app.post(
    "/public/orders/:orderId/chat/:thread",
    {
      config: { rateLimit: customerSendLimit },
      schema: {
        tags: ["chat"],
        summary: "Escribir en una conversación del pedido (cliente)",
        description,
        headers: tokenHeaders,
        params: customerParams,
        body: messageBody,
        response: { 200: chatSchema, ...errorResponses },
      },
    },
    (request) => sendCustomerMessage(db, request.params.orderId, request.headers["x-order-token"], secret, request.params.thread, request.body.body, request.body.clientKey),
  );

  app.put(
    "/public/orders/:orderId/chat/:thread/block",
    {
      config: { rateLimit: customerSendLimit },
      schema: { tags: ["chat"], summary: "Bloquear o desbloquear una conversación (cliente)", description: blockDescription, headers: tokenHeaders, params: customerParams, body: blockBody, response: { 200: chatSchema, ...errorResponses } },
    },
    (request) => setCustomerBlock(db, request.params.orderId, request.headers["x-order-token"], secret, request.params.thread, request.body.blocked),
  );

  app.post(
    "/public/orders/:orderId/chat/:thread/report",
    {
      config: { rateLimit: customerSendLimit },
      schema: { tags: ["chat"], summary: "Denunciar una conversación (cliente)", headers: tokenHeaders, params: customerParams, body: reportBody, response: { 204: z.null(), ...errorResponses } },
    },
    async (request, reply) => {
      const { reason, note } = request.body;
      await reportAsCustomer(db, request.params.orderId, request.headers["x-order-token"], secret, request.params.thread, { reason, note: note || null });
      return reply.code(204).send(null);
    },
  );

  const merchantParams = z.object({ merchantId: z.uuid(), orderId: z.uuid() });

  app.get(
    "/merchants/:merchantId/orders/:orderId/chat",
    {
      onRequest: requireAuth,
      schema: { tags: ["chat"], summary: "Leer el chat con el cliente (comercio)", description, security, params: merchantParams, response: { 200: chatSchema, ...errorResponses } },
    },
    (request) => getMerchantChat(db, request.params.merchantId, request.params.orderId, authOf(request).userId),
  );

  app.post(
    "/merchants/:merchantId/orders/:orderId/chat",
    {
      onRequest: requireAuth,
      config: { rateLimit: sendLimit },
      schema: {
        tags: ["chat"],
        summary: "Escribirle al cliente (comercio)",
        description,
        security,
        params: merchantParams,
        body: messageBody,
        response: { 200: chatSchema, ...errorResponses },
      },
    },
    (request) => sendMerchantMessage(db, request.params.merchantId, request.params.orderId, authOf(request).userId, request.body.body, request.body.clientKey),
  );

  const deliveryParams = z.object({ deliveryId: z.uuid() });

  app.get(
    "/courier/deliveries/:deliveryId/chat",
    {
      onRequest: requireAuth,
      schema: { tags: ["chat"], summary: "Leer el chat con el cliente (repartidor)", description, security, params: deliveryParams, response: { 200: chatSchema, ...errorResponses } },
    },
    (request) => getCourierChat(db, request.params.deliveryId, authOf(request).userId),
  );

  app.post(
    "/courier/deliveries/:deliveryId/chat",
    {
      onRequest: requireAuth,
      config: { rateLimit: sendLimit },
      schema: {
        tags: ["chat"],
        summary: "Escribirle al cliente (repartidor)",
        description,
        security,
        params: deliveryParams,
        body: messageBody,
        response: { 200: chatSchema, ...errorResponses },
      },
    },
    (request) => sendCourierMessage(db, request.params.deliveryId, authOf(request).userId, request.body.body, request.body.clientKey),
  );

  app.put(
    "/courier/deliveries/:deliveryId/chat/block",
    {
      onRequest: requireAuth,
      config: { rateLimit: sendLimit },
      schema: { tags: ["chat"], summary: "Bloquear o desbloquear una conversación (repartidor)", description: blockDescription, security, params: deliveryParams, body: blockBody, response: { 200: chatSchema, ...errorResponses } },
    },
    (request) => setCourierBlock(db, request.params.deliveryId, authOf(request).userId, request.body.blocked),
  );

  app.post(
    "/courier/deliveries/:deliveryId/chat/report",
    {
      onRequest: requireAuth,
      config: { rateLimit: sendLimit },
      schema: { tags: ["chat"], summary: "Denunciar una conversación (repartidor)", security, params: deliveryParams, body: reportBody, response: { 204: z.null(), ...errorResponses } },
    },
    async (request, reply) => {
      const { reason, note } = request.body;
      await reportAsCourier(db, request.params.deliveryId, authOf(request).userId, { reason, note: note || null });
      return reply.code(204).send(null);
    },
  );

  app.get(
    "/admin/chat-reports",
    {
      onRequest: requireAdmin,
      schema: {
        tags: ["chat"],
        summary: "Denuncias del chat",
        security,
        querystring: z.object({ status: z.enum(["OPEN", "RESOLVED"]).default("OPEN") }),
        response: { 200: z.array(chatReportSchema), ...errorResponses },
      },
    },
    (request) => listChatReports(db, request.query.status),
  );

  app.post(
    "/admin/chat-reports/:reportId/resolve",
    {
      onRequest: requireAdmin,
      schema: {
        tags: ["chat"],
        summary: "Marcar una denuncia como resuelta",
        security,
        params: z.object({ reportId: z.uuid() }),
        body: z.object({ resolution: z.string().trim().min(5).max(500) }),
        response: { 204: z.null(), ...errorResponses },
      },
    },
    async (request, reply) => {
      await resolveChatReport(db, request.params.reportId, request.body.resolution, { userId: authOf(request).userId, requestId: request.id });
      return reply.code(204).send(null);
    },
  );
};
