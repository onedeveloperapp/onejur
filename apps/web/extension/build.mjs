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

// The Chrome Web Store refuses a name over 75 characters and a description over 132 (D33).
if (manifest.name.length > 75) throw new Error(`manifest.json's name has ${manifest.name.length} characters, over 75`);
if (manifest.description.length > 132) {
  throw new Error(`manifest.json's description has ${manifest.description.length} characters, over 132`);
}

// The manifest names the courts' addresses of jus.br alone (from 0.9.0, 2026-12-18: OneJur registers a court's system on
// identifying it, so the extension acts where the batch's system is), and each system the capture knows is one of them.
const COURTS = "https://*.jus.br/*";
const { COURT_SYSTEMS } = await import(
  pathToFileURL(path.join(here, "..", "src", "domains", "tribunais", "robot", "capture.ts")).href
);
for (const [what, hosts] of [
  ["host_permissions", manifest.host_permissions],
  ["content_scripts", manifest.content_scripts[0].matches],
]) {
  if (JSON.stringify(hosts) !== JSON.stringify([COURTS])) {
    throw new Error(`manifest.json's ${what} must be ${COURTS} alone`);
  }
}
for (const system of Object.values(COURT_SYSTEMS)) {
  if (!system.host.endsWith(".jus.br")) throw new Error(`${system.host} of COURT_SYSTEMS is outside ${COURTS}`);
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
// The icon, 128 px exactly, is derived from the mark by the brand's script (`npm run brand:assets`), never drawn here.
writeFileSync(path.join(out, "icon-128.png"), readFileSync(path.join(here, "icon-128.png")));

console.log(
  `extension ${manifest.version} built in ${path.relative(process.cwd(), out) || out}, calling ${origin.origin}` +
    (standIn ? `, with the stand-in court at ${standIn}` : ""),
);
