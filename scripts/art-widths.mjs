/* global FontFace, document */
// The widths of the art's letter, measured in Chromium, for OneJur's server to lay out a slide as the Artes do
// (apps/web/src/domains/marketing/work/art-widths.ts). Run it again whenever the letter changes:
//   node scripts/art-widths.mjs
// It measures each character and each pair's kerning of Inter at the weights the art uses, as the canvas measures
// them (`canvasMeasure`), checks the table against the canvas on a corpus of slide texts at the art's sizes, and
// refuses to write a table that differs from it by half a pixel or more.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fontFile = path.join(root, "apps/web/public/assets/fonts/inter-latin.woff2");
const out = path.join(root, "apps/web/src/domains/marketing/work/art-widths.json");
const req = createRequire(path.join(root, "package.json"));
const pw = await import(pathToFileURL(req.resolve("playwright")).href);
const chromium = pw.chromium ?? pw.default.chromium;

const bytes = readFileSync(fontFile);
const sha256 = createHash("sha256").update(bytes).digest("hex");
const UNIT = 1000;
const WEIGHTS = [500, 700, 800];
let chars = "";
for (let c = 0x20; c <= 0x7e; c += 1) chars += String.fromCharCode(c);
for (let c = 0xa0; c <= 0xff; c += 1) chars += String.fromCharCode(c);
chars += "–—‘’“”…•€→";

// The corpus the table is checked on: slide texts as the AI writes them, at the art's sizes and trackings.
const TEXTS = [
  "Voo cancelado: o que a companhia deve oferecer",
  "Cancelou o voo?",
  "Bagagem extraviada: o prazo para reclamar",
  "Veja o que a Resolução ANAC 400/2016 prevê sobre hotel e reembolso.",
  "Guarde o comprovante e o cartão de embarque.",
  "Atraso de mais de 4 horas dá direito a assistência material.",
  "Lei 14.034/2020, art. 3º",
  "CDC, art. 26",
  "R$ 10 mil",
  "48h",
  "30%",
  "1º",
  "Fique atento: o prazo é de 7 dias.",
  "WAVE AVAWA To Ty Yo Vá Wô LT Fó",
  "“Aspas” e ‘outras’… fim.",
  "Informações: É possível? Sim, é. Ônibus, Ação, Útil.",
  "Companhia",
  "Benefício?",
  "Momentos?",
  "Mandamento?",
  "CANCELAMENTO",
  "ASSISTÊNCIA",
  "SALVE",
  "Hotel",
  "Comida",
  "Trajeto",
  "Escritório Teste Advocacia",
];
const FONTS = [
  { size: 176, weight: 800, tracking: -0.025 },
  { size: 150, weight: 800, tracking: -0.025 },
  { size: 140, weight: 800, tracking: -0.025 },
  { size: 120, weight: 800, tracking: -0.025 },
  { size: 58, weight: 500, tracking: 0 },
  { size: 52, weight: 500, tracking: 0 },
  { size: 48, weight: 500, tracking: 0 },
  { size: 44, weight: 700, tracking: 0.14 },
  { size: 44, weight: 500, tracking: 0 },
  { size: 300, weight: 800, tracking: -0.03 },
  { size: 60, weight: 800, tracking: 0 },
  { size: 58, weight: 800, tracking: 0 },
  { size: 44, weight: 700, tracking: 0 },
];

const browser = await chromium.launch({ headless: true });
let table;
let worst = 0;
try {
  const context = await browser.newContext();
  await context.route("**/*", (route) => route.abort());
  const page = await context.newPage();
  await page.setContent('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"></head><body></body></html>');
  const measured = await page.evaluate(
    async ({ font, chars, unit, weights, texts, fonts }) => {
      const raw = atob(font);
      const data = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i += 1) data[i] = raw.charCodeAt(i);
      const face = new FontFace("OneArt Inter", data.buffer, { weight: "500 800", style: "normal" });
      await face.load();
      document.fonts.add(face);
      const g = document.createElement("canvas").getContext("2d");
      const set = (size, weight, tracking) => {
        g.font = `${weight} ${size}px "OneArt Inter", sans-serif`;
        g.letterSpacing = `${Math.round(tracking * size * 100) / 100}px`;
      };
      const result = { weights: {}, checks: [] };
      for (const weight of weights) {
        set(unit, weight, 0);
        const advance = [...chars].map((c) => g.measureText(c).width);
        let pairs = "";
        const kern = [];
        [...chars].forEach((a, i) => {
          if (a === " ") return;
          [...chars].forEach((b, j) => {
            if (b === " ") return;
            const k = g.measureText(a + b).width - advance[i] - advance[j];
            if (Math.abs(k) >= 0.5) {
              pairs += a + b;
              kern.push(Math.round(k * 10) / 10);
            }
          });
        });
        result.weights[weight] = { advance: advance.map((w) => Math.round(w * 10) / 10), pairs, kern };
      }
      for (const text of texts) {
        for (const f of fonts) {
          for (const sample of [text, ...text.split(" ")]) {
            set(f.size, f.weight, f.tracking);
            result.checks.push({ text: sample, font: f, width: g.measureText(sample).width });
          }
        }
      }
      return result;
    },
    { font: bytes.toString("base64"), chars, unit: UNIT, weights: WEIGHTS, texts: TEXTS, fonts: FONTS },
  );
  table = { font: path.basename(fontFile), sha256, unit: UNIT, chars, weights: measured.weights };

  // The table measured as widths.ts measures, against the canvas.
  const maps = Object.fromEntries(
    Object.entries(table.weights).map(([weight, w]) => {
      const kern = new Map();
      for (let i = 0; i < w.kern.length; i += 1) kern.set(w.pairs.slice(i * 2, i * 2 + 2), w.kern[i]);
      return [weight, { advance: new Map([...chars].map((c, i) => [c, w.advance[i]])), kern }];
    }),
  );
  for (const check of measured.checks) {
    const w = maps[check.font.weight];
    let units = 0;
    let previous = "";
    for (const c of check.text) {
      units += w.advance.get(c) ?? 0;
      if (previous) units += w.kern.get(previous + c) ?? 0;
      previous = c;
    }
    const spacing = Math.round(check.font.tracking * check.font.size * 100) / 100;
    const width = (units * check.font.size) / UNIT + spacing * check.text.length;
    worst = Math.max(worst, Math.abs(width - check.width));
  }
} finally {
  await browser.close();
}
if (worst >= 0.5) {
  console.error(`the table differs from the canvas by ${worst.toFixed(3)} px: not written`);
  process.exit(1);
}
// Written as the commit's prettier would leave it, so running this again changes the file only where a width did.
const prettier = await import(pathToFileURL(req.resolve("prettier")).href);
const format = prettier.format ?? prettier.default.format;
const resolveConfig = prettier.resolveConfig ?? prettier.default.resolveConfig;
writeFileSync(out, await format(JSON.stringify(table), { ...(await resolveConfig(out)), filepath: out }));
const pairs = Object.values(table.weights).map((w) => w.kern.length);
console.log(
  `widths.json: ${chars.length} characters, kerning pairs ${pairs.join("/")}, largest difference from the canvas ${worst.toFixed(3)} px`,
);
