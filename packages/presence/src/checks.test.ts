import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { AI_CRAWLERS, PURPOSES } from "./bots.ts";
import { countsOf, runChecks, type Probe, type RobotsRead, type Scan, type ScanPage } from "./checks.ts";
import { readPage } from "./html.ts";
import { parseRobots } from "./robots.ts";
import { CHECKS, GROUPS } from "./rules.ts";
import { SOURCES } from "./sources.ts";
import type { ChecksResult } from "./checks.ts";
import type { FetchedPage, PageSource, SpeedResult } from "./types.ts";

/** The checks over a scan built by hand: each finding from the reading that proves it, and none from a clean site. */

const ORIGIN = "https://www.escritorio-exemplo.test";
const NOW = new Date("2026-12-07T12:00:00Z");

type PageSpec = {
  url: string;
  html?: string;
  status?: number;
  headers?: Record<string, string>;
  source?: PageSource;
  finalUrl?: string;
  contentType?: string;
  error?: FetchedPage["error"];
};

const HOME_LD = `<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"LegalService","name":"Silva e Souza Advocacia"},{"@type":"WebSite","url":"${ORIGIN}/"}]}</script>`;

/** A page with everything a crawler asks for: its own title and description, the canonical, the preview, one h1 and text. */
function clean(path: string, title: string, extra: { head?: string; body?: string } = {}): string {
  const url = `${ORIGIN}${path}`;
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${title}</title>
<meta name="description" content="Descrição própria de ${title}.">
<link rel="canonical" href="${url}">
<meta property="og:title" content="${title}"><meta property="og:image" content="${ORIGIN}/og.jpg"><meta property="og:type" content="website"><meta property="og:url" content="${url}">
${extra.head ?? ""}</head><body><header><nav><a href="/">Início</a></nav></header>
<main><h1>${title}</h1><p>Atendimento a clientes em todo o estado, com a primeira conversa pelo WhatsApp do escritório.</p>
<img src="/equipe.jpg" alt="A equipe do escritório">${extra.body ?? ""}</main></body></html>`;
}

function fetched(spec: PageSpec): FetchedPage {
  const status = spec.error ? null : (spec.status ?? 200);
  const contentType = spec.error ? null : (spec.contentType ?? "text/html; charset=utf-8");
  return {
    url: spec.url,
    finalUrl: spec.finalUrl ?? spec.url,
    status,
    redirects: spec.finalUrl ? [{ url: spec.url, status: 301, location: spec.finalUrl }] : [],
    headers: { ...(contentType ? { "content-type": contentType } : {}), ...(spec.headers ?? {}) },
    body: null,
    truncated: false,
    contentType,
    error: spec.error ?? null,
  };
}

type ScanSpec = {
  pages: PageSpec[];
  robots?: string | RobotsRead["kind"];
  /** The addresses the sitemap lists; null for no sitemap found. */
  sitemap?: string[] | null;
  soft404?: Probe;
  http?: Probe;
  speed?: SpeedResult[] | null;
};

function scanOf(spec: ScanSpec): Scan {
  const pages: ScanPage[] = spec.pages.map((page, index) => {
    const fetch = fetched(page);
    const html =
      fetch.status !== null && fetch.status < 400 && /html/.test(fetch.contentType ?? "")
        ? (page.html ?? clean(new URL(fetch.finalUrl ?? page.url).pathname, `Página ${index}`))
        : null;
    const listed = spec.sitemap ? spec.sitemap.includes(page.url) : null;
    return {
      requested: page.url,
      source: page.source ?? (index === 0 ? "home" : "sitemap"),
      fetch,
      page: html === null ? null : readPage(html, fetch.finalUrl ?? page.url),
      inSitemap: listed,
      sitemapVariant: null,
    };
  });
  const robotsText = spec.robots ?? `User-agent: *\nDisallow:\n\nSitemap: ${ORIGIN}/sitemap.xml\n`;
  const robots: RobotsRead =
    robotsText === "absent" || robotsText === "unreachable" || robotsText === "html" || robotsText === "ok"
      ? {
          url: `${ORIGIN}/robots.txt`,
          kind: robotsText,
          status: robotsText === "absent" ? 404 : robotsText === "unreachable" ? 503 : 200,
          error: null,
          parsed: null,
        }
      : { url: `${ORIGIN}/robots.txt`, kind: "ok", status: 200, error: null, parsed: parseRobots(robotsText) };
  const sitemap = spec.sitemap === undefined ? spec.pages.map((page) => page.url) : spec.sitemap;
  return {
    input: `${ORIGIN}/`,
    origin: ORIGIN,
    pages,
    robots: { [ORIGIN]: robots },
    sitemaps: sitemap
      ? {
          found: true,
          guessed: false,
          complete: true,
          files: [
            {
              url: `${ORIGIN}/sitemap.xml`,
              via: "robots",
              status: 200,
              kind: "urlset",
              count: sitemap.length,
              problems: [],
              truncated: false,
            },
          ],
          urls: new Map(sitemap.map((url) => [url, url])),
          skippedFiles: 0,
        }
      : {
          found: false,
          guessed: true,
          complete: false,
          files: [
            {
              url: `${ORIGIN}/sitemap.xml`,
              via: "guess",
              status: 404,
              kind: null,
              count: 0,
              problems: [],
              truncated: false,
            },
          ],
          urls: new Map(),
          skippedFiles: 0,
        },
    probes: {
      soft404: spec.soft404 ?? {
        url: `${ORIGIN}/pagina-que-nao-existe-1a2b3c4d`,
        status: 404,
        redirects: [],
        error: null,
      },
      http: spec.http ?? {
        url: "http://www.escritorio-exemplo.test/",
        status: 301,
        redirects: [{ url: "http://www.escritorio-exemplo.test/", status: 301, location: `${ORIGIN}/` }],
        error: null,
      },
    },
    speed: spec.speed ?? null,
    limits: { maxPages: 10, skipped: 0 },
  };
}

const HOME: PageSpec = { url: `${ORIGIN}/`, html: clean("/", "Silva e Souza Advocacia", { head: HOME_LD }) };
const SITE: PageSpec[] = [HOME, { url: `${ORIGIN}/areas` }, { url: `${ORIGIN}/contato` }];

const ids = (result: ChecksResult) => result.findings.map((finding) => finding.id);
const findingOf = (result: ChecksResult, id: string) => {
  const finding = result.findings.find((item) => item.id === id);
  assert.ok(finding, `expected the finding ${id}, got ${ids(result).join(", ") || "none"}`);
  return finding;
};

describe("runChecks", () => {
  it("a clean site has no finding that blocks or must be fixed, and says what it did not check", () => {
    const result = runChecks(scanOf({ pages: SITE }), { now: NOW });
    assert.deepEqual(ids(result), []);
    assert.deepEqual(countsOf(result.findings), { bloqueia: 0, corrigir: 0, melhorar: 0, escolha: 0 });
    assert.equal(result.crawlers.length, AI_CRAWLERS.length);
    assert.ok(result.crawlers.every((row) => row.access === "allowed"));
    assert.equal(result.crawlers.find((row) => row.token === "Googlebot")?.choice, "like_google");
    assert.equal(result.crawlers.find((row) => row.token === "OAI-SearchBot")?.choice, "allowed");
    const whats = result.notChecked.map((item) => item.what);
    assert.ok(whats.includes("Velocidade e Core Web Vitals"), "no speed provider: said, not passed over");
    assert.ok(whats.includes("Se as IAs citam o site hoje"));
    assert.ok(whats.some((what) => what.startsWith("O que o Search Console mostra")));
    assert.ok(whats.includes("Bloqueio de robôs no firewall ou na hospedagem"));
  });

  it("noindex in the tag or the header blocks the page", () => {
    const result = runChecks(
      scanOf({
        pages: [
          HOME,
          {
            url: `${ORIGIN}/areas`,
            html: clean("/areas", "Áreas", { head: `<meta name="robots" content="noindex, follow">` }),
          },
          { url: `${ORIGIN}/contato`, headers: { "x-robots-tag": "noindex" } },
        ],
      }),
      { now: NOW },
    );
    const noindex = findingOf(result, "noindex");
    assert.equal(noindex.group, "bloqueia");
    assert.equal(noindex.count, 2);
    assert.deepEqual(
      noindex.occurrences.map((item) => item.evidence),
      [
        "/areas traz noindex na etiqueta robots. O sitemap lista este endereço.",
        "/contato traz noindex na cabeçalho X-Robots-Tag. O sitemap lista este endereço.",
      ],
    );
  });

  it("the same title on several pages, and an image without alt", () => {
    const result = runChecks(
      scanOf({
        pages: [
          HOME,
          { url: `${ORIGIN}/areas`, html: clean("/areas", "Silva e Souza Advocacia") },
          {
            url: `${ORIGIN}/contato`,
            html: clean("/contato", "Contato", { body: `<img src="/mapa.png"><img src="/selo.png" alt="">` }),
          },
        ],
      }),
      { now: NOW },
    );
    const repeated = findingOf(result, "title_repeated");
    assert.equal(repeated.group, "corrigir");
    assert.equal(repeated.count, 2);
    assert.equal(repeated.occurrences[0]!.evidence, `"Silva e Souza Advocacia" em 2 páginas: /, /areas.`);
    const alt = findingOf(result, "images_without_alt");
    assert.equal(alt.group, "corrigir");
    assert.equal(alt.occurrences[0]!.evidence, "/contato: 1 de 3 imagens sem o atributo alt, como /mapa.png.");
  });

  it("an address that does not exist and answers 200 is a soft 404; one that goes elsewhere is not", () => {
    const soft = runChecks(
      scanOf({
        pages: SITE,
        soft404: { url: `${ORIGIN}/pagina-que-nao-existe-1a2b3c4d`, status: 200, redirects: [], error: null },
      }),
      { now: NOW },
    );
    const finding = findingOf(soft, "soft_404");
    assert.equal(finding.group, "corrigir");
    assert.equal(finding.occurrences[0]!.evidence, "/pagina-que-nao-existe-1a2b3c4d, que não existe, respondeu 200.");
    const redirected = runChecks(
      scanOf({
        pages: SITE,
        soft404: {
          url: `${ORIGIN}/pagina-que-nao-existe-1a2b3c4d`,
          status: 200,
          redirects: [{ url: `${ORIGIN}/pagina-que-nao-existe-1a2b3c4d`, status: 302, location: `${ORIGIN}/` }],
          error: null,
        },
      }),
      { now: NOW },
    );
    assert.ok(!ids(redirected).includes("soft_404"));
  });

  it("a page robots.txt closes to Googlebot blocks, with the rule that decided", () => {
    const result = runChecks(
      scanOf({
        pages: SITE,
        robots: `User-agent: Googlebot\nDisallow: /contato\n\nUser-agent: *\nDisallow:\n\nSitemap: ${ORIGIN}/sitemap.xml\n`,
      }),
      { now: NOW },
    );
    const blocked = findingOf(result, "googlebot_blocked");
    assert.equal(blocked.group, "bloqueia");
    assert.equal(
      blocked.occurrences[0]!.evidence,
      `/contato está bloqueada pela regra "Disallow: /contato" do grupo dele. O sitemap lista este endereço.`,
    );
    assert.equal(result.crawlers.find((row) => row.token === "Googlebot")?.access, "partial");
  });

  it("AI search crawlers blocked are the firm's choice, never an error: nothing blocks and nothing must be fixed", () => {
    const robots = `User-agent: OAI-SearchBot\nUser-agent: PerplexityBot\nUser-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nDisallow:\n\nSitemap: ${ORIGIN}/sitemap.xml\n`;
    const result = runChecks(scanOf({ pages: SITE, robots }), { now: NOW });
    const counts = countsOf(result.findings);
    assert.equal(counts.bloqueia, 0);
    assert.equal(counts.corrigir, 0);
    const search = findingOf(result, "ai_search_blocked");
    assert.equal(search.group, "escolha");
    assert.deepEqual(
      search.occurrences.map((item) => item.evidence.split(" (")[0]),
      ["OAI-SearchBot", "PerplexityBot"],
    );
    assert.match(
      search.occurrences[0]!.evidence,
      /pela regra "Disallow: \/" do grupo dele: o site não aparece nas respostas de busca do ChatGPT/,
    );
    assert.deepEqual(
      search.sources.map((source) => source.id),
      ["openai-bots", "perplexity-bots"],
    );
    assert.equal(findingOf(result, "ai_training_blocked").group, "escolha");
    const oai = result.crawlers.find((row) => row.token === "OAI-SearchBot");
    assert.deepEqual([oai?.access, oai?.choice, oai?.blockedPages.length], ["blocked", "blocked", 3]);
  });

  it("robots.txt that does not answer blocks everything, for Google and every AI", () => {
    const result = runChecks(scanOf({ pages: SITE, robots: "unreachable" }), { now: NOW });
    assert.equal(findingOf(result, "robots_unreachable").group, "bloqueia");
    assert.ok(result.crawlers.every((row) => row.access === "blocked_by_error" && row.choice === "blocked_by_error"));
    assert.ok(!ids(result).some((id) => id.startsWith("ai_")), "an AI block that comes from the error is not a choice");
  });

  it("unavailable_after blocks only once its date has passed", () => {
    const page = { url: `${ORIGIN}/areas`, headers: { "x-robots-tag": "unavailable_after: 2026-06-30T00:00:00Z" } };
    const past = runChecks(scanOf({ pages: [HOME, page] }), { now: NOW });
    assert.equal(
      findingOf(past, "unavailable_after").occurrences[0]!.evidence,
      "/areas expirou em 2026-06-30T00:00:00Z (cabeçalho X-Robots-Tag).",
    );
    const before = runChecks(scanOf({ pages: [HOME, page] }), { now: new Date("2026-01-01T00:00:00Z") });
    assert.ok(!ids(before).includes("unavailable_after"));
  });

  it("a site that does not open says so and nothing else", () => {
    const result = runChecks(
      scanOf({ pages: [{ url: `${ORIGIN}/`, error: { code: "dns", message: "o domínio não foi encontrado" } }] }),
      { now: NOW },
    );
    assert.deepEqual(ids(result), ["site_unreachable"]);
    assert.equal(result.findings[0]!.occurrences[0]!.evidence, `${ORIGIN}/: o domínio não foi encontrado.`);
    assert.deepEqual(result.notChecked, [
      { what: "Todo o resto", why: "o site não abriu, então nenhuma página foi lida" },
    ]);
  });

  it("a page a script framework draws must be fixed; a page with its text is not", () => {
    const shell = `<html><head><title>Silva e Souza</title></head><body><div id="root"></div><script src="/app.js"></script></body></html>`;
    const result = runChecks(scanOf({ pages: [HOME, { url: `${ORIGIN}/areas`, html: shell }] }), { now: NOW });
    const finding = findingOf(result, "content_needs_js");
    assert.equal(finding.group, "corrigir");
    assert.equal(
      finding.occurrences[0]!.evidence,
      "/areas: o HTML que o servidor manda tem 0 palavras de texto e nenhum h1, e traz um elemento #root vazio, onde o JavaScript monta a página.",
    );
  });

  it("the home page without who the firm is, a page outside the sitemap, http not sent to https", () => {
    const result = runChecks(
      scanOf({
        pages: [
          { url: `${ORIGIN}/`, html: clean("/", "Silva e Souza Advocacia") },
          { url: `${ORIGIN}/areas`, source: "link" },
        ],
        sitemap: [`${ORIGIN}/`],
        http: { url: "http://www.escritorio-exemplo.test/", status: 200, redirects: [], error: null },
      }),
      { now: NOW },
    );
    assert.equal(
      findingOf(result, "home_identity").occurrences[0]!.evidence,
      "A página inicial não tem Organization nem WebSite.",
    );
    assert.equal(findingOf(result, "not_in_sitemap").occurrences[0]!.evidence, "/areas não está no sitemap.");
    assert.equal(
      findingOf(result, "http_not_redirected").occurrences[0]!.evidence,
      "http://www.escritorio-exemplo.test/ abre a página (200) em vez de levar ao https.",
    );
  });

  it("the speed findings and the accessibility come from the measurement", () => {
    const speed: SpeedResult[] = [
      {
        outcome: "measured",
        url: `${ORIGIN}/`,
        strategy: "mobile",
        analyzedAt: "2026-12-04T13:20:11.512Z",
        fieldSource: "page",
        field: { lcpMs: 4200, inpMs: 150, cls: 0.05 },
        lab: null,
        opportunities: [],
        accessibility: {
          score: 81,
          failed: [{ id: "image-alt", title: "Os elementos de imagem não têm atributos [alt]", items: 3 }],
        },
      },
      {
        outcome: "limit",
        url: `${ORIGIN}/`,
        strategy: "desktop",
        detail: "o Google recusou o teste sem chave, por limite de uso (429)",
      },
    ];
    const result = runChecks(scanOf({ pages: SITE, speed }), { now: NOW });
    assert.equal(findingOf(result, "speed_poor").group, "corrigir");
    assert.deepEqual(result.accessibility, [
      {
        url: `${ORIGIN}/`,
        strategy: "mobile",
        score: 81,
        failed: [{ id: "image-alt", title: "Os elementos de imagem não têm atributos [alt]", items: 3 }],
      },
    ]);
    assert.equal(result.speed.length, 2);
    assert.ok(
      result.notChecked.some((item) => item.what === "A velocidade de / no computador" && item.why.includes("429")),
    );
    assert.ok(!result.notChecked.some((item) => item.what === "Velocidade e Core Web Vitals"));
  });

  it("the findings come in the order of their groups and ranks", () => {
    const result = runChecks(
      scanOf({
        pages: [
          { url: `${ORIGIN}/`, html: clean("/", "Silva e Souza Advocacia") },
          { url: `${ORIGIN}/areas`, headers: { "x-robots-tag": "noindex" } },
        ],
        robots: `User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nDisallow:\n\nSitemap: ${ORIGIN}/sitemap.xml\n`,
        soft404: { url: `${ORIGIN}/pagina-que-nao-existe-1a2b3c4d`, status: 200, redirects: [], error: null },
      }),
      { now: NOW },
    );
    assert.deepEqual(ids(result), ["noindex", "soft_404", "home_identity", "ai_training_blocked"]);
  });
});

describe("the copy people read", () => {
  const DASHES = /[\u2012-\u2015]/u;
  const EMOJI = /\p{Extended_Pictographic}/u;
  const BANNED = /desbloqueie|potencialize|sem esforço|soluções inovadoras/i;
  const check = (where: string, text: string | null | undefined) => {
    if (!text) return;
    assert.ok(!DASHES.test(text), `${where} has a dash: ${text}`);
    assert.ok(!text.includes("!"), `${where} has an exclamation mark: ${text}`);
    assert.ok(!EMOJI.test(text), `${where} has an emoji: ${text}`);
    assert.ok(!BANNED.test(text), `${where} has a banned word: ${text}`);
  };

  it("the titles, the fixes, the groups, the crawlers, the purposes and the sources", () => {
    for (const item of CHECKS) {
      check(`${item.id}.title`, item.title);
      check(`${item.id}.fix`, item.fix);
    }
    for (const group of GROUPS) check(`group ${group.id}`, group.label);
    for (const crawler of AI_CRAWLERS) {
      check(`${crawler.token}.ifBlocked`, crawler.ifBlocked);
      check(`${crawler.token}.product`, crawler.product);
    }
    for (const [purpose, text] of Object.entries(PURPOSES)) check(`purpose ${purpose}`, text);
    for (const source of SOURCES) check(`source ${source.id}`, source.what);
  });

  it("every evidence and every line of what was not checked, from a site that triggers most checks", () => {
    const messy = `<html><head><title>Página</title><meta name="robots" content="noindex"><meta name="googlebot" content="nosnippet">
<link rel="canonical" href="/outra"><script type="application/ld+json">{"@type":"Event",}</script></head>
<body><h2>Quanto custa?</h2><h4>Detalhe</h4><img src="/a.jpg"><script src="http://cdn.escritorio-exemplo.test/x.js"></script></body></html>`;
    const results = [
      runChecks(
        scanOf({
          pages: [
            { url: `${ORIGIN}/`, html: messy },
            { url: `${ORIGIN}/areas`, html: messy },
            { url: `${ORIGIN}/antigo`, finalUrl: `${ORIGIN}/novo` },
            { url: `${ORIGIN}/sumiu`, status: 404 },
            {
              url: `${ORIGIN}/loop`,
              error: { code: "redirect_loop", message: "entra num ciclo de redirecionamentos" },
            },
            { url: `${ORIGIN}/tabela.pdf`, contentType: "application/pdf" },
            { url: `${ORIGIN}/app`, html: `<html><body><noscript>Ative o JavaScript.</noscript></body></html>` },
          ],
          robots: `User-agent: Googlebot\nDisallow: /areas\n\nUser-agent: *\nDisallow: /\n`,
          sitemap: null,
          soft404: { url: `${ORIGIN}/x`, status: 200, redirects: [], error: null },
          http: {
            url: "http://www.escritorio-exemplo.test/",
            status: 302,
            redirects: [{ url: "http://www.escritorio-exemplo.test/", status: 302, location: `${ORIGIN}/` }],
            error: null,
          },
          speed: [
            {
              outcome: "measured",
              url: `${ORIGIN}/`,
              strategy: "mobile",
              analyzedAt: "2026-12-04T13:20:11.512Z",
              fieldSource: "origin",
              field: { lcpMs: 3000, inpMs: 600, cls: 0.3 },
              lab: null,
              opportunities: [],
              accessibility: null,
            },
            {
              outcome: "error",
              url: `${ORIGIN}/`,
              strategy: "desktop",
              reason: "page_error",
              detail: "o Google não conseguiu abrir a página (500)",
            },
          ],
        }),
        { now: NOW },
      ),
      runChecks(
        scanOf({ pages: [{ url: `${ORIGIN}/`, error: { code: "timeout", message: "o site não respondeu a tempo" } }] }),
        { now: NOW },
      ),
      runChecks(scanOf({ pages: SITE, robots: "unreachable" }), { now: NOW }),
      runChecks(scanOf({ pages: SITE, robots: "html", speed: [] }), { now: NOW }),
    ];
    const seen = new Set<string>();
    for (const result of results) {
      for (const finding of result.findings) {
        seen.add(finding.id);
        for (const item of finding.occurrences) check(`${finding.id} evidence`, item.evidence);
      }
      for (const item of result.notChecked) {
        check("notChecked.what", item.what);
        check("notChecked.why", item.why);
      }
      for (const report of result.speed) check("speed detail", report.detail);
      for (const row of result.crawlers) check(`${row.token} rule`, row.rule);
    }
    assert.ok(seen.size >= 25, `only ${seen.size} checks were exercised: ${[...seen].join(", ")}`);
  });
});
