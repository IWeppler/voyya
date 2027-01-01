/**
 * Configura WhatsApp en Meta (ADR 0141). Lee `.env.whatsapp`. Se puede correr las veces que haga falta:
 *   npm run whatsapp:setup -w @pedilo/api               crea la plantilla del código y muestra cómo está todo
 *   npm run whatsapp:setup -w @pedilo/api -- --register además activa el número (pide WHATSAPP_PIN, 6 dígitos)
 */
import { GRAPH_URL, LOGIN_TEMPLATE } from "../modules/whatsapp/client";

const need = (name: string): string => {
  const value = process.env[name]?.trim();
  if (!value) {
    console.error(`Falta ${name} en services/api/.env.whatsapp. Pasos en docs/WHATSAPP.md.`);
    process.exit(1);
  }
  return value;
};
const token = need("WHATSAPP_ACCESS_TOKEN");
const phoneId = need("WHATSAPP_PHONE_NUMBER_ID");
const accountId = need("WHATSAPP_BUSINESS_ACCOUNT_ID");

async function graph<T>(path: string, body?: object): Promise<T> {
  const res = await fetch(`${GRAPH_URL}/${path}`, {
    method: body ? "POST" : "GET",
    headers: { authorization: `Bearer ${token}`, ...(body && { "content-type": "application/json" }) },
    ...(body && { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: { message: string; error_user_msg?: string } };
  if (!res.ok) throw new Error(json.error?.error_user_msg ?? json.error?.message ?? `HTTP ${res.status}`);
  return json;
}

let failed = false;
const step = async (name: string, run: () => Promise<string>) => {
  try {
    console.log(`✓ ${name}: ${await run()}`);
  } catch (err) {
    failed = true;
    console.error(`✗ ${name}: ${err instanceof Error ? err.message : String(err)}`);
  }
};

if (process.argv.includes("--register")) {
  const pin = need("WHATSAPP_PIN");
  await step("Activar el número", async () => {
    await graph(`${phoneId}/register`, { messaging_product: "whatsapp", pin });
    return "listo";
  });
}
await step("Número", async () => {
  const p = await graph<{ display_phone_number: string; verified_name: string; quality_rating?: string }>(
    `${phoneId}?fields=display_phone_number,verified_name,quality_rating`,
  );
  return `${p.display_phone_number}, se muestra como «${p.verified_name}», calidad ${p.quality_rating ?? "sin datos"}`;
});
await step("Plantilla del código", async () => {
  type Template = { name: string; language: string; status: string };
  const { data } = await graph<{ data: Template[] }>(`${accountId}/message_templates?name=${LOGIN_TEMPLATE.name}&fields=name,language,status`);
  const current = data.find((t) => t.name === LOGIN_TEMPLATE.name && t.language === LOGIN_TEMPLATE.language);
  if (current) return `estado ${current.status}`;
  const created = await graph<{ status: string }>(`${accountId}/message_templates`, {
    name: LOGIN_TEMPLATE.name,
    language: LOGIN_TEMPLATE.language,
    category: "authentication",
    components: [
      { type: "body", add_security_recommendation: true },
      { type: "footer", code_expiration_minutes: LOGIN_TEMPLATE.minutes },
      { type: "buttons", buttons: [{ type: "otp", otp_type: "copy_code" }] },
    ],
  });
  return `creada, estado ${created.status}`;
});
process.exitCode = failed ? 1 : 0;
