#!/usr/bin/env node
/**
 * The JavaScript each route downloads on a first visit, gzipped, against budgets.json (docs/PLANO.md 4.8, measure 7):
 * Next 16 no longer prints the sizes in `next build`, so this asks a running build for each route's HTML and sums
 * the scripts it references. A route over its budget, or grown more than the ratchet allows over its recorded size,
 * fails. The public site's pages are held to their HTML and CSS too (budgets.site, docs/PLANO.md F8); each draws one
 * h1, a description no other page has and its canonical, none carries a key of the site's catalog in what it draws,
 * and an address that does not exist answers a real 404.
 *
 *   node scripts/orcamento-js.mjs http://localhost:3200            check
 *   node scripts/orcamento-js.mjs http://localhost:3200 --record   check, and record today's sizes as the ratchet
 */
import fs from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const budgetsFile = path.join(root, "budgets.json");
const base = process.argv[2] ?? "http://localhost:3200";
const record = process.argv.includes("--record");
const budgets = JSON.parse(fs.readFileSync(budgetsFile, "utf8"));
const js = budgets.javascript;

const problems = [];
const measured = {};
for (const [route, limitKb] of Object.entries(js.routes)) {
  const page = await fetch(new URL(route, base), { redirect: "manual" });
  if (page.status !== 200) {
    problems.push(`${route} answered ${page.status}`);
    continue;
  }
  const html = await page.text();
  const sources = [...new Set([...html.matchAll(/<script[^>]+src="([^"]+)"/gu)].map((m) => m[1]))];
  let total = 0;
  for (const src of sources) {
    const body = Buffer.from(await (await fetch(new URL(src, base))).arrayBuffer());
    total += gzipSync(body, { level: 9 }).length;
  }
  const inline = [...html.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/gu)].map((m) => m[1]).join("");
  total += gzipSync(Buffer.from(inline), { level: 9 }).length;
  const kb = Math.round((total / 1024) * 10) / 10;
  measured[route] = kb;
  const before = js.recorded?.[route];
  const ratchet = before === undefined ? null : before + js.ratchetKb;
  const over =
    kb > limitKb
      ? `over its budget of ${limitKb} kB`
      : ratchet !== null && kb > ratchet
        ? `grew more than ${js.ratchetKb} kB over ${before} kB`
        : null;
  console.log(
    `${route}: ${kb} kB of JavaScript in ${sources.length} files (budget ${limitKb} kB${before !== undefined ? `, recorded ${before} kB` : ""})${over ? `: ${over}` : ""}`,
  );
  if (over) problems.push(`${route} ${over}`);
}

// The public site: the HTML of each page and the CSS it links, gzipped, and no catalog key in the words it draws.
const site = budgets.site;
if (site) {
  const keys = Object.keys(
    JSON.parse(fs.readFileSync(path.join(root, "apps/web/src/domains/site/messages.pt-BR.json"), "utf8")),
  ).filter((key) => key.includes("."));
  const descriptions = new Map();
  for (const route of site.routes) {
    const page = await fetch(new URL(route, base), { redirect: "manual" });
    if (page.status !== 200) {
      problems.push(`${route} answered ${page.status}`);
      continue;
    }
    const html = await page.text();
    // The markup: the inline scripts (the page's RSC payload) are JavaScript, counted in the budget above.
    const markup = html.replace(/<script[^>]*>[\s\S]*?<\/script>/gu, "");
    const htmlKb = Math.round((gzipSync(Buffer.from(markup), { level: 9 }).length / 1024) * 10) / 10;
    const sheets = [...new Set([...html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/gu)].map((m) => m[1]))];
    let css = 0;
    for (const href of sheets) {
      const body = Buffer.from(await (await fetch(new URL(href, base))).arrayBuffer());
      css += gzipSync(body, { level: 9 }).length;
    }
    const cssKb = Math.round((css / 1024) * 10) / 10;
    const drawn = html.replace(/<script[\s\S]*?<\/script>/gu, "").replace(/<style[\s\S]*?<\/style>/gu, "");
    const leaked = keys.filter((key) =>
      new RegExp(`(^|[^\\w.-])${key.replaceAll(".", "\\.")}($|[^\\w.-])`, "u").test(drawn),
    );
    console.log(
      `${route}: ${htmlKb} kB of HTML, ${cssKb} kB of CSS in ${sheets.length} files (budget ${site.htmlKb} and ${site.cssKb} kB)`,
    );
    if (htmlKb > site.htmlKb) problems.push(`${route} HTML over its budget of ${site.htmlKb} kB`);
    if (cssKb > site.cssKb) problems.push(`${route} CSS over its budget of ${site.cssKb} kB`);
    if (leaked.length) problems.push(`${route} draws catalog keys: ${leaked.slice(0, 5).join(", ")}`);
    const h1 = (drawn.match(/<h1[\s>]/gu) ?? []).length;
    if (h1 !== 1) problems.push(`${route} draws ${h1} h1, not one`);
    const description = /<meta name="description" content="([^"]*)"/u.exec(html)?.[1] ?? "";
    if (description === "") problems.push(`${route} has no description`);
    else if (descriptions.has(description))
      problems.push(`${route} repeats the description of ${descriptions.get(description)}`);
    else descriptions.set(description, route);
    if (!/<link rel="canonical" href="[^"]+"/u.test(html)) problems.push(`${route} has no canonical`);
  }
  const missing = await fetch(new URL("/uma-pagina-que-nao-existe", base), { redirect: "manual" });
  console.log(`/uma-pagina-que-nao-existe: ${missing.status}`);
  if (missing.status !== 404) problems.push(`an address that does not exist answered ${missing.status}, not 404`);
}

if (record && !problems.some((p) => p.includes("answered"))) {
  budgets.javascript.recorded = measured;
  fs.writeFileSync(budgetsFile, `${JSON.stringify(budgets, null, 2)}\n`);
  console.log("Recorded today's sizes in budgets.json.");
}
if (problems.length) {
  console.error(`JavaScript budget failed:\n${problems.map((p) => `  ${p}`).join("\n")}`);
  process.exitCode = 1;
}
