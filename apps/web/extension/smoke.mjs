// `node apps/web/extension/smoke.mjs`: builds the extension calling a stand-in of OneJur on this machine, loads it in
// Playwright's Chromium, and files a batch on OneJur's stand-in court (`robot/stand-in-court.ts`), which this script
// serves itself at `<its origin>/tribunal-substituto`, as the app does in development. Every request to any other
// host is refused, so nothing reaches a real court or OneJur.
//
// The lawyer signs in at the stand-in court with their own login and its code, links the extension with the code
// OneJur showed them, sees the batch they approved, and starts it on the court's tab. OneJur opens a new petition, types
// the facts of the lawsuit, attaches the petition, and stops before "Finalizar" for the lawyer's word (OneJur still
// learns the system); once it is given it sends the lawsuit, the lawyer answers the court's own "confirma?", and OneJur
// brings back the number and the receipt, the screens it read and the path it learned holding no value nor person.
//
// It needs the full Chromium of Playwright (`npx playwright-core install chromium`), since an extension loads only
// there, never in the headless shell: with none installed it says so and ends without failing. ONEJUR_SMOKE_CHROMIUM
// names another Chromium's executable to run it with.
//
// `--capturas <folder>` also writes, on the same run, the screenshots the Chrome Web Store asks (D33): three PNGs of
// 1280x800, the extension's real panel on the right, with the invented people below, and on the left OneJur's lockup
// on the deep band with what the step is (the batch waiting, the lawyer's word before sending, the batch filed). The
// stand-in court's own page is bare HTML, so it stays out of them.
import { build } from "esbuild";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright-core";

const here = path.dirname(fileURLToPath(import.meta.url));
const shots = process.argv.includes("--capturas")
  ? path.resolve(process.argv[process.argv.indexOf("--capturas") + 1] ?? "capturas")
  : null;
// The store's size: the panel at the width it has beside a court's screen, and what the step is on the left.
const SHOT = { width: 1280, height: 800, panel: 400 };
// The deep band of the design tokens (`--background-deep`, common.css) and the lockup made for dark surfaces.
const DEEP = "#303030";
const LOCKUP = path.join(here, "..", "public", "brand", "lockup-dark.svg");
const ABOUT = "A extensão do OneJur protocola na sessão que o advogado abriu no tribunal, com o próprio login.";

/** Breaks a sentence into lines of at most `size` characters, at the spaces. */
function lines(text, size) {
  const out = [];
  for (const word of text.split(" ")) {
    const last = out.at(-1);
    if (last !== undefined && `${last} ${word}`.length <= size) out[out.length - 1] = `${last} ${word}`;
    else out.push(word);
  }
  return out;
}

/** The left of a screenshot: the deep band, the lockup, the step in large type and what the extension is below. */
function sideSvg(caption) {
  const width = SHOT.width - SHOT.panel;
  const escape = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const big = lines(caption, 30)
    .map((line, i) => `<text x="72" y="${300 + i * 54}" class="big">${escape(line)}</text>`)
    .join("");
  const small = lines(ABOUT, 58)
    .map((line, i) => `<text x="72" y="${660 + i * 34}" class="small">${escape(line)}</text>`)
    .join("");
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${SHOT.height}">` +
      `<style>.big{font:600 42px 'Segoe UI',Arial,sans-serif;fill:#ffffff}` +
      `.small{font:400 24px 'Segoe UI',Arial,sans-serif;fill:#c8ccd2}</style>` +
      `<rect width="100%" height="100%" fill="${DEEP}"/>${big}${small}</svg>`,
  );
}

const executable = process.env.ONEJUR_SMOKE_CHROMIUM || chromium.executablePath();
if (!existsSync(executable)) {
  console.log(
    `extension smoke: skipped, no full Chromium at ${executable} (an extension loads only there). ` +
      "Install it with `npx playwright-core install chromium`, or name one in ONEJUR_SMOKE_CHROMIUM.",
  );
  process.exit(0);
}

// The stand-in court's pages and its planner, bundled here from the app's own code.
const scratch = mkdtempSync(path.join(os.tmpdir(), "onejur-ext-smoke-"));
await build({
  stdin: {
    contents: 'export { standInCourtPage, standInNumber, standInPlan } from "./stand-in-court.ts";',
    resolveDir: path.join(here, "..", "src", "domains", "tribunais", "robot"),
    loader: "ts",
  },
  bundle: true,
  format: "esm",
  platform: "node",
  outfile: path.join(scratch, "stand-in.mjs"),
  logLevel: "warning",
});
const { standInCourtPage, standInNumber, standInPlan } = await import(
  pathToFileURL(path.join(scratch, "stand-in.mjs")).href
);

// ---------- A stand-in of OneJur: the calls of the extension, kept in memory ----------

const TOKEN = `onex_${"s".repeat(43)}`;
const BATCH = "c2670000-0000-4000-8000-0000000000aa";
const FILING = "e2670000-0000-4000-8000-0000000000ee";
const PDF = Buffer.from("%PDF-1.4\n% stand-in of a petition\n%%EOF\n");
const SYSTEM = { key: "eproc-tjsp", name: "eproc do TJSP", host: "eproc1g.tjsp.jus.br" };
const RECEIPT_SEQUENCE = 4321;
// Every person and number here is invented: the CPF is one every manual uses as an example.
const FACTS = {
  fatos: [
    { chave: "processo.comarca", descricao: "Comarca do foro" },
    { chave: "processo.valor_causa", descricao: "Valor da causa, em reais" },
    { chave: "autor.1.nome", descricao: "Nome completo do autor 1" },
    { chave: "autor.1.cpf", descricao: "CPF do autor 1" },
    { chave: "reu.1.nome", descricao: "Nome do réu 1" },
  ],
  partes: { autores: ["autor.1"], reus: ["reu.1"], representados: [] },
  arquivos: [{ posicao: 1, tipo: "Petição inicial", nome: "01-peticao-inicial.pdf" }],
  values: {
    "processo.comarca": "São Paulo",
    "processo.valor_causa": "10.000,00",
    "autor.1.nome": "Marina Teste",
    "autor.1.cpf": "52998224725",
    "reu.1.nome": "Companhia Aérea de Teste",
  },
};

const calls = [];
const onejur = { confirmed: false, handed: false, screens: [], path: null, result: null };
let origin = "";

function answer(route, body) {
  // The code as the backend reads it: small letters and a dash as the lawyer typed them.
  if (route === "vincular") {
    return String(body.code)
      .toUpperCase()
      .replace(/[\s.-]/g, "") === "ABCDEFG"
      ? { ok: true, token: TOKEN, lawyer: "Ana Lima", firm: "Lima Advogados" }
      : { ok: false, error: "invalid_code" };
  }
  if (route === "situacao") {
    return {
      ok: true,
      lawyer: "Ana Lima",
      firm: "Lima Advogados",
      outdated: false,
      minimum: "0.7.0",
      current: "0.7.0",
      batches: onejur.result
        ? []
        : [{ id: BATCH, system: SYSTEM, status: "approved", packages: 1, left: 1, learning: true }],
    };
  }
  const [area, , action] = route.split("/");
  if (area === "lotes" && action === "iniciar")
    return { ok: true, claim: 1, system: SYSTEM, learning: true, map: null };
  if (area === "lotes" && action === "proximo") {
    if (onejur.handed) return { ok: true, filing: null };
    onejur.handed = true;
    return {
      ok: true,
      filing: {
        id: FILING,
        claim: 1,
        learning: true,
        confirmed: false,
        caseSeq: 12,
        client: "Marina",
        facts: FACTS,
        files: [{ position: 1, name: "01-peticao-inicial.pdf", type: "application/pdf", url: `${origin}/arquivo/1` }],
      },
    };
  }
  if (area === "lotes") return { ok: true, held: true, code: "done" };
  if (action === "tela") {
    onejur.screens.push(body.screen);
    const plan = standInPlan({
      sistema: SYSTEM.name,
      aprendendo: true,
      fatos: FACTS.fatos,
      partes: FACTS.partes,
      arquivos: FACTS.arquivos,
      tela: body.screen ?? [],
      feito: body.done ?? [],
      percurso: body.path ?? [],
    });
    return { ok: true, plan };
  }
  if (action === "segurar") return { ok: true, code: "confirming" };
  if (action === "confirmar") {
    onejur.confirmed = true;
    return { ok: true, code: "confirmed" };
  }
  if (action === "estado") {
    return { ok: true, status: "claimed", confirmed: onejur.confirmed, batch: "awaiting_confirmation" };
  }
  if (action === "enviando") {
    return { ok: true, going: onejur.confirmed, code: onejur.confirmed ? "sending" : "awaits_confirmation" };
  }
  if (action === "tribunal") return { ok: true, code: "at_court" };
  if (action === "caminho") {
    onejur.path = body.steps;
    return { ok: true, saved: true };
  }
  if (action === "resultado") {
    onejur.result = body;
    return { ok: true, code: "filed" };
  }
  return { ok: false, error: "not_found" };
}

// ---------- OneJur's stand-in court, as the app serves it in development ----------

const STAND_IN = "/tribunal-substituto";
const court = { values: [], files: [], signedIn: false };

function serveCourt(request, url, raw, response) {
  if (url.pathname === `${STAND_IN}/tribunal`) {
    const value = url.searchParams.get("txtValorCausa");
    if (value !== null) court.values.push(value);
  }
  const posted = raw.toString("latin1");
  for (const found of posted.matchAll(/filename="([^"]+)"/g)) court.files.push(found[1]);
  const urlencoded = (request.headers["content-type"] ?? "").startsWith("application/x-www-form-urlencoded");
  const page = standInCourtPage(
    request.method,
    url,
    urlencoded ? raw.toString("utf8") : null,
    () => RECEIPT_SEQUENCE,
    STAND_IN,
  );
  if ("redirect" in page) {
    if (page.redirect.includes("painel")) court.signedIn = true;
    response.writeHead(302, { location: page.redirect });
    response.end();
    return;
  }
  response.writeHead(page.status, { "content-type": "text/html; charset=utf-8" });
  response.end(page.html);
}

const server = createServer((request, response) => {
  const parts = [];
  request.on("data", (part) => parts.push(part));
  request.on("end", () => {
    const raw = Buffer.concat(parts);
    const url = new URL(request.url ?? "/", origin);
    if (url.pathname === STAND_IN || url.pathname.startsWith(`${STAND_IN}/`)) {
      serveCourt(request, url, raw, response);
      return;
    }
    if (url.pathname === "/arquivo/1") {
      response.writeHead(200, { "content-type": "application/pdf" });
      response.end(PDF);
      return;
    }
    const route = url.pathname.replace(/^\/api\/extensao\/v1\//, "");
    let body;
    try {
      body = raw.length > 0 ? JSON.parse(raw.toString("utf8")) : {};
    } catch {
      body = {};
    }
    const linked = request.headers.authorization === `Bearer ${TOKEN}`;
    calls.push({
      route: route.replace(/[0-9a-f-]{36}/g, ":id"),
      body,
      version: request.headers["x-onejur-extensao"] ?? null,
    });
    const result = route === "vincular" || linked ? answer(route, body) : { ok: false, error: "invalid_token" };
    response.writeHead(result.ok ? 200 : 400, { "content-type": "application/json" });
    response.end(JSON.stringify(result));
  });
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
origin = `http://127.0.0.1:${server.address().port}`;

// ---------- The extension, built to call the stand-in ----------

const dist = path.join(scratch, "dist");
execFileSync(process.execPath, [path.join(here, "build.mjs"), "--origin", origin, "--out", dist], { stdio: "inherit" });
const profile = path.join(scratch, "profile");

const context = await chromium.launchPersistentContext(profile, {
  executablePath: executable,
  headless: true,
  ...(shots ? { viewport: { width: SHOT.width - SHOT.panel, height: SHOT.height } } : {}),
  args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
});
const refused = [];
try {
  // Nothing leaves this machine: a request to any host but the stand-in is refused, a court's above all.
  await context.route(
    (url) => url.protocol.startsWith("http") && url.origin !== origin,
    (route) => {
      refused.push(new URL(route.request().url()).host);
      return route.abort();
    },
  );
  let [worker] = context.serviceWorkers();
  if (!worker) worker = await context.waitForEvent("serviceworker");
  const extensionId = new URL(worker.url()).host;

  // The lawyer signs in at the court with their own login and its code: the extension never touches either.
  const courtTab = await context.newPage();
  courtTab.on("dialog", (dialog) => void dialog.accept());
  await courtTab.goto(`${origin}${STAND_IN}/`);
  await courtTab.fill("#username", "52998224725");
  await courtTab.fill("#password", "senha-do-advogado");
  await courtTab.click("#kc-login");
  await courtTab.locator("#otp").waitFor();
  await courtTab.fill("#otp", "123456");
  await courtTab.click("#kc-login");
  await courtTab.locator("#lnkPeticaoInicial").waitFor();
  assert.ok(court.signedIn, "the lawyer signed in at the stand-in court");

  const panel = await context.newPage();
  if (shots) await panel.setViewportSize({ width: SHOT.panel, height: SHOT.height });
  // One screenshot of the store's: what the step is on the left, the panel as it is on the right.
  const shoot = async (name, caption) => {
    if (!shots) return;
    const { default: sharp } = await import("sharp");
    const right = await panel.screenshot();
    const lockup = await sharp(LOCKUP, { density: 216 }).resize({ height: 64 }).png().toBuffer();
    const left = await sharp(sideSvg(caption))
      .composite([{ input: lockup, left: 72, top: 96 }])
      .png()
      .toBuffer();
    mkdirSync(shots, { recursive: true });
    await sharp({ create: { width: SHOT.width, height: SHOT.height, channels: 3, background: DEEP } })
      .composite([
        { input: left, left: 0, top: 0 },
        { input: right, left: SHOT.width - SHOT.panel, top: 0 },
      ])
      .png()
      .toFile(path.join(shots, name));
  };
  await panel.goto(`chrome-extension://${extensionId}/panel.html`);
  await panel.locator("#view-link").waitFor({ state: "visible" });
  assert.match(await panel.locator("h1").innerText(), /^OneJur · Protocolo nos tribunais$/);
  await panel.fill("#link-code", "abc-defg");
  await panel.click("#link-go");
  await panel.locator("#view-home").waitFor({ state: "visible" });
  assert.match(await panel.locator("#home-who").innerText(), /Ana Lima · Lima Advogados/);
  assert.match(await panel.locator("#home-version").innerText(), /Versão 0\.7\.0/);
  assert.match(await panel.locator("#home-batches").innerText(), /eproc do TJSP/);
  await shoot("1-lote-aprovado.png", "O lote que você aprovou no OneJur espera ao lado da tela do tribunal.");

  // The court's tab is the one in front, as when the lawyer works on it with the panel beside.
  await courtTab.bringToFront();
  await panel.locator("#home-batches button").click();
  await panel.locator("#run-word").waitFor({ state: "visible", timeout: 60_000 });
  assert.match(await panel.locator("#run-word-text").innerText(), /Finalizar/);
  // Nothing that may send was pressed before the lawyer's word: the court has the lawsuit's facts, no file yet.
  assert.deepEqual(court.values, ["10.000,00"]);
  assert.deepEqual(court.files, []);
  await shoot(
    "2-palavra-do-advogado.png",
    "O OneJur preenche a tela do tribunal e para antes de enviar, para você confirmar.",
  );
  await panel.click("#run-word-go");
  await panel.locator("#view-end").waitFor({ state: "visible", timeout: 60_000 });
  assert.match(await panel.locator("#end-title").innerText(), /Lote protocolado no eproc do TJSP/);
  assert.match(await panel.locator("#end-text").innerText(), /1 ação protocolada/);
  await courtTab.bringToFront();
  await shoot("3-lote-protocolado.png", "Protocolado: o número e o recibo de cada ação voltam para o caso.");
  assert.match(
    await panel.locator("#run-log").innerText(),
    /Caso 12 · Marina: protocolada, processo \d{7}-\d{2}\.2099/,
  );

  assert.deepEqual(court.files, ["01-peticao-inicial.pdf"], "the petition reached the court's screen");
  // The readings of screens, the looks at the held filing and the claim kept fresh come as often as they come.
  const order = calls
    .map((call) => call.route)
    .filter((name) => !/\/(tela|estado|manter)$/.test(name))
    .filter((name, index, all) => name !== "situacao" || all.indexOf("situacao") === index);
  assert.deepEqual(order, [
    "vincular",
    "situacao",
    "lotes/:id/iniciar",
    "lotes/:id/proximo",
    "envios/:id/segurar",
    "envios/:id/confirmar",
    "envios/:id/enviando",
    "envios/:id/caminho",
    "envios/:id/resultado",
    "lotes/:id/proximo",
    "lotes/:id/fim",
  ]);
  assert.equal(onejur.result.outcome, "filed");
  assert.equal(onejur.result.number, standInNumber(RECEIPT_SEQUENCE).replace(/\D/g, ""));
  assert.match(onejur.result.receipt, /distribuído ao 1º Juizado Especial Cível do tribunal substituto/);
  // What OneJur's AI saw and what the platform keeps of the path: no value typed, no person.
  const seen = JSON.stringify({ screens: onejur.screens, path: onejur.path });
  for (const secret of ["10.000,00", "Marina", "52998224725", "Companhia Aérea", "senha-do-advogado"]) {
    assert.ok(!seen.includes(secret), `nothing of ${secret}`);
  }
  assert.deepEqual(
    onejur.path.map((step) => step.tipo),
    ["outra", "formulario", "formulario", "resumo", "recibo"],
  );
  assert.ok(
    calls.filter((call) => call.route !== "vincular").every((call) => call.version === "0.7.0"),
    "every call says the extension's version",
  );
  assert.ok(!refused.some((host) => host.endsWith(".jus.br")), `no court was asked: ${refused.join(", ")}`);

  console.log("extension smoke: ok", { calls: calls.length, screens: onejur.screens.length, refused: refused.length });
} finally {
  await context.close();
  await new Promise((resolve) => server.close(resolve));
  rmSync(scratch, { recursive: true, force: true });
}
