/**
 * The sample of the aggregators' comparative test (D32, parity TB-062), made from the public DJEN instead of asked of
 * a firm:
 *
 *   node --experimental-strip-types packages/courts/scripts/sample-from-djen.ts
 *     [--courts TJSP,TJRJ,...] [--per 3] [--days 7] [--out .cache/d32/amostra.txt]
 *
 * For each court, the communications the DJEN made available on each of the last days (yesterday first, `--days` at
 * most), read a page of 100 at a time, five pages a day at most, until the court has `--per` small-claims civil
 * lawsuits and `--per` ordinary civil ones, spread over the systems its communications link to
 * (`@onejur/courts/sample`). Its first court beside the others is TJGO, read by `compare-sources.ts --projudi` as the
 * reference no vendor's copy is.
 *
 * The numbers go to the file, one a line, and nowhere else: what is printed is counted, court by court, by kind and by
 * system. The DJEN is public, and asks for no key; its reference allows twenty calls a minute, so one call goes every
 * three and a half seconds, and a 429 waits a minute. The file stays in `.cache/` (out of git) on the machine that ran
 * it: it holds lawsuits of people who are no client of OneJur's, read only to measure the vendors.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { candidateOf, chooseSample, sampleFull, type DjenListed, type SampleCandidate } from "../src/sample.ts";

const args = process.argv.slice(2);
const option = (name: string, fallback: string): string =>
  args.includes(name) ? (args[args.indexOf(name) + 1] ?? fallback) : fallback;

const COURTS = option("--courts", "TJGO,TJSP,TJRJ,TJMG,TJPR,TJRS,TJSC,TJBA,TJPE,TJDFT,TJCE")
  .split(",")
  .map((court) => court.trim().toUpperCase())
  .filter((court) => /^[A-Z0-9]{2,8}$/.test(court));
const PER = Math.max(1, Math.min(10, Number(option("--per", "3")) || 3));
const DAYS = Math.max(1, Math.min(15, Number(option("--days", "7")) || 7));
const OUT = path.resolve(option("--out", ".cache/d32/amostra.txt"));
const PAGES_A_DAY = 5;
const PACE_MS = 3500;
const BASE = "https://comunicaapi.pje.jus.br/api/v1/comunicacao";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A day before today in Brazil's official time, as YYYY-MM-DD. */
function dayBefore(days: number): string {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const day = new Date(`${today}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() - days);
  return day.toISOString().slice(0, 10);
}

let last = 0;
/** One page of a court's communications of a day: its items, or null when the DJEN did not answer it. */
async function page(court: string, day: string, number: number): Promise<DjenListed[] | null> {
  const query = new URLSearchParams({
    siglaTribunal: court,
    dataDisponibilizacaoInicio: day,
    dataDisponibilizacaoFim: day,
    pagina: String(number),
    itensPorPagina: "100",
  });
  for (let waits = 0; waits < 3; waits += 1) {
    const gap = last + PACE_MS - Date.now();
    if (gap > 0) await sleep(gap);
    last = Date.now();
    let response: Response;
    try {
      response = await fetch(`${BASE}?${query}`, { signal: AbortSignal.timeout(30_000) });
    } catch {
      return null;
    }
    if (response.status === 429) {
      await sleep(61_000);
      continue;
    }
    if (!response.ok) return null;
    try {
      const body = (await response.json()) as { items?: DjenListed[] | null };
      return Array.isArray(body.items) ? body.items : [];
    } catch {
      return null;
    }
  }
  return null;
}

const candidates: SampleCandidate[] = [];
let failed = 0;
for (const court of COURTS) {
  days: for (let back = 1; back <= DAYS; back += 1) {
    const day = dayBefore(back);
    for (let number = 1; number <= PAGES_A_DAY; number += 1) {
      const items = await page(court, day, number);
      if (items === null) {
        failed += 1;
        break;
      }
      for (const item of items) {
        const one = candidateOf(item);
        if (one && one.court === court) candidates.push(one);
      }
      if (sampleFull(chooseSample(candidates, PER), court, PER)) break days;
      if (items.length < 100) break;
    }
  }
}

const chosen = chooseSample(candidates, PER);
mkdirSync(path.dirname(OUT), { recursive: true });
writeFileSync(OUT, chosen.map((one) => one.cnj).join("\n") + "\n", "utf8");

console.log(`${chosen.length} lawsuits in ${OUT}${failed ? ` (${failed} pages the DJEN did not answer)` : ""}`);
console.table(
  COURTS.map((court) => {
    const of = chosen.filter((one) => one.court === court);
    const systems = [...new Set(of.map((one) => one.system))].sort().join(", ");
    return {
      court,
      juizado: of.filter((one) => one.kind === "juizado").length,
      comum: of.filter((one) => one.kind === "comum").length,
      systems,
    };
  }),
);
