#!/usr/bin/env node
/**
 * The JavaScript each route downloads on a first visit, gzipped, against budgets.json (docs/PLANO.md 4.8, measure 7):
 * Next 16 no longer prints the sizes in `next build`, so this asks a running build for each route's HTML and sums
 * the scripts it references. A route over its budget, or grown more than the ratchet allows over its recorded size,
 * fails.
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

if (record && !problems.some((p) => p.includes("answered"))) {
  budgets.javascript.recorded = measured;
  fs.writeFileSync(budgetsFile, `${JSON.stringify(budgets, null, 2)}\n`);
  console.log("Recorded today's sizes in budgets.json.");
}
if (problems.length) {
  console.error(`JavaScript budget failed:\n${problems.map((p) => `  ${p}`).join("\n")}`);
  process.exitCode = 1;
}
