// The timed walk (docs/PLANO.md 4.8, Tempo na tela; F9): the first contentful paint and the largest contentful paint
// of the home (/inicio), a case's page and the client's page by link, on a computer and on a slow phone (a mid-range
// Android's screen, the CPU slowed 4 times and Chrome's "Slow 4G" through CDP), five runs each in a fresh context, so
// every run is a first visit with nothing cached. It prints the medians and appends them, with the commit and the
// address measured, to docs/medidas/tempo-na-tela.json, which the plan compares at F9 and at each milestone.
//   npm run test:tempo                   against E2E_BASE_URL (a local next start on 3201 by default)
//   E2E_TEMPO_RUNS=3 npm run test:tempo  fewer runs
// The firm, its partner, the case and the link are invented and deleted at the end.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { Browser, BrowserContextOptions, Page } from "@playwright/test";
import { format } from "prettier";
import { BASE_URL, BYPASS_HEADERS, ORIGIN, WEB_DIR } from "./apoio/ambiente.ts";
import { signIn } from "./apoio/inventados.ts";
import { DESKTOP, expect, PHONE, press, test } from "./apoio/teste.ts";

const RUNS = Number(process.env.E2E_TEMPO_RUNS ?? 5);
const OUT = path.resolve(WEB_DIR, "..", "..", "docs", "medidas", "tempo-na-tela.json");

/** Chrome DevTools' "Slow 4G": 150 ms of round trip times 3.75, 1.6 Mbps down and 750 kbps up, each times 0.9. */
const SLOW_4G = {
  offline: false,
  latency: 562.5,
  downloadThroughput: (1.6 * 1024 * 1024 * 0.9) / 8,
  uploadThroughput: (750 * 1024 * 0.9) / 8,
};

const PROFILES = {
  computador: { device: DESKTOP, slow: false },
  "celular lento": { device: PHONE, slow: true },
} as const;

/** Records the paints from the very start of the page: the first contentful one and each largest candidate. */
const OBSERVE = () => {
  const box = { fcp: null as number | null, lcp: null as number | null };
  (window as unknown as { __tempo: typeof box }).__tempo = box;
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) if (entry.name === "first-contentful-paint") box.fcp = entry.startTime;
  }).observe({ type: "paint", buffered: true });
  new PerformanceObserver((list) => {
    const last = list.getEntries().at(-1);
    if (last) box.lcp = last.startTime;
  }).observe({ type: "largest-contentful-paint", buffered: true });
};

async function measure(
  browser: Browser,
  options: BrowserContextOptions,
  slow: boolean,
  address: string,
): Promise<{ fcp: number; lcp: number }> {
  const context = await browser.newContext({ ...options, baseURL: BASE_URL, locale: "pt-BR" });
  try {
    if (Object.keys(BYPASS_HEADERS).length) {
      await context.route(
        (url) => url.origin === ORIGIN,
        (route) => route.continue({ headers: { ...route.request().headers(), ...BYPASS_HEADERS } }),
      );
    }
    await context.addInitScript(OBSERVE);
    const page = await context.newPage();
    if (slow) {
      const cdp = await context.newCDPSession(page);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      await cdp.send("Network.enable");
      await cdp.send("Network.emulateNetworkConditions", SLOW_4G);
    }
    await page.goto(address, { waitUntil: "load", timeout: 120_000 });
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible({ timeout: 60_000 });
    // The largest paint settles once the page stops drawing: a quiet second and a half after its own heading.
    await page.waitForTimeout(1500);
    const box = await page.evaluate(() => (window as unknown as { __tempo: { fcp: number; lcp: number } }).__tempo);
    expect(box.fcp, `a first contentful paint at ${address}`).not.toBeNull();
    return { fcp: Math.round(box.fcp), lcp: Math.round(box.lcp ?? box.fcp) };
  } finally {
    await context.close();
  }
}

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle]! : Math.round((sorted[middle - 1]! + sorted[middle]!) / 2);
};

const commit = () => {
  try {
    return execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: WEB_DIR, encoding: "utf8" }).trim();
  } catch {
    return null;
  }
};

async function linkOf(page: Page): Promise<string> {
  await press(page.getByRole("button", { name: "Preencher à mão" }));
  const area = page.getByLabel("De que é o caso");
  if (await area.count()) await area.selectOption({ label: "Consumidor" });
  await page.getByLabel("Nome completo").fill("Maria da Silva Exemplo");
  await page.getByLabel("CPF").fill("52998224725");
  await page.getByLabel("WhatsApp").fill("62999990000");
  await press(page.getByRole("button", { name: "Abrir o caso" }));
  await page.waitForURL((url) => /^\/casos\/[0-9a-f-]{36}$/u.test(url.pathname));
  const card = page.locator("section", { has: page.getByRole("heading", { name: "O link do cliente" }) });
  await press(card.getByRole("button", { name: "Fazer o link" }));
  const field = card.getByLabel("Endereço do link");
  await expect(field).toBeVisible();
  return new URL(await field.inputValue()).pathname;
}

test("a caminhada cronometrada: o início, um caso e a página do cliente", async ({ inventados, abrir, browser }) => {
  test.setTimeout(30 * 60_000);
  const { sql, tag } = inventados;
  const owner = await inventados.person("socia", "Helena Prado Exemplo");
  const org = await inventados.firm(owner, `Prado Antunes Advocacia ${tag}`);
  await sql`insert into core.firm_areas (org_id, law_area, name, source) values (${org}, 'consumidor', 'Consumidor', 'person')`;

  // The partner's session, a case opened by hand and the client's link: what the walk opens.
  const office = await abrir("computador");
  const p = await office.newPage();
  await signIn(p, owner, "/casos/novo");
  const client = await linkOf(p);
  const casePage = new URL(p.url()).pathname;
  const session = await office.storageState();

  const pages = [
    { name: "/inicio", address: "/inicio", signed: true },
    { name: "/casos/<id>", address: casePage, signed: true },
    { name: "/c/<token>", address: client, signed: false },
  ];
  const result: Record<
    string,
    Record<string, { fcp: number[]; lcp: number[]; fcpMedian: number; lcpMedian: number }>
  > = {};
  for (const [profile, { device, slow }] of Object.entries(PROFILES)) {
    result[profile] = {};
    for (const { name, address, signed } of pages) {
      const runs: { fcp: number; lcp: number }[] = [];
      for (let run = 0; run < RUNS; run += 1) {
        runs.push(await measure(browser, { ...device, ...(signed ? { storageState: session } : {}) }, slow, address));
      }
      const fcp = runs.map((r) => r.fcp);
      const lcp = runs.map((r) => r.lcp);
      result[profile]![name] = { fcp, lcp, fcpMedian: median(fcp), lcpMedian: median(lcp) };
      console.log(
        `${profile.padEnd(14)} ${name.padEnd(12)} FCP ${median(fcp)} ms · LCP ${median(lcp)} ms (${RUNS} runs)`,
      );
    }
  }

  const entry = {
    at: new Date().toISOString(),
    target: new URL(BASE_URL).host,
    commit: commit(),
    runs: RUNS,
    network: "Slow 4G (DevTools): 562.5 ms, 1.44 Mbps down, 675 kbps up; CPU 4x, for the slow phone",
    profiles: result,
  };
  const before: { about?: string; walks: unknown[] } = fs.existsSync(OUT)
    ? (JSON.parse(fs.readFileSync(OUT, "utf8")) as { walks: unknown[] })
    : {
        about:
          "The timed walk (docs/PLANO.md 4.8, Tempo na tela): medians in milliseconds of the first and the largest contentful paint, by profile and page, each run a first visit. Written by apps/web/e2e/tempo-na-tela.spec.ts.",
        walks: [],
      };
  before.walks.push(entry);
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, await format(JSON.stringify(before), { parser: "json", printWidth: 120 }));
});
