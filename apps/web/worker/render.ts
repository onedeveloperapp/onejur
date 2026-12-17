// OneJur's own browser for the firm's art on the VPS (docs/PLANO.md 4.5; parity MK-050): the service render, beside the
// worker and never the court's browser (navegador), so a batch of filing never waits behind an art. It holds no key: no
// database, no vault, no store. The worker's job mkt.art_draw sends it, on the services' own network, what to draw (the
// slides, the theme, the firm's name and logo), and takes each slide back as the JPEG a feed takes; the worker keeps the
// files. One drawing at a time: each opens an empty page that reaches nothing (every request aborted), loads the page
// script (work/art-page.ts, the same layout and painting the preview runs) and the art's letter (Inter, OFL), and
// closes. The browser starts at the first drawing and closes after ten minutes with none. Bundled by worker/build.mjs
// as render.mjs, the page script and the letter written into it, and run in Playwright's own image with a memory of
// its own and no route outside (infra/dev/compose.yml). Its log holds counts and codes, never a text of the firm's.
//
// RENDER_CHECK=1 draws an invented carousel and leaves (RENDER_CHECK_OUT: a folder for its JPEGs), how a new version is
// tried; RENDER_CHANNEL names a browser of the machine (msedge) on a developer's.
import { mkdirSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import path from "node:path";
import { type Browser, chromium } from "playwright-core";
import { ART_FORMATS, ART_RATIOS, artTheme } from "../src/infra/worker/render.ts";
import type { ArtJob, ArtPageJob, ArtPainted } from "../src/infra/worker/render.ts";

/** How long the browser stays open with no drawing. */
const IDLE_MS = 10 * 60_000;
/** The longest one drawing may take. */
const RENDER_MS = 120_000;
/** The largest job taken: ten slides of text and a logo of the brand's size. */
const BODY_MOST = 12 * 1024 * 1024;
/** Drawings waiting behind the one under way; more is refused, and the worker tries again later. */
const WAITING_MOST = 4;

const log = (event: string, data?: Record<string, unknown>) =>
  console.log(JSON.stringify({ at: new Date().toISOString(), event, ...data }));

// Written into the bundle by worker/build.mjs: the page script, and the bytes of Inter's woff2 in base64.
declare const __ART_PAGE__: string;
declare const __ART_FONT__: string;
const pageScript = __ART_PAGE__;
const font = __ART_FONT__;
const channel = process.env.RENDER_CHANNEL?.trim() || undefined;

let browser: Browser | null = null;
let idle: NodeJS.Timeout | null = null;

async function closeBrowser(): Promise<void> {
  const open = browser;
  browser = null;
  await open?.close().catch(() => undefined);
}

/** One drawing in a fresh page of the art's own browser. */
async function draw(job: ArtJob): Promise<ArtPainted[]> {
  if (idle) clearTimeout(idle);
  if (!browser || !browser.isConnected()) browser = await chromium.launch({ headless: true, channel });
  const size = { width: 1080, height: 1920 };
  const context = await browser.newContext({ viewport: size, deviceScaleFactor: 1, javaScriptEnabled: true });
  try {
    // The page reaches nothing: the letter and the logo come with the job.
    await context.route("**/*", (route) => route.abort());
    const page = await context.newPage();
    page.setDefaultTimeout(RENDER_MS);
    await page.setContent('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"></head><body></body></html>');
    await page.addScriptTag({ content: pageScript });
    const pageJob: ArtPageJob = { ...job, font };
    return await page.evaluate((given) => window.OneJurArte!.render(given), pageJob);
  } finally {
    await context.close().catch(() => undefined);
    idle = setTimeout(() => void closeBrowser(), IDLE_MS);
  }
}

/** A job kept only in the shape it should have. */
function jobOf(raw: unknown): ArtJob | null {
  if (typeof raw !== "object" || raw === null) return null;
  const job = raw as Partial<ArtJob>;
  if (!ART_FORMATS.includes(job.format as never) || !ART_RATIOS.includes(job.ratio as never)) return null;
  if (!Array.isArray(job.slides) || job.slides.length < 1 || job.slides.length > 10) return null;
  if (!Array.isArray(job.draw) || !job.draw.every((i) => Number.isInteger(i) && i >= 0 && i < job.slides!.length)) {
    return null;
  }
  if (typeof job.theme !== "object" || job.theme === null || typeof job.firmName !== "string") return null;
  if (job.logo !== null && (typeof job.logo !== "string" || !job.logo.startsWith("data:image/"))) return null;
  return job as ArtJob;
}

let chain: Promise<unknown> = Promise.resolve();
let waiting = 0;

function answer(response: ServerResponse, status: number, body: unknown): void {
  const text = JSON.stringify(body);
  response.writeHead(status, { "content-type": "application/json", "content-length": Buffer.byteLength(text) });
  response.end(text);
}

async function readBody(request: IncomingMessage): Promise<string | null> {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of request) {
    size += (part as Buffer).byteLength;
    if (size > BODY_MOST) return null;
    parts.push(part as Buffer);
  }
  return Buffer.concat(parts).toString("utf8");
}

async function serve(request: IncomingMessage, response: ServerResponse): Promise<void> {
  if (request.method === "GET" && request.url === "/saude") return answer(response, 200, { ok: true });
  if (request.method !== "POST" || request.url !== "/arte") return answer(response, 404, { code: "not_found" });
  const body = await readBody(request);
  if (body === null) return answer(response, 413, { code: "too_large" });
  let job: ArtJob | null = null;
  try {
    job = jobOf(JSON.parse(body));
  } catch {
    job = null;
  }
  if (!job) return answer(response, 400, { code: "invalid" });
  if (waiting >= WAITING_MOST) return answer(response, 503, { code: "busy" });
  waiting += 1;
  const started = Date.now();
  const turn = chain.then(() => draw(job));
  chain = turn.catch(() => undefined);
  try {
    const painted = await turn;
    log("drawn", {
      slides: painted.length,
      painted: painted.filter((slide) => slide.jpeg).length,
      over: painted.filter((slide) => slide.problems.length > 0).length,
      ms: Date.now() - started,
    });
    answer(response, 200, painted);
  } catch (error) {
    log("failed", { name: (error as Error)?.name ?? "error", ms: Date.now() - started });
    await closeBrowser();
    answer(response, 500, { code: "render_failed" });
  } finally {
    waiting -= 1;
  }
}

/** An invented carousel, for the check of a new version. */
function sampleJob(): ArtJob {
  return {
    format: "carrossel",
    ratio: "4:5",
    theme: artTheme("#7a2e3a", null),
    firmName: "Escritório Exemplo Advocacia",
    logo: null,
    draw: [0, 1, 2, 3],
    slides: [
      { role: "gancho", title: "Defeito\ntem prazo.", lines: ["30 dias: o que acaba logo.", "90 dias: o que dura."] },
      {
        role: "ponto",
        label: "O que diz a lei",
        title: "Dois prazos",
        cards: [
          { title: "30", text: "Comida, cosmético, flores" },
          { title: "90", text: "Geladeira, celular, sofá" },
        ],
        lines: ["Contados da entrega, quando o defeito se vê."],
        figure: { source: "Código de Defesa do Consumidor, art. 26" },
      },
      {
        role: "ponto",
        label: "Quando começa",
        title: "Defeito escondido",
        lines: ["O prazo conta do dia em que ele aparece."],
      },
      {
        role: "chamada",
        label: "Salve",
        title: "Salve para\nquando precisar.",
        lines: ["Compartilhe com quem comprou."],
      },
    ],
  };
}

if (process.env.RENDER_CHECK === "1") {
  const started = Date.now();
  const painted = await draw(sampleJob());
  if (idle) clearTimeout(idle);
  await closeBrowser();
  const out = process.env.RENDER_CHECK_OUT?.trim();
  if (out) {
    mkdirSync(out, { recursive: true });
    for (const slide of painted) {
      if (slide.jpeg) writeFileSync(path.join(out, `slide-${slide.index + 1}.jpg`), Buffer.from(slide.jpeg, "base64"));
    }
  }
  const problems = painted.flatMap((slide) => slide.problems.map((p) => `${slide.index + 1}:${p}`));
  log("checked", { commit: process.env.COMMIT ?? "local", slides: painted.length, problems, ms: Date.now() - started });
  process.exit(problems.length > 0 || painted.some((slide) => !slide.jpeg) ? 1 : 0);
}

const port = Number(process.env.RENDER_PORT);
if (!Number.isInteger(port) || port <= 0) throw new Error("RENDER_PORT is not set");
const server = createServer((request, response) => {
  serve(request, response).catch(() => {
    if (!response.headersSent) answer(response, 500, { code: "render_failed" });
  });
});
server.listen(port, "0.0.0.0", () => log("started", { port, commit: process.env.COMMIT ?? "local" }));
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    server.close();
    void chain.finally(async () => {
      await closeBrowser();
      log("stopped");
      process.exit(0);
    });
  });
}
