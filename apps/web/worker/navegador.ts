// OneJur's own browser on the VPS (docs/PLANO.md 4.5 and E7): the lane `browser` alone, in a process of its own beside
// the worker, the only one with the court's private keys (COURT_LOGIN_KEYS, in navegador.env) that open a lawyer's
// sealed court login. It runs Playwright's Chromium as it is, with no window, no disguise, no proxy and no captcha
// solved: what only a person could answer stops the batch with why. Bundled by worker/build.mjs as navegador.mjs, with
// the script every page it opens carries (pagina.js), and run in Playwright's own image (infra/dev/compose.yml).
import { readFileSync } from "node:fs";
import os from "node:os";
import postgres from "postgres";
import { chromium } from "playwright-core";
import { browserHandlers } from "../src/infra/worker/browser.ts";
import { POOLED } from "../src/infra/pooler.ts";
import { registry } from "../src/infra/worker/registry.ts";
import { startWorker } from "../src/infra/worker/runtime.ts";

const LANES = ["browser"];

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

const log = (event: string, data?: Record<string, unknown>) =>
  console.log(JSON.stringify({ at: new Date().toISOString(), event, ...data }));

// Loaded, with its keys, its browser started and closed, and out: how a new version is tried before it takes over.
if (process.env.BROWSER_CHECK === "1") {
  const browser = await chromium.launch({ headless: true });
  log("checked", { commit: process.env.COMMIT ?? "local", browser: browser.version() });
  await browser.close();
  process.exit(0);
}

const work = postgres(required("DATABASE_URL"), {
  ...POOLED,
  max: Number(process.env.WORKER_POOL ?? 3),
  query_timeout: 120,
  ssl: process.env.DATABASE_SSL === "off" ? false : "require",
  idle_timeout: 20,
  max_lifetime: 30 * 60,
  connect_timeout: 15,
  onnotice: () => {},
});
const session = postgres(required("DATABASE_SESSION_URL"), {
  max: 2,
  prepare: false,
  ssl: process.env.DATABASE_SSL === "off" ? false : "require",
  connect_timeout: 15,
  onnotice: () => {},
});

const pageScript = readFileSync(new URL("./pagina.js", import.meta.url), "utf8");
const own = browserHandlers({ launch: () => chromium.launch({ headless: true }), pageScript });
const kinds = registry().map((kind) => (own[kind.kind] ? { ...kind, handler: own[kind.kind]! } : kind));

const worker = await startWorker({
  process: "navegador",
  lanes: LANES,
  kinds,
  work,
  session,
  foldMarks: false,
  host: os.hostname(),
  commit: process.env.COMMIT ?? "local",
  log,
}).catch((error: unknown) => {
  log("start_failed", { name: (error as Error)?.name ?? "error" });
  process.exit(1);
});
log("started", { lanes: LANES, commit: process.env.COMMIT ?? "local" });

let stopping = false;
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    void worker
      .stop()
      .then(() => Promise.all([work.end({ timeout: 5 }), session.end({ timeout: 5 })]))
      .then(() => process.exit(0));
  });
}
