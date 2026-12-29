import { decodeJwt, decodeProtectedHeader, exportPKCS8, generateKeyPair } from "jose";
import { describe, expect, it } from "vitest";

import { revokeAppleSignIn } from "../src/lib/apple-auth";

const setup = async (reply: (url: string) => Response) => {
  const { privateKey } = await generateKeyPair("ES256", { extractable: true });
  const calls: Array<{ url: string; body: URLSearchParams }> = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    calls.push({ url, body: new URLSearchParams(String(init.body)) });
    return reply(url);
  }) as unknown as typeof fetch;
  return { calls, fetchImpl, apple: { teamId: "TEAM123456", keyId: "KEY1234567", privateKey: await exportPKCS8(privateKey), clientId: "ar.voyya.customer" } };
};

describe("revocar el ingreso con Apple (ADR 0123)", () => {
  it("canjea el código y revoca el token", async () => {
    const { calls, fetchImpl, apple } = await setup((url) => (url.endsWith("/auth/token") ? Response.json({ refresh_token: "r1", access_token: "a1" }) : new Response(null, { status: 200 })));
    await revokeAppleSignIn(apple, "codigo", fetchImpl);
    expect(calls.map((c) => c.url)).toEqual(["https://appleid.apple.com/auth/token", "https://appleid.apple.com/auth/revoke"]);
    expect(calls[0]!.body.get("code")).toBe("codigo");
    expect(calls[1]!.body.get("token")).toBe("r1");
    const secret = calls[1]!.body.get("client_secret")!;
    expect(decodeProtectedHeader(secret)).toMatchObject({ alg: "ES256", kid: "KEY1234567" });
    expect(decodeJwt(secret)).toMatchObject({ iss: "TEAM123456", sub: "ar.voyya.customer", aud: "https://appleid.apple.com" });
  });

  it("si Apple rechaza el código, falla sin intentar revocar", async () => {
    const { calls, fetchImpl, apple } = await setup(() => new Response(null, { status: 400 }));
    await expect(revokeAppleSignIn(apple, "vencido", fetchImpl)).rejects.toThrow("400");
    expect(calls).toHaveLength(1);
  });
});
