// Bundles the worker's entries with esbuild 0.28.2 into dist/worker/, with a manifest of each file's hash and the
// commit (docs/PLANO.md 4.5): what receber.sh accepts on the VPS, and nothing else.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "..", "dist", "worker");
fs.rmSync(out, { recursive: true, force: true });
let commit = "local";
try {
  commit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: here, encoding: "utf8" }).trim();
} catch {
  // With no git at hand the bundle says "local".
}
// playwright-core reads its package.json and browsers.json beside it when it loads: in a bundle they are written into
// the code, from the copy installed, so the browser's process is one file like the worker's.
const playwrightJson = {
  name: "playwright-json",
  setup(b) {
    b.onLoad({ filter: /playwright-core[\\/]lib[\\/]coreBundle\.js$/ }, (args) => {
      const root = path.join(path.dirname(args.path), "..");
      const text = fs.readFileSync(args.path, "utf8");
      const read = (name) => fs.readFileSync(path.join(root, name), "utf8").trim();
      const swaps = [
        ['require(import_path8.default.join(packageRoot, "package.json"))', `(${read("package.json")})`],
        ['require(import_path19.default.join(packageRoot, "browsers.json"))', `(${read("browsers.json")})`],
      ];
      let contents = text;
      for (const [from, to] of swaps) {
        if (!contents.includes(from)) throw new Error(`playwright-core changed: ${from} is not in coreBundle.js`);
        contents = contents.replace(from, to);
      }
      return { contents, loader: "js" };
    });
  },
};
// The page the service render opens to draw a firm's art (domains/marketing/work/art-page.ts), with the art's letter
// (Inter, under the OFL), both written into render.mjs: the service holds no file but its bundle.
const artPage = await build({
  entryPoints: [path.join(here, "..", "src", "domains", "marketing", "work", "art-page.ts")],
  bundle: true,
  write: false,
  platform: "browser",
  format: "iife",
  target: "chrome120",
  inject: [path.join(here, "buffer-shim.mjs")],
  legalComments: "none",
  logLevel: "warning",
});
const artFont = fs.readFileSync(path.join(here, "..", "public", "assets", "fonts", "inter-latin.woff2"));
await build({
  plugins: [playwrightJson],
  entryPoints: {
    main: path.join(here, "main.ts"),
    navegador: path.join(here, "navegador.ts"),
    copias: path.join(here, "copias.ts"),
    render: path.join(here, "render.ts"),
  },
  define: {
    __ART_PAGE__: JSON.stringify(artPage.outputFiles[0].text),
    __ART_FONT__: JSON.stringify(artFont.toString("base64")),
  },
  outdir: out,
  outExtension: { ".js": ".mjs" },
  bundle: true,
  platform: "node",
  target: "node24",
  format: "esm",
  sourcemap: true,
  legalComments: "none",
  // A bundled dependency that calls require() finds it; under a name of its own, since one may import createRequire
  // itself (fflate does). And __dirname, which playwright-core reads in an ES module.
  banner: {
    js: "import { createRequire as requireOfBundle } from 'node:module'; const require = requireOfBundle(import.meta.url); const __filename = import.meta.filename; const __dirname = import.meta.dirname;",
  },
  logLevel: "warning",
});
// The script every page OneJur's browser opens carries (robot/page-script.ts): its functions in each frame.
await build({
  entryPoints: [path.join(here, "..", "src", "domains", "tribunais", "robot", "page-script.ts")],
  outfile: path.join(out, "pagina.js"),
  bundle: true,
  platform: "browser",
  format: "iife",
  target: "chrome120",
  legalComments: "none",
  logLevel: "warning",
});
// What was bundled loads: with no database (or, for the art's browser, no port) named it stops at that, and at nothing
// before it (a name declared twice, a module that is not in the bundle), which only a run shows.
for (const [entry, stop] of [
  ["main.mjs", /DATABASE_URL is not set/u],
  ["navegador.mjs", /DATABASE_URL is not set/u],
  ["copias.mjs", /DATABASE_URL is not set/u],
  ["render.mjs", /RENDER_PORT is not set/u],
]) {
  const tried = spawnSync(process.execPath, [path.join(out, entry)], {
    env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot },
    encoding: "utf8",
    timeout: 60_000,
  });
  if (!stop.test(tried.stderr)) {
    console.error(`The bundle ${entry} does not load:\n${tried.stderr}`);
    process.exit(1);
  }
}
const files = fs.readdirSync(out).sort();
const manifest = {
  commit,
  built_at: new Date().toISOString(),
  files: Object.fromEntries(
    files.map((f) => [
      f,
      createHash("sha256")
        .update(fs.readFileSync(path.join(out, f)))
        .digest("hex"),
    ]),
  ),
};
fs.writeFileSync(path.join(out, "manifest.json"), `${JSON.stringify(manifest, null, 1)}\n`);
console.log(
  `Worker bundled: ${files.map((f) => `${f} ${(fs.statSync(path.join(out, f)).size / 1024).toFixed(0)} kB`).join(", ")}, commit ${commit.slice(0, 8)}.`,
);
