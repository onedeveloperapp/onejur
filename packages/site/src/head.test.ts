import assert from "node:assert/strict";
import { test } from "node:test";

import { prado } from "./fixture.ts";
import { headTags, structuredData } from "./head.ts";
import { mapPages } from "./map.ts";

const origin = "https://prado.exemplo.com.br";

test("the home tells the firm and the site, with the address and the areas", () => {
  const facts = prado();
  const home = mapPages(facts)[0]!;
  const [firm, site] = structuredData(home, facts, origin) as [Record<string, unknown>, Record<string, unknown>];
  assert.equal(firm["@type"], "LegalService");
  assert.equal(firm["@id"], `${origin}/#escritorio`);
  assert.deepEqual(firm.knowsAbout, ["Direito do Consumidor", "Direito Trabalhista", "Direito Previdenciário"]);
  assert.equal((firm.address as Record<string, unknown>).addressLocality, "Goiânia");
  assert.equal(firm.logo, undefined);
  assert.equal(site["@type"], "WebSite");
});

test("an article is an Article and a vacancy a JobPosting, each under a trail", () => {
  const facts = prado();
  const pages = mapPages(facts);
  const article = structuredData(
    pages.find((page) => page.role === "artigo")!,
    facts,
    origin,
  );
  assert.equal(article[0]!["@type"], "BreadcrumbList");
  assert.equal(article[1]!["@type"], "Article");
  assert.equal(article[1]!.datePublished, "2026-12-05");
  const vacancy = structuredData(
    pages.find((page) => page.role === "vaga")!,
    facts,
    origin,
  );
  const posting = vacancy[1]!;
  assert.equal(posting["@type"], "JobPosting");
  assert.equal(posting.validThrough, "2026-12-31");
  assert.equal(
    ((posting.jobLocation as Record<string, unknown>).address as Record<string, unknown>).addressLocality,
    "Goiânia",
  );
});

test("the head has the canonical address, or noindex in a preview, and escapes what it prints", () => {
  const facts = { ...prado(), firm: { ...prado().firm, name: 'Prado & "Serra"' } };
  const home = mapPages(facts)[0]!;
  const head = headTags(home, facts, { origin });
  assert.match(head, /<link rel="canonical" href="https:\/\/prado\.exemplo\.com\.br\/">/);
  assert.match(head, /og:site_name" content="Prado &amp; &quot;Serra&quot;"/);
  assert.doesNotMatch(head, /noindex/);
  const preview = headTags(home, facts, { origin, noindex: true });
  assert.match(preview, /noindex/);
  assert.doesNotMatch(preview, /canonical/);
});

test("structured data never closes its script early", () => {
  const facts = prado();
  facts.areas[0]!.name = "</script><script>x";
  const head = headTags(mapPages(facts)[0]!, facts, { origin });
  assert.equal(head.match(/<\/script>/g)!.length, head.match(/<script type="application\/ld\+json">/g)!.length);
});
