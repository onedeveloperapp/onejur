import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { diagnoseSite } from "./diagnose.ts";
import { FakePageFetcher, FakeSpeedProvider, type FakeResponse } from "./fake.ts";
import type { SpeedMeasured } from "./types.ts";

/** The whole diagnosis, end to end, over a site in memory. */

const ORIGIN = "https://www.escritorio-exemplo.test";
const HOME = `${ORIGIN}/`;
const NOW = new Date("2026-12-07T12:00:00Z");
const LD = `<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"LegalService","name":"Silva e Souza Advocacia"},{"@type":"WebSite","url":"${HOME}"}]}</script>`;

function page(path: string, title: string, extra: { head?: string; body?: string } = {}): FakeResponse {
  const url = `${ORIGIN}${path}`;
  return {
    body: `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${title}</title>
<meta name="description" content="Descrição própria de ${title}.">
<link rel="canonical" href="${url}">
<meta property="og:title" content="${title}"><meta property="og:image" content="${ORIGIN}/og.jpg"><meta property="og:type" content="website"><meta property="og:url" content="${url}">
${extra.head ?? ""}</head><body><main><h1>${title}</h1><p>Atendimento a clientes em todo o estado, com a primeira conversa pelo WhatsApp.</p>${extra.body ?? ""}</main></body></html>`,
  };
}

const LINKS = `<nav><a href="/areas">Áreas</a> <a href="/contato#formulario">Contato</a> <a href="/contato">Fale conosco</a> <a href="/tabela-de-honorarios.pdf">Tabela</a> <a href="https://outro-site.test/">Parceiro</a> <a href="mailto:contato@escritorio-exemplo.test">E-mail</a></nav>`;

function site(options: { sitemap?: string[] | null; robots?: string } = {}): Record<string, FakeResponse> {
  const sitemap = options.sitemap === undefined ? [HOME, `${ORIGIN}/areas`, `${ORIGIN}/contato`] : options.sitemap;
  const robots = options.robots ?? `User-agent: *\nDisallow:\n${sitemap ? `\nSitemap: ${ORIGIN}/sitemap.xml\n` : ""}`;
  return {
    [HOME]: page("/", "Silva e Souza Advocacia", { head: LD, body: LINKS }),
    [`${ORIGIN}/areas`]: page("/areas", "Áreas de atuação"),
    [`${ORIGIN}/contato`]: page("/contato", "Contato"),
    [`${ORIGIN}/robots.txt`]: { headers: { "content-type": "text/plain" }, body: robots },
    ...(sitemap
      ? {
          [`${ORIGIN}/sitemap.xml`]: {
            headers: { "content-type": "application/xml" },
            body: `<?xml version="1.0"?><urlset>${sitemap.map((url) => `<url><loc>${url}</loc></url>`).join("")}</urlset>`,
          },
        }
      : {}),
    "http://www.escritorio-exemplo.test/": { redirect: HOME },
  };
}

const FAST: SpeedMeasured = {
  outcome: "measured",
  url: HOME,
  strategy: "mobile",
  analyzedAt: "2026-12-04T13:20:11.512Z",
  fieldSource: "page",
  field: { lcpMs: 2000, inpMs: 150, cls: 0.05 },
  lab: null,
  opportunities: [],
  accessibility: {
    score: 92,
    failed: [{ id: "color-contrast", title: "As cores não têm contraste suficiente", items: 2 }],
  },
};

describe("diagnoseSite", () => {
  it("a clean site is ready: it reads the home, robots.txt, the sitemap, its pages, an address that does not exist and the http address", async () => {
    const fetcher = new FakePageFetcher(site());
    const report = await diagnoseSite("www.escritorio-exemplo.test", { fetcher, now: NOW });
    assert.equal(report.verdict, "ready");
    assert.deepEqual(report.counts, { bloqueia: 0, corrigir: 0, melhorar: 0, escolha: 0 });
    assert.deepEqual(report.findings, []);
    assert.equal(report.url, HOME);
    assert.equal(report.origin, ORIGIN);
    assert.equal(report.checkedAt, "2026-12-07T12:00:00.000Z");
    assert.deepEqual(
      report.pages.map((item) => [item.url, item.source, item.status, item.title]),
      [
        [HOME, "home", 200, "Silva e Souza Advocacia"],
        [`${ORIGIN}/areas`, "sitemap", 200, "Áreas de atuação"],
        [`${ORIGIN}/contato`, "sitemap", 200, "Contato"],
      ],
    );
    assert.deepEqual(report.pages[0]!.jsonLdTypes, ["LegalService", "WebSite"]);
    assert.equal(report.pages[0]!.lang, "pt-BR");
    assert.equal(report.crawlers.length, 16);
    assert.ok(report.crawlers.every((row) => row.access === "allowed"));
    assert.deepEqual(report.speed, []);
    assert.deepEqual(report.accessibility, []);
    assert.ok(report.notChecked.some((item) => item.what === "Velocidade e Core Web Vitals"));

    const asked = fetcher.requests;
    assert.deepEqual(asked.slice(0, 3), [HOME, `${ORIGIN}/robots.txt`, `${ORIGIN}/sitemap.xml`]);
    assert.deepEqual(asked.slice(3, 5).sort(), [`${ORIGIN}/areas`, `${ORIGIN}/contato`]);
    assert.match(asked[5]!, /^https:\/\/www\.escritorio-exemplo\.test\/pagina-que-nao-existe-[0-9a-f]{8}$/);
    assert.deepEqual(
      asked.slice(6),
      ["http://www.escritorio-exemplo.test/", HOME],
      "the http address and the one hop it leads to",
    );
  });

  it("reads no more pages than asked, the home included, and says how many of the sitemap were left", async () => {
    const many = Array.from({ length: 20 }, (_, i) => `${ORIGIN}/artigos/${i + 1}`);
    const entries = site({ sitemap: [HOME, ...many] });
    for (const [i, url] of many.entries()) entries[url] = page(new URL(url).pathname, `Artigo ${i + 1}`);
    const report = await diagnoseSite(HOME, { fetcher: new FakePageFetcher(entries), maxPages: 5, now: NOW });
    assert.equal(report.pages.length, 5);
    assert.deepEqual(
      report.pages.slice(1).map((item) => item.url),
      many.slice(0, 4),
    );
    assert.ok(
      report.notChecked.some(
        (item) => item.what === "16 páginas do sitemap" && item.why === "a conferência lê até 5 páginas",
      ),
    );
    assert.equal(report.verdict, "ready");
  });

  it("without a sitemap, it follows the home page's own links on the same host, never a file or another site", async () => {
    const fetcher = new FakePageFetcher(site({ sitemap: null }));
    const report = await diagnoseSite(HOME, { fetcher, now: NOW });
    assert.deepEqual(
      report.pages.map((item) => [item.url, item.source]),
      [
        [HOME, "home"],
        [`${ORIGIN}/areas`, "link"],
        [`${ORIGIN}/contato`, "link"],
      ],
    );
    for (const guess of ["/sitemap.xml", "/sitemap_index.xml", "/wp-sitemap.xml"])
      assert.ok(fetcher.requests.includes(`${ORIGIN}${guess}`), guess);
    assert.ok(!fetcher.requests.some((url) => url.includes("outro-site") || url.endsWith(".pdf")));
    const missing = report.findings.find((item) => item.id === "sitemap_missing");
    assert.equal(missing?.group, "melhorar");
    assert.equal(report.verdict, "ready", "a missing sitemap is to improve, not to fix");
  });

  it("a page typed in the address is read as named, right after the home", async () => {
    const report = await diagnoseSite(`${ORIGIN}/contato`, { fetcher: new FakePageFetcher(site()), now: NOW });
    assert.deepEqual(
      report.pages.slice(0, 2).map((item) => [item.url, item.source]),
      [
        [HOME, "home"],
        [`${ORIGIN}/contato`, "named"],
      ],
    );
    assert.equal(report.pages.length, 3, "the page typed is not read twice");
  });

  it("a site that answers 200 to an address that does not exist is not ready", async () => {
    const report = await diagnoseSite(HOME, {
      fetcher: new FakePageFetcher(site(), { fallback: page("/", "Silva e Souza Advocacia") }),
      now: NOW,
    });
    assert.equal(report.verdict, "not_ready");
    assert.ok(report.findings.some((item) => item.id === "soft_404" && item.group === "corrigir"));
  });

  it("AI crawlers the firm blocked are a choice, and the site stays ready", async () => {
    const robots = `User-agent: GPTBot\nUser-agent: ClaudeBot\nUser-agent: OAI-SearchBot\nDisallow: /\n\nUser-agent: *\nDisallow:\n\nSitemap: ${ORIGIN}/sitemap.xml\n`;
    const report = await diagnoseSite(HOME, { fetcher: new FakePageFetcher(site({ robots })), now: NOW });
    assert.equal(report.verdict, "ready");
    assert.deepEqual(
      report.findings.map((item) => [item.id, item.group]),
      [
        ["ai_search_blocked", "escolha"],
        ["ai_training_blocked", "escolha"],
      ],
    );
    assert.equal(report.counts.escolha, 2);
  });

  it("measures the home page's speed on the phone and on the computer, and its accessibility", async () => {
    const speed = new FakeSpeedProvider({ [HOME]: FAST });
    const report = await diagnoseSite(HOME, { fetcher: new FakePageFetcher(site()), speed, now: NOW });
    assert.deepEqual(speed.calls, [
      { url: HOME, strategy: "mobile" },
      { url: HOME, strategy: "desktop" },
    ]);
    assert.deepEqual(
      report.speed.map((item) => [item.strategy, item.outcome, item.basis, item.verdict]),
      [
        ["mobile", "measured", "page", "good"],
        ["desktop", "measured", "page", "good"],
      ],
    );
    assert.equal(report.accessibility.length, 2);
    assert.deepEqual(report.accessibility[0]!.failed, [
      { id: "color-contrast", title: "As cores não têm contraste suficiente", items: 2 },
    ]);
    assert.ok(!report.notChecked.some((item) => item.what === "Velocidade e Core Web Vitals"));
    assert.equal(report.verdict, "ready");
  });

  it("after a limit on the phone, it does not ask for the computer, and says why speed was not checked", async () => {
    const speed = new FakeSpeedProvider({ [HOME]: FAST }, { limitAfter: 0 });
    const report = await diagnoseSite(HOME, { fetcher: new FakePageFetcher(site()), speed, now: NOW });
    assert.equal(speed.calls.length, 1);
    assert.deepEqual(
      report.speed.map((item) => [item.strategy, item.outcome]),
      [
        ["mobile", "limit"],
        ["desktop", "limit"],
      ],
    );
    assert.ok(
      report.notChecked.some((item) => item.what === "Velocidade e Core Web Vitals" && item.why.includes("limite")),
    );
    assert.equal(report.verdict, "ready", "speed that was not measured is said, never counted against the site");
  });

  it("a site that does not open is unreachable, with nothing else read", async () => {
    const fetcher = new FakePageFetcher({ "https://nao-existe.escritorio-exemplo.test/": { error: "dns" } });
    const report = await diagnoseSite("nao-existe.escritorio-exemplo.test", {
      fetcher,
      speed: new FakeSpeedProvider(),
      now: NOW,
    });
    assert.equal(report.verdict, "unreachable");
    assert.equal(report.origin, null);
    assert.deepEqual(
      report.findings.map((item) => item.id),
      ["site_unreachable"],
    );
    assert.deepEqual(
      report.pages.map((item) => [item.url, item.status, item.error]),
      [["https://nao-existe.escritorio-exemplo.test/", null, "o domínio não foi encontrado"]],
    );
    assert.deepEqual(
      fetcher.requests,
      ["https://nao-existe.escritorio-exemplo.test/"],
      "a name that does not exist is not tried again on http",
    );
    for (const input of ["", "   ", "http://"])
      assert.equal((await diagnoseSite(input, { fetcher, now: NOW })).verdict, "unreachable", JSON.stringify(input));
  });

  it("when https does not answer and no scheme was typed, it tries http, and says the site has no https", async () => {
    const fetcher = new FakePageFetcher({
      "https://antigo.escritorio-exemplo.test/": { error: "refused" },
      "http://antigo.escritorio-exemplo.test/": page("/", "Escritório Antigo"),
    });
    const report = await diagnoseSite("antigo.escritorio-exemplo.test", { fetcher, now: NOW });
    assert.equal(report.origin, "http://antigo.escritorio-exemplo.test");
    assert.equal(report.verdict, "not_ready");
    assert.ok(report.findings.some((item) => item.id === "not_https"));
    const typed = await diagnoseSite("https://antigo.escritorio-exemplo.test/", {
      fetcher: new FakePageFetcher({ "https://antigo.escritorio-exemplo.test/": { error: "refused" } }),
      now: NOW,
    });
    assert.equal(typed.verdict, "unreachable", "a scheme typed is kept");
  });

  it("never asks an internal address, even when a sitemap or a link points to one", async () => {
    const entries = site({
      sitemap: [HOME, "http://169.254.169.254/latest/meta-data/", "http://127.0.0.1:8080/admin"],
    });
    const fetcher = new FakePageFetcher(entries);
    await diagnoseSite(HOME, { fetcher, now: NOW });
    assert.ok(!fetcher.requests.some((url) => /169\.254|127\.0\.0\.1/.test(url)), "only the site's own origin is read");
  });
});
