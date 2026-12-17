import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { allowed, parseRobots, ROBOTS_MAX_BYTES, rulesFor } from "./robots.ts";

/** robots.txt as RFC 9309 and Google read it. */

const ROBOTS = `
# comentário
Disallow: /antes-de-tudo

User-agent: *
Disallow: /area-do-cliente
Allow: /area-do-cliente/entrar
Disallow: /*.pdf$

User-agent: GPTBot
user-agent: ClaudeBot
Disallow: /

User-agent: gptbot
Allow: /blog/

User-agent: Googlebot/2.1
Disallow: /rascunhos

Sitemap: https://www.escritorio-exemplo.test/sitemap.xml
Content-Usage: train-ai=n
Crawl-delay: 5
`;

describe("robots.txt", () => {
  it("the groups that name a crawler are merged, and a named group replaces the * group (RFC 9309, Google)", () => {
    const robots = parseRobots(ROBOTS);
    assert.deepEqual(
      rulesFor(robots, "GPTBot").rules.map((rule) => `${rule.type} ${rule.path}`),
      ["disallow /", "allow /blog/"],
    );
    assert.equal(rulesFor(robots, "GPTBot").via, "own");
    // ClaudeBot shares the first GPTBot group only
    assert.deepEqual(
      rulesFor(robots, "claudebot").rules.map((rule) => rule.path),
      ["/"],
    );
    // Googlebot has its own group, so the * rules do not reach it
    assert.equal(allowed(robots, "Googlebot", "/area-do-cliente").allowed, true);
    assert.equal(allowed(robots, "Googlebot", "/rascunhos/x").allowed, false);
    // a crawler nobody names follows *
    assert.equal(rulesFor(robots, "OAI-SearchBot").via, "*");
    assert.equal(allowed(robots, "OAI-SearchBot", "/area-do-cliente/processos").allowed, false);
  });

  it("the longest rule wins and an allow of the same length beats a disallow", () => {
    const robots = parseRobots(ROBOTS);
    assert.equal(allowed(robots, "PerplexityBot", "/area-do-cliente/entrar/1").allowed, true, "the longer allow wins");
    assert.equal(allowed(robots, "GPTBot", "/blog/artigo").allowed, true, "/blog/ is longer than /");
    assert.equal(allowed(robots, "GPTBot", "/sobre").allowed, false);
    const tie = parseRobots("User-agent: *\nDisallow: /pagina\nAllow: /pagina\n");
    assert.equal(allowed(tie, "Bot", "/pagina").allowed, true);
  });

  it("wildcards, the end anchor, case-sensitive paths, and lines that do not count", () => {
    const robots = parseRobots(ROBOTS);
    assert.equal(allowed(robots, "Bot", "/arquivos/tabela.pdf").allowed, false);
    assert.equal(allowed(robots, "Bot", "/arquivos/tabela.pdf?v=2").allowed, true, "$ anchors the end of the address");
    assert.equal(allowed(robots, "Bot", "/Area-do-cliente").allowed, true, "the path is case-sensitive");
    assert.equal(
      allowed(robots, "Bot", "/antes-de-tudo").allowed,
      true,
      "a rule before any user-agent belongs to no group",
    );
    assert.equal(allowed(robots, "GPTBot", "/robots.txt").allowed, true, "/robots.txt is always allowed");
    assert.deepEqual(robots.sitemaps, ["https://www.escritorio-exemplo.test/sitemap.xml"]);
    assert.deepEqual(robots.preferences, ["Content-Usage: train-ai=n"]);
    const empty = parseRobots("User-agent: *\nDisallow:\n");
    assert.equal(allowed(empty, "Bot", "/tudo").allowed, true, "an empty disallow allows everything");
    assert.equal(allowed(parseRobots(""), "Googlebot", "/").allowed, true, "an empty file allows everything");
  });

  it("non-ASCII paths are compared percent-encoded on both sides", () => {
    const robots = parseRobots("User-agent: *\nDisallow: /previdência\n");
    assert.equal(
      allowed(robots, "Bot", new URL("https://www.escritorio-exemplo.test/previdência/1").pathname).allowed,
      false,
    );
    assert.equal(allowed(robots, "Bot", "/previd%c3%aancia").allowed, false, "lowercase escapes match too");
  });

  it("Applebot follows Googlebot's group when nothing names it (Apple's documentation)", () => {
    const robots = parseRobots("User-agent: Googlebot\nDisallow: /privado\n\nUser-agent: *\nDisallow: /\n");
    assert.equal(allowed(robots, "Applebot", "/blog", { fallback: "Googlebot" }).allowed, true);
    assert.equal(allowed(robots, "Applebot", "/privado", { fallback: "Googlebot" }).via, "fallback:Googlebot");
    assert.equal(allowed(robots, "Applebot", "/blog").allowed, false, "without the fallback it would follow *");
  });

  it("Google reads at most 500 KiB of robots.txt", () => {
    assert.equal(ROBOTS_MAX_BYTES, 500 * 1024);
    const filler = `# ${"x".repeat(600 * 1024)}\n`;
    const robots = parseRobots(`${filler}User-agent: *\nDisallow: /\n`);
    assert.equal(robots.truncated, true);
    assert.equal(allowed(robots, "Bot", "/").allowed, true, "rules past the limit do not count");
  });
});
