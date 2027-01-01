import { toArgentineMobile } from "@pedilo/domain";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";

import type { WhatsAppSender } from "./client";
import { validHookSignature } from "./signatures";

/** Sin esto la ruta responde 503 (ADR 0141). */
export interface WhatsAppContext {
  sender: WhatsAppSender;
  /** Secreto del «Send SMS Hook» de Supabase: firma lo que llega. */
  hookSecret: string;
}

const hookSchema = z.object({ user: z.object({ phone: z.string() }), sms: z.object({ otp: z.string().regex(/^\d{4,10}$/) }) });

const parseHook = (raw: string) => {
  try {
    return hookSchema.safeParse(JSON.parse(raw)).data ?? null;
  } catch {
    return null;
  }
};

export const whatsappRoutes: FastifyPluginAsyncZod<{ ctx: WhatsAppContext | null }> = async (app, { ctx }) => {
  // La firma se calcula sobre el cuerpo tal como llegó. Vale solo para las rutas de este módulo.
  app.removeContentTypeParser("application/json");
  app.addContentTypeParser("application/json", { parseAs: "string" }, (_request, body, done) => done(null, body));

  // Supabase genera y controla el código; acá solo se manda («Send SMS Hook»).
  app.post("/webhooks/supabase/send-sms", { schema: { hide: true } }, async (request, reply) => {
    if (!ctx) return reply.code(503).send();
    const raw = String(request.body ?? "");
    if (!validHookSignature(raw, request.headers, ctx.hookSecret)) return reply.code(401).send();
    const fail = (http_code: number, message: string) => reply.code(http_code).send({ error: { http_code, message } });
    const data = parseHook(raw);
    if (!data) return fail(400, "El aviso no tiene el formato esperado");
    // Solo celulares argentinos: mandar códigos a números caros de otro país es un fraude conocido.
    const digits = data.user.phone.replace(/\D/g, "");
    const phone = digits.startsWith("549") ? toArgentineMobile(digits) : null;
    if (phone !== `+${digits}`) return fail(400, "Solo se puede ingresar con un celular de Argentina");
    const sent = await ctx.sender.sendLoginCode(phone, data.sms.otp);
    if (sent.ok) return reply.code(200).send({});
    request.log.error({ err: new Error(sent.error) }, "no se pudo mandar el código por WhatsApp");
    return fail(500, "No se pudo mandar el código por WhatsApp");
  });
};
