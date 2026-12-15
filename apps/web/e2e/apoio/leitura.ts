// What a person reads on a screen of a journey, checked as drawn (docs/PLANO.md 4.8, Jornadas): axe with no critical
// violation, and the copy rules (rule 18) on the visible text and the attributes a reader hears or sees. The rules
// mirror apps/web/src/infra/copy-rules.test.ts, which checks the same on the code and the catalogs; that file is a
// test and exports nothing, so the patterns are kept here in one place and must change with it.
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

const BANNED = ["desbloqueie", "potencialize", "sem esforço", "soluções inovadoras"];
// © stays on purpose (the site's footer), though Unicode counts it among the pictographs.
const EMOJI = /(?!©)\p{Extended_Pictographic}/u;
// The name written before 2026-12-10 (Onejuri) is a wrong name too. A lowercase onejur stays: it is the domain.
const WRONG_NAMES = /\b(?:ONE|Onejur|ONEJUR|One [Jj]ur|One[Jj]uri|Onej[uú]ri|ONEJURI|onejuri)\b/u;

/** What the copy rules find in one text: a dash, an exclamation mark, an emoji, a banned word, a misspelled name. */
export function copyProblems(text: string): string[] {
  const found: string[] = [];
  if (/[—–]/u.test(text)) found.push("a dash");
  if (text.includes("!")) found.push("an exclamation mark");
  if (EMOJI.test(text)) found.push("an emoji");
  for (const word of BANNED) if (text.toLowerCase().includes(word)) found.push(`"${word}"`);
  if (WRONG_NAMES.test(text)) found.push("the product's name misspelled");
  return found;
}

/** The text a person reads on the page: the visible lines and the alt, aria-label, title and placeholder. */
async function readable(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const lines = (document.body?.innerText ?? "").split("\n");
    const attributes = [...document.querySelectorAll("[alt], [aria-label], [title], [placeholder]")].flatMap((el) =>
      ["alt", "aria-label", "title", "placeholder"].map((name) => el.getAttribute(name) ?? ""),
    );
    return [...lines, ...attributes, document.title].map((line) => line.trim()).filter(Boolean);
  });
}

/** The copy rules on what the page draws now: each offending line with what it has. */
export async function copyOnPage(page: Page): Promise<string[]> {
  const found: string[] = [];
  for (const line of await readable(page)) {
    for (const problem of copyProblems(line)) found.push(`"${line.slice(0, 120)}" has ${problem}`);
  }
  return [...new Set(found)];
}

/** Axe's critical violations on the page now, by rule and target (never the markup, which may carry data). */
export async function criticalAxe(page: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze();
  return results.violations
    .filter((violation) => violation.impact === "critical")
    .map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`);
}

/**
 * Checks a screen of a journey where it stands: axe and the copy rules, each soft, so a journey goes on and says every
 * screen that failed. `copy: false` for the operator's console, which the copy rules exempt.
 */
export async function checkScreen(page: Page, where: string, options: { copy?: boolean } = {}): Promise<void> {
  expect.soft(await criticalAxe(page), `axe: critical violations at ${where}`).toEqual([]);
  if (options.copy !== false) expect.soft(await copyOnPage(page), `the copy rules at ${where}`).toEqual([]);
}

/** Whether the page fits its width, with no sideways scroll. */
export async function fitsWidth(page: Page): Promise<boolean> {
  return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
}

/** A tracker's address (GA4, Google Tag Manager, Meta's Pixel), for the scripts and the requests of a page. */
export const TRACKER = /googletagmanager|google-analytics|gtag\/js|connect\.facebook|fbevents|facebook\.com\/tr/u;

/** The trackers the page loaded: their scripts, and the globals they leave (gtag, dataLayer, fbq). */
export async function trackers(page: Page): Promise<string[]> {
  return page.evaluate((source) => {
    const pattern = new RegExp(source, "u");
    const scripts = [...document.scripts].map((script) => script.src).filter((src) => pattern.test(src));
    const globals = ["gtag", "dataLayer", "fbq", "_fbq"].filter((name) => name in window);
    return [...scripts, ...globals];
  }, TRACKER.source);
}
