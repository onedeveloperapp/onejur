import assert from "node:assert/strict";
import { test } from "node:test";

import { buildSite, fileOf, missingContent, robotsTxt, sitemapXml } from "./files.ts";
import { homeContent, prado } from "./fixture.ts";
import { mapPages } from "./map.ts";
import { isSiteGreeting, phoneBr, renderPage, whatsappHref, type SiteInput } from "./render.ts";

const origin = "https://prado.exemplo.com.br";

function site(): SiteInput {
  const facts = prado();
  const pages = mapPages(facts);
  const contents = new Map(
    pages
      .filter((page) => ["inicio", "area", "equipe", "contato", "vagas", "artigos"].includes(page.role))
      .map((page) => [
        page.key,
        page.key === "inicio"
          ? homeContent()
          : { heading: page.title, lead: page.description, blocks: [], summary: "Uma linha." },
      ]),
  );
  return { facts, pages, contents };
}

test("every page has one h1, lang pt-BR, a title, no script but the structured data, and the WhatsApp button", () => {
  const input = site();
  for (const page of input.pages) {
    const html = renderPage(page, input, { origin });
    assert.equal(html.match(/<h1[\s>]/g)?.length, 1, page.key);
    assert.match(html, /<html lang="pt-BR">/);
    assert.match(html, /<title>[^<]+<\/title>/);
    assert.equal(html.match(/<script(?![^>]*application\/ld\+json)/g), null, page.key);
    assert.doesNotMatch(html, /document\.cookie|gtag|fbq|googletagmanager/i);
    assert.match(html, /https:\/\/wa\.me\/5562900000000\?text=Ol%C3%A1%2C%20vim%20pelo%20site/);
    for (const img of html.match(/<img[^>]*>/g) ?? []) assert.match(img, /alt="[^"]+"/, img);
  }
});

test("an area's button says which area the person came from", () => {
  const input = site();
  const area = input.pages.find((page) => page.role === "area")!;
  const html = renderPage(area, input, { origin });
  assert.ok(html.includes(whatsappHref("5562900000000", "Direito do Consumidor").replace(/&/g, "&amp;")));
  assert.ok(
    isSiteGreeting(decodeURIComponent(whatsappHref("5562900000000", "Direito do Consumidor").split("text=")[1]!)),
  );
  assert.ok(isSiteGreeting("Oi, VIM PELO SITE"));
  assert.ok(!isSiteGreeting("Oi, quero saber de um processo"));
});

test("the home lists the areas, the steps, the team with the photo's alt and the latest article", () => {
  const input = site();
  const html = renderPage(input.pages[0]!, input, { origin });
  assert.match(html, /id="areas"/);
  assert.match(html, /<a href="\/areas\/direito-do-consumidor">Direito do Consumidor<\/a>/);
  assert.match(html, /Como funciona/);
  assert.match(html, /alt="Foto de Ana Prado"/);
  assert.match(html, /Quanto tempo demora uma ação contra o banco/);
  assert.match(html, /Sociedade de advogados inscrita na OAB\/GO 9\.999/);
});

test("a preview carries noindex and each block's key; the published page carries neither", () => {
  const input = site();
  const home = input.pages[0]!;
  const preview = renderPage(home, input, { origin, preview: true });
  assert.match(preview, /noindex/);
  assert.match(preview, /data-block="como-funciona"/);
  const live = renderPage(home, input, { origin });
  assert.doesNotMatch(live, /noindex|data-block/);
});

test("the article shows its author, its dates, its sources and that it does not replace a lawyer", () => {
  const input = site();
  const html = renderPage(
    input.pages.find((page) => page.role === "artigo")!,
    input,
    { origin },
  );
  assert.match(html, /Por Ana Prado, OAB\/GO 99\.991 · publicado em 05\/12\/2026/);
  assert.match(html, /Lei 9\.099\/1995/);
  assert.match(html, /não substitui a análise de um advogado/);
});

test("the privacy page says there is no form, cookie or tracker, from the firm's own data", () => {
  const input = site();
  const html = renderPage(
    input.pages.find((page) => page.role === "privacidade")!,
    input,
    { origin },
  );
  assert.match(html, /não tem formulário, não grava cookies/);
  assert.match(html, /contato@prado-exemplo\.adv\.br/);
  assert.match(html, /Quando você se candidata a uma vaga/);
});

test("the build gives an index.html per page, the 404, the sitemap, robots and only the images the pages use", () => {
  const input = site();
  const files = buildSite(input, {
    origin,
    builtOn: "2026-12-07",
    images: [
      { path: "/fotos/m1.jpg", contentType: "image/jpeg", body: "AAAA", encoding: "base64" },
      { path: "/fotos/outra.jpg", contentType: "image/jpeg", body: "AAAA", encoding: "base64" },
    ],
  });
  const paths = files.map((file) => file.path);
  assert.ok(paths.includes("index.html"));
  assert.ok(paths.includes("areas/direito-do-consumidor/index.html"));
  assert.ok(paths.includes("404.html"));
  assert.ok(paths.includes("fotos/m1.jpg"));
  assert.ok(!paths.includes("fotos/outra.jpg"));
  assert.equal(fileOf("/"), "index.html");
  const sitemap = sitemapXml(input, origin, "2026-12-07");
  assert.equal(sitemap.match(/<url>/g)!.length, input.pages.length);
  assert.match(
    sitemap,
    /<loc>https:\/\/prado\.exemplo\.com\.br\/artigos\/quanto-tempo-demora-uma-acao-contra-o-banco<\/loc><lastmod>2026-12-05<\/lastmod>/,
  );
  assert.equal(robotsTxt(origin), "User-agent: *\nAllow: /\n\nSitemap: https://prado.exemplo.com.br/sitemap.xml\n");
});

test("the site waits for the words of every page OneJur writes", () => {
  const input = site();
  assert.deepEqual(missingContent(input), []);
  const contents = new Map(input.contents);
  contents.delete("equipe");
  assert.deepEqual(missingContent({ pages: input.pages, contents }), ["equipe"]);
});

test("phone numbers are written as Brazil writes them", () => {
  assert.equal(phoneBr("5562900000000"), "(62) 9 0000-0000");
  assert.equal(phoneBr("6230000000"), "(62) 3000-0000");
});
