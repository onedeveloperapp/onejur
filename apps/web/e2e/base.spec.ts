// What the old product's Playwright checked that still applies (parity PL-038; the specification is the old
// apps/web/e2e/baseline.spec.ts): the pages opened by a link answer with no session, load no tracker, send no
// referrer, stay out of the index and carry their token nowhere but their own address; the logged area asks for the
// sign-in and keeps where the person was going; the WhatsApp webhook takes nothing that is not signed. With no
// invented data: a token of the right shape that opens nothing, as a person who opens an old link sees it.
import { expect, test } from "./apoio/teste.ts";
import { checkScreen, fitsWidth, TRACKER, trackers } from "./apoio/leitura.ts";

const TOKEN = "AbCdEfGhIjKlMnOpQrStUvWxYz012345";

// The pages a client or an invited person opens send no referrer; the test court, a tool of the test firms, only keeps
// its token to itself.
const BY_LINK = [
  { path: `/c/${TOKEN}`, what: "a página do cliente", referrer: true },
  { path: `/assinar/${TOKEN}`, what: "a página só de assinar", referrer: true },
  { path: `/convite/${TOKEN}`, what: "o convite", referrer: true },
  { path: `/parar-email/${TOKEN}`, what: "parar o e-mail da manhã", referrer: true },
  { path: `/t/${TOKEN}`, what: "o tribunal de teste", referrer: false },
];

for (const { path, what, referrer } of BY_LINK) {
  test(`${what} abre sem sessão, sem rastreador, sem referência e sem levar o token adiante`, async ({ page }) => {
    const tracked: string[] = [];
    page.on("request", (request) => {
      if (TRACKER.test(request.url())) tracked.push(new URL(request.url()).hostname);
    });
    const response = await page.goto(path);
    expect(response?.status(), "answers by itself, never through the sign-in").toBe(200);
    expect(new URL(page.url()).pathname).toBe(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    if (referrer) await expect(page.locator('meta[name="referrer"]')).toHaveAttribute("content", "no-referrer");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/u);
    expect(await trackers(page), "no tracker on a page by link").toEqual([]);
    expect(tracked, "no request to a tracker").toEqual([]);
    const carried = await page.evaluate(
      (token) =>
        [...document.querySelectorAll("[href], [src], [content], [action]")]
          .map((el) => ["href", "src", "content", "action"].map((name) => el.getAttribute(name) ?? "").join(" "))
          .filter((value) => value.includes(token)).length,
      TOKEN,
    );
    expect(carried, "the token stays in the address alone: no link, canonical or card carries it").toBe(0);
    expect(await fitsWidth(page), "fits the width").toBe(true);
    await checkScreen(page, path.replace(TOKEN, "<token>"));
  });
}

test("as páginas sem sessão passam pelo axe e pelas regras de texto", async ({ page }) => {
  for (const path of ["/entrar", "/senha", "/verificar", "/", "/contato"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    expect(await trackers(page), `no tracker before consent at ${path}`).toEqual([]);
    await checkScreen(page, path);
  }
});

test("a área logada pede a entrada e guarda para onde a pessoa ia", async ({ page }) => {
  const routes = [
    "/inicio",
    "/casos",
    "/casos/00000000-0000-4000-8000-000000000000",
    "/pessoas",
    "/atendimento",
    "/agenda",
    "/prazos",
    "/publicacoes",
    "/protocolo",
    "/aprovacoes",
    "/biblioteca",
    "/trabalho-do-onejur",
    "/equipe",
    "/configurar",
    "/settings",
    "/admin",
  ];
  const lost: string[] = [];
  for (const route of routes) {
    await page.goto(route);
    const url = new URL(page.url());
    expect(url.pathname, `${route} asks for the sign-in`).toBe("/entrar");
    if (url.searchParams.get("next") !== route) lost.push(route);
  }
  expect(lost, "the sign-in keeps where the person was going (next=)").toEqual([]);
});

test("o webhook do WhatsApp não aceita nada sem assinatura nem responde a um desafio que não deu", async ({
  request,
}) => {
  // The vendor has no session: the route answers by itself, and checks every delivery's signature (AT-001).
  const challenge = await request.get(
    "/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=um-token-qualquer&hub.challenge=1158201444",
    { maxRedirects: 0 },
  );
  expect(challenge.status(), "a challenge with a token it did not give").toBe(403);
  expect(await challenge.text()).not.toContain("1158201444");
  const delivery = JSON.stringify({ object: "whatsapp_business_account", entry: [] });
  const unsigned = await request.post("/api/webhooks/whatsapp", {
    data: delivery,
    headers: { "content-type": "application/json" },
    maxRedirects: 0,
  });
  expect(unsigned.status(), "a delivery with no signature").toBe(401);
  const forged = await request.post("/api/webhooks/whatsapp", {
    data: delivery,
    headers: { "content-type": "application/json", "x-hub-signature-256": `sha256=${"0".repeat(64)}` },
    maxRedirects: 0,
  });
  expect(forged.status(), "a delivery with a forged signature").toBe(401);
});
