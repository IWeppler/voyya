import { importPKCS8, SignJWT } from "jose";

/**
 * Revocar «Iniciar sesión con Apple» cuando la persona elimina su cuenta: Apple lo pide. La app
 * confirma con Apple y manda un código de un solo uso; acá se canjea por un token y se revoca, sin guardarlo.
 */
export interface AppleAuth {
  teamId: string;
  keyId: string;
  /** Contenido del archivo .p8. */
  privateKey: string;
  /** El bundle id de la app de iPhone. */
  clientId: string;
}

const APPLE = "https://appleid.apple.com";
const TIMEOUT_MS = 8_000;

export async function revokeAppleSignIn(apple: AppleAuth, authorizationCode: string, fetchImpl: typeof fetch = fetch): Promise<void> {
  const clientSecret = await new SignJWT({})
    .setProtectedHeader({ alg: "ES256", kid: apple.keyId })
    .setIssuer(apple.teamId)
    .setSubject(apple.clientId)
    .setAudience(APPLE)
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(await importPKCS8(apple.privateKey, "ES256"));
  const post = async (path: string, params: Record<string, string>) => {
    const res = await fetchImpl(`${APPLE}${path}`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: apple.clientId, client_secret: clientSecret, ...params }).toString(),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Apple respondió ${res.status} en ${path}`);
    return res;
  };
  const tokens = (await (await post("/auth/token", { grant_type: "authorization_code", code: authorizationCode })).json()) as {
    refresh_token?: string;
    access_token?: string;
  };
  const token = tokens.refresh_token ?? tokens.access_token;
  if (!token) throw new Error("Apple no devolvió un token para revocar");
  await post("/auth/revoke", { token, token_type_hint: tokens.refresh_token ? "refresh_token" : "access_token" });
}
