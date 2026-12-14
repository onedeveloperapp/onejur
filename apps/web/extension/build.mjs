// Builds OneJur's browser extension (apps/web/extension/) from the same robot code the app tests:
// `node apps/web/extension/build.mjs` (from the repository's root, from apps/web or from here) writes
// apps/web/extension/dist/ (git-ignored), the folder Chrome loads ("Carregar sem compactação" in chrome://extensions,
// developer mode on) or that package.mjs zips for a lawyer.
//
// The extension calls OneJur at the origin given at build time: `--origin <address>`, or ONEJUR_ORIGIN, or APP_ORIGIN, or
// http://localhost:3201 (OneJur on a development machine). The origin goes into the manifest's hosts, so the extension
// may call it and nothing else of the web but the courts' own systems. A development build (an origin on the machine
// itself) also runs on OneJur's stand-in court, `<origin>/tribunal-substituto`, so a batch can be filed end to end with
// no request to a real court; any other build knows the courts' hosts alone.
import { build } from "esbuild";
import { zlibSync } from "fflate";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);

// `--out <folder>`: another folder than dist/ (package.mjs and the smoke test build their own).
const out = option("--out") ? path.resolve(option("--out")) : path.join(here, "dist");
const origin = new URL(
  option("--origin") || process.env.ONEJUR_ORIGIN || process.env.APP_ORIGIN || "http://localhost:3201",
);
const local = origin.hostname === "localhost" || origin.hostname === "127.0.0.1";
if (origin.protocol !== "https:" && !local) throw new Error(`OneJur's origin must be https: ${origin.href}`);
if (origin.pathname !== "/" || origin.search || origin.hash) {
  throw new Error(`OneJur's origin is an address with no path: ${origin.href}`);
}
const standIn = local ? `${origin.origin}/tribunal-substituto` : "";

const manifest = JSON.parse(readFileSync(path.join(here, "manifest.json"), "utf8"));

// The courts the manifest names are the ones the robot's capture knows (`COURT_SYSTEMS`), no more and no fewer.
const { COURT_SYSTEMS } = await import(
  pathToFileURL(path.join(here, "..", "src", "domains", "tribunais", "robot", "capture.ts")).href
);
const known = Object.values(COURT_SYSTEMS)
  .map((system) => `https://${system.host}/*`)
  .sort();
for (const [what, hosts] of [
  ["host_permissions", manifest.host_permissions],
  ["content_scripts", manifest.content_scripts[0].matches],
]) {
  if (JSON.stringify([...hosts].sort()) !== JSON.stringify(known)) {
    throw new Error(`manifest.json's ${what} differ from COURT_SYSTEMS in robot/capture.ts: ${known.join(", ")}`);
  }
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

await build({
  entryPoints: {
    content: path.join(here, "src", "content.ts"),
    background: path.join(here, "src", "background.ts"),
    panel: path.join(here, "src", "panel.ts"),
  },
  outdir: out,
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "chrome120",
  tsconfig: path.join(here, "tsconfig.json"),
  // The version each call says to OneJur is the manifest's own.
  define: {
    __ONEJUR_ORIGIN__: JSON.stringify(origin.origin),
    __ONEJUR_VERSION__: JSON.stringify(manifest.version),
    __ONEJUR_STAND_IN__: JSON.stringify(standIn),
  },
  legalComments: "none",
  logLevel: "warning",
});

manifest.host_permissions = [...manifest.host_permissions, `${origin.origin}/*`];
if (standIn) manifest.content_scripts[0].matches = [...manifest.content_scripts[0].matches, `${standIn}/*`];
writeFileSync(path.join(out, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
writeFileSync(path.join(out, "panel.html"), readFileSync(path.join(here, "panel.html")));
writeFileSync(path.join(out, "icon-128.png"), markPng(128));

console.log(
  `extension ${manifest.version} built in ${path.relative(process.cwd(), out) || out}, calling ${origin.origin}` +
    (standIn ? `, with the stand-in court at ${standIn}` : ""),
);

/**
 * The provisional mark of OneJur (docs/PLANO.md, "O logo provisório"): the square #1074C6, the white ring and the
 * point #00BFEB, drawn at the size Chrome asks (128 px exactly), smoothed by sampling each pixel sixteen times. When
 * the official identity arrives, this is the one place the extension's icon changes.
 */
function markPng(size) {
  const blue = [0x10, 0x74, 0xc6];
  const white = [0xff, 0xff, 0xff];
  const point = [0x00, 0xbf, 0xeb];
  const corner = size * 0.19;
  const ringOuter = size * 0.33;
  const ringInner = size * 0.21;
  const dot = size * 0.1;
  const centre = size / 2;
  const insideSquare = (x, y) => {
    const dx = Math.max(corner - x, 0, x - (size - corner));
    const dy = Math.max(corner - y, 0, y - (size - corner));
    return dx * dx + dy * dy <= corner * corner;
  };
  const colourAt = (x, y) => {
    if (!insideSquare(x, y)) return null;
    const r = Math.hypot(x - centre, y - centre);
    if (r <= dot) return point;
    if (r >= ringInner && r <= ringOuter) return white;
    return blue;
  };
  const SAMPLES = 4;
  const raw = new Uint8Array(size * (size * 4 + 1));
  for (let y = 0; y < size; y += 1) {
    const row = y * (size * 4 + 1);
    raw[row] = 0; // no filter
    for (let x = 0; x < size; x += 1) {
      const sum = [0, 0, 0, 0];
      for (let sy = 0; sy < SAMPLES; sy += 1) {
        for (let sx = 0; sx < SAMPLES; sx += 1) {
          const colour = colourAt(x + (sx + 0.5) / SAMPLES, y + (sy + 0.5) / SAMPLES);
          if (!colour) continue;
          sum[0] += colour[0];
          sum[1] += colour[1];
          sum[2] += colour[2];
          sum[3] += 255;
        }
      }
      const covered = sum[3] / 255;
      const at = row + 1 + x * 4;
      raw[at] = covered ? Math.round(sum[0] / covered) : 0;
      raw[at + 1] = covered ? Math.round(sum[1] / covered) : 0;
      raw[at + 2] = covered ? Math.round(sum[2] / covered) : 0;
      raw[at + 3] = Math.round(sum[3] / (SAMPLES * SAMPLES));
    }
  }
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, size);
  view.setUint32(4, size);
  header.set([8, 6, 0, 0, 0], 8); // 8 bits, RGBA, deflate, no filter method, no interlace
  return concat([
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", zlibSync(raw, { level: 9 })),
    chunk("IEND", new Uint8Array(0)),
  ]);
}

function chunk(type, data) {
  const body = concat([new TextEncoder().encode(type), data]);
  const framed = new Uint8Array(12 + data.length);
  const view = new DataView(framed.buffer);
  view.setUint32(0, data.length);
  framed.set(body, 4);
  view.setUint32(8 + data.length, crc32(body));
  return framed;
}

function concat(parts) {
  const whole = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.length;
  }
  return whole;
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
