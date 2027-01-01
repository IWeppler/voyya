/**
 * WhatsApp Cloud API de Meta (ADR 0141), sin intermediarios. Solo manda el código de ingreso.
 */
export const GRAPH_URL = "https://graph.facebook.com/v27.0";

/** Plantilla del código de ingreso. La crea `npm run whatsapp:setup`. */
export const LOGIN_TEMPLATE = { name: "codigo_de_ingreso", language: "es_AR", minutes: 10 } as const;

export type WhatsAppResult = { ok: true } | { ok: false; error: string };

export interface WhatsAppSender {
  sendLoginCode(phone: string, code: string): Promise<WhatsAppResult>;
}

export const loginCodeMessage = (phone: string, code: string) => ({
  messaging_product: "whatsapp",
  recipient_type: "individual",
  to: phone.replace(/\D/g, ""),
  type: "template",
  template: {
    name: LOGIN_TEMPLATE.name,
    language: { code: LOGIN_TEMPLATE.language },
    // El código va dos veces: en el texto y en el botón «Copiar código».
    components: [
      { type: "body", parameters: [{ type: "text", text: code }] },
      { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: code }] },
    ],
  },
});

export function createWhatsAppSender(opts: { accessToken: string; phoneNumberId: string; fetch?: typeof fetch }): WhatsAppSender {
  const post = async (message: object): Promise<WhatsAppResult> => {
    try {
      const res = await (opts.fetch ?? fetch)(`${GRAPH_URL}/${opts.phoneNumberId}/messages`, {
        method: "POST",
        headers: { authorization: `Bearer ${opts.accessToken}`, "content-type": "application/json" },
        body: JSON.stringify(message),
        // Supabase espera 5 segundos al enviar un código.
        signal: AbortSignal.timeout(4_000),
      });
      if (res.ok) return { ok: true };
      // Solo el código y el título del error: el detalle puede traer el teléfono.
      const body = (await res.json().catch(() => null)) as { error?: { code?: number; message?: string } } | null;
      return { ok: false, error: `WhatsApp HTTP ${res.status}: ${body?.error?.message?.slice(0, 160) ?? "sin detalle"}` };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  };
  return {
    sendLoginCode: (phone, code) => post(loginCodeMessage(phone, code)),
  };
}
