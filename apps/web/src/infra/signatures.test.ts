// Connecting a firm's ZapSign account (parity CA-050) against a ZapSign that answers as production did on 2026-12-17:
// an account with no "Plano de API" is refused before its webhook is taken or anything is kept, since every document
// would be refused; one with the plan takes the webhook with the connection's header; a refused token says so. The
// check of the plan never makes a document.
import { ZAPSIGN_WEBHOOK_HEADER } from "@onejur/signatures/providers/zapsign";
import { describe, expect, it } from "vitest";
import { checkSignatureAccount, ZAPSIGN_WEBHOOK_PATH } from "./signatures.ts";

const TOKEN = "zapsign-token-inventado";
const ORIGIN = "https://dev.onejur.invalid";

function zapsign(account: { plan: boolean }) {
  const calls: { method: string; path: string; body: Record<string, unknown> }[] = [];
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const fetchStub = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const url = new URL(String(input));
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    calls.push({ method: init?.method ?? "GET", path: url.pathname, body });
    if (new Headers(init?.headers).get("authorization") !== `Bearer ${TOKEN}`) {
      return json(403, { detail: "Verifique se seu API TOKEN está correto." });
    }
    if (url.pathname === "/api/v1/docs/") {
      if (!account.plan) return json(402, "É obrigatório contratar um Plano de API para utilizá-la em modo produção.");
      return json(400, { message: "Envie o PDF e ao menos um signatário." });
    }
    if (url.pathname === "/api/v1/user/company/webhook/") return json(200, { id: 305332 });
    if (url.pathname === "/api/v1/user/company/webhook/header/") return json(200, null);
    return new Response("", { status: 404 });
  }) as typeof fetch;
  return { calls, fetch: fetchStub };
}

const given = {
  method: "zapsign" as const,
  environment: "production" as const,
  token: TOKEN,
  cryptKey: null,
  safe: null,
  previousWebhook: null,
};

describe("connecting a ZapSign account", () => {
  it("refuses an account with no API plan before its webhook is taken", async () => {
    const platform = zapsign({ plan: false });
    const checked = await checkSignatureAccount(given, { fetch: platform.fetch, origin: ORIGIN });
    expect(checked).toEqual({ kind: "refused", code: "signature_api_plan" });
    expect(platform.calls.map((c) => c.path)).toEqual(["/api/v1/docs/"]);
    // The body asked has no PDF and no signer: it can never become a document.
    expect(platform.calls[0]?.body).toEqual({});
  });

  it("takes the webhook with the connection's header on an account with the plan, and keeps only its hash", async () => {
    const platform = zapsign({ plan: true });
    const checked = await checkSignatureAccount(given, { fetch: platform.fetch, origin: ORIGIN });
    expect(checked.kind).toBe("ready");
    if (checked.kind !== "ready") return;
    expect(checked.payload).toEqual({ api_token: TOKEN, environment: "production" });
    expect(checked.metadata.webhook_id).toBe("305332");
    expect(checked.metadata.webhook_sha256).toMatch(/^[0-9a-f]{64}$/u);
    expect(checked.label).toBe("ZapSign");
    const hook = platform.calls.find((c) => c.path === "/api/v1/user/company/webhook/");
    expect(hook?.body).toEqual({ url: `${ORIGIN}${ZAPSIGN_WEBHOOK_PATH}`, type: "" });
    const header = platform.calls.find((c) => c.path === "/api/v1/user/company/webhook/header/");
    expect((header?.body.headers as { name: string }[])[0]?.name).toBe(ZAPSIGN_WEBHOOK_HEADER);
  });

  it("says a refused token as such", async () => {
    const platform = zapsign({ plan: true });
    const checked = await checkSignatureAccount(
      { ...given, token: "outro-token" },
      { fetch: platform.fetch, origin: ORIGIN },
    );
    expect(checked).toEqual({ kind: "refused", code: "signature_token_refused" });
  });
});
