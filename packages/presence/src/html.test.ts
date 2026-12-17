import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  bylineOf,
  decodeEntities,
  headerCanonicals,
  indexingRules,
  isArticle,
  isQuestion,
  jsonLdTypes,
  readPage,
} from "./html.ts";
import { parseSitemap } from "./sitemap.ts";

/** What the diagnosis reads of one HTML document, as a crawler that runs no JavaScript reads it. */

const BASE = "https://www.escritorio-exemplo.test/servicos/";
const EN_DASH = String.fromCodePoint(0x2013);
const EM_DASH = String.fromCodePoint(0x2014);

const PAGE = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<title>Silva &amp; Souza Advocacia &#8211; Serviços</title>
<meta name="description" content="Atendimento &quot;de verdade&quot;">
<meta name="ROBOTS" content="index, follow">
<meta name="googlebot" content="max-snippet:0">
<link rel="Canonical" href="/servicos">
<meta property="og:title" content="Serviços"><meta property="og:image:secure_url" content="https://www.escritorio-exemplo.test/og.jpg">
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"LegalService"},{"@type":["WebSite","Thing"]}]}</script>
<script type="application/ld+json"><!-- {"@context":"https://schema.org","@type":"FAQPage"} --></script>
<script type="application/ld+json">{"@type":"Event",}</script>
<script>var t = "<h1>não é título</h1>";</script>
<noscript><img src="https://px.escritorio-exemplo.test/p.gif" width="1" height="1"></noscript>
<body>
<header><nav><ul><li><a href="/">Início</a></li><li><a href="/contato#form">Contato</a></li></ul></nav><h1>Direito do consumidor</h1></header>
<svg><title>ícone</title></svg>
<p>Atendemos em todo o estado, com consulta inicial pelo WhatsApp.</p>
<template><h2>escondido</h2></template>
<div itemscope itemtype="https://schema.org/Attorney"><span itemprop="author">Ana</span></div>
<img src="/a.jpg"><img src="/b.jpg" alt=""><img src="/c.jpg" aria-hidden="true"><img src="/d.jpg" role="presentation">
<script src="http://cdn.escritorio-exemplo.test/app.js"></script>
<aside><ul><li>lateral</li></ul></aside>
<h2>Quanto custa a consulta?</h2><ul><li>A primeira é sem custo</li></ul>
<p>Leia <a href="https://outro-site.test/artigo">o artigo</a> e <a href="mailto:contato@escritorio-exemplo.test">escreva</a> ou <a href="/contato">venha</a>.</p>
<h2>Onde fica?</h2><h3>Endereço</h3>
<footer><h4>Rodapé</h4><p>Contato</p></footer>
</body></html>`;

describe("readPage", () => {
  const page = readPage(PAGE, BASE);

  it("reads what a crawler without JavaScript reads, and nothing from scripts, svg or templates", () => {
    assert.equal(
      page.title,
      `Silva & Souza Advocacia ${EN_DASH} Serviços`,
      "the svg title is not the page title, and the site's own words are kept as written",
    );
    assert.equal(page.description, 'Atendimento "de verdade"');
    assert.deepEqual(page.robots, ["index, follow"]);
    assert.deepEqual(page.googlebot, ["max-snippet:0"]);
    assert.deepEqual(page.canonicals, [{ href: "/servicos", url: "https://www.escritorio-exemplo.test/servicos" }]);
    assert.equal(page.og.image, "https://www.escritorio-exemplo.test/og.jpg");
    assert.equal(page.lang, "pt-BR");
    assert.deepEqual(
      page.headings.map((item) => `${item.level}:${item.text}`),
      ["1:Direito do consumidor", "2:Quanto custa a consulta?", "2:Onde fica?", "3:Endereço", "4:Rodapé"],
    );
    assert.equal(page.headings.at(-1)?.chrome, true, "a heading in the page footer is marked as chrome");
    const texts = page.blocks.flatMap((block) =>
      block.kind === "text" || block.kind === "heading" ? [block.text] : [],
    );
    assert.ok(!texts.some((text) => /não é título|escondido|ícone/.test(text)));
  });

  it("JSON-LD: types from @graph, a commented block still read, a broken block kept with its error", () => {
    assert.equal(page.jsonld.length, 3);
    assert.deepEqual(page.jsonld[0]!.types, ["LegalService", "WebSite", "Thing"]);
    assert.equal(page.jsonld[0]!.context, true);
    assert.deepEqual(page.jsonld[1]!.types, ["FAQPage"]);
    assert.equal(page.jsonld[2]!.ok, false);
    assert.match(page.jsonld[2]!.error ?? "", /JSON|property|position/i);
    assert.deepEqual(page.microdata.types, ["Attorney"]);
    assert.equal(page.microdata.author, true);
    assert.deepEqual(jsonLdTypes([{ "@type": "schema:Organization" }, { "@type": "http://schema.org/Attorney" }]), [
      "Organization",
      "Attorney",
    ]);
  });

  it("images: an empty alt, aria-hidden and role presentation are described; a noscript pixel does not count", () => {
    assert.equal(page.images.count, 4);
    assert.equal(page.images.withoutAlt, 1);
    assert.deepEqual(page.images.samples, ["https://www.escritorio-exemplo.test/a.jpg"]);
    assert.deepEqual(page.insecure, ["http://cdn.escritorio-exemplo.test/app.js"]);
  });

  it("links: http and https only, absolute, without the fragment, each once", () => {
    assert.deepEqual(page.links, [
      "https://www.escritorio-exemplo.test/",
      "https://www.escritorio-exemplo.test/contato",
      "https://outro-site.test/artigo",
    ]);
  });

  it("lists and tables outside the navigation, and the blocks a reader sees in order", () => {
    assert.equal(page.lists, 1, "the nav and aside lists are chrome");
    const kinds = page.blocks.map((block) => (block.kind === "heading" ? `h${block.level}` : block.kind));
    // the page footer is chrome: its heading and text stay out of the blocks
    assert.deepEqual(kinds, ["h1", "text", "text", "h2", "list", "text", "text", "h2", "h3"]);
    const first = page.blocks.find((block) => block.kind === "text");
    assert.equal(
      first?.kind === "text" ? first.text : null,
      "Atendemos em todo o estado, com consulta inicial pelo WhatsApp.",
    );
    assert.ok(page.mainWords < page.words, "the navigation, the aside and the footer are not the main text");
  });

  it("a missing </head> does not swallow the body", () => {
    const loose = readPage(
      "<html><head><title>T</title><meta name=description content=d><body><h1>Oi</h1><p>Texto da página.</p>",
      "https://www.escritorio-exemplo.test/",
    );
    assert.equal(loose.title, "T");
    assert.equal(loose.description, "d");
    assert.deepEqual(
      loose.headings.map((item) => item.text),
      ["Oi"],
    );
    assert.equal(loose.words, 4);
  });

  it("a page a script framework draws: the empty mount element and the noscript that asks for JavaScript", () => {
    const shell = readPage(
      `<html><head><title>Escritório</title></head><body><noscript>You need to enable JavaScript to run this app.</noscript><div id="root"></div><script src="/static/js/main.js"></script></body></html>`,
      "https://www.escritorio-exemplo.test/",
    );
    assert.equal(shell.appShell, "root");
    assert.equal(shell.noscriptAsksJs, true);
    assert.ok(shell.mainWords < 50, "only the noscript sentence, far from a page's text");
    const next = readPage(
      `<html><body><div id="__next"></div><noscript>Ative o JavaScript para ver este site.</noscript></body></html>`,
      "https://www.escritorio-exemplo.test/",
    );
    assert.equal(next.appShell, "__next");
    assert.equal(next.noscriptAsksJs, true);
    const served = readPage(
      `<html><body><div id="root"><h1>Direito de família</h1><p>Atendimento em todo o estado.</p></div></body></html>`,
      "https://www.escritorio-exemplo.test/",
    );
    assert.equal(served.appShell, null, "a mount element the server already filled is not a shell");
    assert.equal(page.appShell, null);
    assert.equal(page.noscriptAsksJs, false, "a noscript pixel does not ask for JavaScript");
  });
});

describe("indexingRules", () => {
  const facts = (head: string) =>
    readPage(`<html><head>${head}</head><body><h1>T</h1></body></html>`, "https://www.escritorio-exemplo.test/");

  it("reads noindex and none from the robots and googlebot tags, and the snippet rules", () => {
    const rules = indexingRules(
      facts(
        `<meta name="robots" content="NOINDEX, follow"><meta name="googlebot" content="none"><meta name="robots" content="max-snippet:0">`,
      ),
    );
    assert.deepEqual(rules.noindex, [
      { rule: "noindex", where: "etiqueta robots" },
      { rule: "none", where: "etiqueta googlebot" },
    ]);
    assert.deepEqual(rules.nosnippet, [{ rule: "max-snippet:0", where: "etiqueta robots" }]);
    assert.deepEqual(indexingRules(facts(`<meta name="robots" content="index, follow, max-snippet:-1">`)), {
      noindex: [],
      nosnippet: [],
      unavailable: [],
    });
  });

  it("reads the X-Robots-Tag header: all of it, or only the part for googlebot, and unavailable_after with its comma", () => {
    assert.deepEqual(indexingRules(null, { "x-robots-tag": "noindex" }).noindex, [
      { rule: "noindex", where: "cabeçalho X-Robots-Tag" },
    ]);
    assert.deepEqual(
      indexingRules(null, { "x-robots-tag": "bingbot: noindex" }).noindex,
      [],
      "a rule for another crawler does not reach Google",
    );
    assert.deepEqual(indexingRules(null, { "x-robots-tag": "bingbot: noarchive, googlebot: nosnippet" }).nosnippet, [
      { rule: "nosnippet", where: "cabeçalho X-Robots-Tag" },
    ]);
    const until = indexingRules(null, {
      "x-robots-tag": "unavailable_after: Sunday, 01-Jul-2029 15:00:00 BRT, noarchive",
    });
    assert.deepEqual(until.unavailable, [
      { date: "Sunday, 01-Jul-2029 15:00:00 BRT", where: "cabeçalho X-Robots-Tag" },
    ]);
    assert.deepEqual(until.noindex, []);
  });

  it("the canonical of a Link header", () => {
    const headers = {
      link: `<https://www.escritorio-exemplo.test/fonte.woff2>; rel=preload, </servicos>; rel="canonical"`,
    };
    assert.deepEqual(headerCanonicals(headers, BASE), [
      { href: "/servicos", url: "https://www.escritorio-exemplo.test/servicos" },
    ]);
    assert.deepEqual(headerCanonicals({}, BASE), []);
  });
});

describe("the small readers", () => {
  it("questions are a title that ends with ? or opens like one; 'Quem somos' and 'O que dizem' are not", () => {
    for (const text of [
      "Quanto custa?",
      "Como funciona a consulta",
      "O que é dano moral",
      "Por que o voo atrasou",
      "How to file",
      "What is a lawsuit",
    ])
      assert.equal(isQuestion(text), true, text);
    for (const text of ["Quem somos", "O que dizem nossos clientes", "Áreas de atuação", ""])
      assert.equal(isQuestion(text), false, text);
  });

  it("an article and its byline, from every form the diagnosis reads", () => {
    const article = readPage(
      `<html><head><meta property="og:type" content="article"><meta property="article:published_time" content="2026-10-01"></head>
      <body><article><h1>T</h1><p class="post-author">Por Ana</p></article></body></html>`,
      "https://www.escritorio-exemplo.test/",
    );
    assert.equal(isArticle(article), true);
    assert.deepEqual(bylineOf(article), { date: ["etiqueta article"], author: ["assinatura na página"] });
    const notArticle = readPage("<html><body><h1>T</h1><p>x</p></body></html>", "https://www.escritorio-exemplo.test/");
    assert.equal(isArticle(notArticle), false);
    assert.deepEqual(bylineOf(notArticle), { date: [], author: [] });
  });

  it("entities: named, numeric and the dashes, which come from code points", () => {
    assert.equal(decodeEntities("a&nbsp;b &eacute; &#233; &#xE9; &mdash;"), `a b é é é ${EM_DASH}`);
    assert.equal(decodeEntities("&naoexiste; &#0;"), "&naoexiste; &#0;");
  });

  it("sitemaps: urlset, index, text, an HTML page and the rules Google states", () => {
    const set = parseSitemap(
      `<?xml version="1.0"?><urlset xmlns="x"><url><loc>https://www.escritorio-exemplo.test/a</loc></url><url><loc> <![CDATA[https://www.escritorio-exemplo.test/b?c=1&amp;d=2]]> </loc></url><url><loc>/relativo</loc></url></urlset>`,
    );
    assert.equal(set.kind, "urlset");
    assert.deepEqual(set.urls, [
      "https://www.escritorio-exemplo.test/a",
      "https://www.escritorio-exemplo.test/b?c=1&d=2",
      "/relativo",
    ]);
    assert.match(set.problems[0]!, /sem o domínio/);
    const index = parseSitemap(
      `<sitemapindex><sitemap><loc>https://www.escritorio-exemplo.test/s1.xml</loc></sitemap></sitemapindex>`,
    );
    assert.deepEqual([index.kind, index.sitemaps], ["index", ["https://www.escritorio-exemplo.test/s1.xml"]]);
    const text = parseSitemap("https://www.escritorio-exemplo.test/a\nhttps://www.escritorio-exemplo.test/b\n");
    assert.deepEqual([text.kind, text.urls.length, text.problems], ["text", 2, []]);
    assert.equal(parseSitemap("<!doctype html><html><body>oi</body></html>").kind, "html");
    const many = parseSitemap(
      `<urlset>${Array.from({ length: 50001 }, (_, i) => `<url><loc>https://www.escritorio-exemplo.test/${i}</loc></url>`).join("")}</urlset>`,
    );
    assert.match(many.problems.join(" "), /acima do limite de 50000/);
  });
});
