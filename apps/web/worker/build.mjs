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
await build({
  entryPoints: { main: path.join(here, "main.ts") },
  outdir: out,
  outExtension: { ".js": ".mjs" },
  bundle: true,
  platform: "node",
  target: "node24",
  format: "esm",
  sourcemap: true,
  legalComments: "none",
  // A bundled dependency that calls require() finds it; under a name of its own, since one may import createRequire
  // itself (fflate does).
  banner: {
    js: "import { createRequire as requireOfBundle } from 'node:module'; const require = requireOfBundle(import.meta.url);",
  },
  logLevel: "warning",
});
// What was bundled loads: with no database named it stops at that, and at nothing before it (a name declared twice, a
// module that is not in the bundle), which only a run shows.
const tried = spawnSync(process.execPath, [path.join(out, "main.mjs")], {
  env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot },
  encoding: "utf8",
  timeout: 60_000,
});
if (!/DATABASE_URL is not set/u.test(tried.stderr)) {
  console.error(`The worker's bundle does not load:\n${tried.stderr}`);
  process.exit(1);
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
