// Packs OneJur's browser extension for the lawyers to download from OneJur itself: `node apps/web/extension/package.mjs`
// builds it (build.mjs) into a folder of its own and writes the zip a lawyer unpacks and loads in Chrome to
// apps/web/public/extensao/onejur-extensao.zip, which OneJur serves at /extensao/onejur-extensao.zip, until the
// extension is in the Chrome Web Store (decision D33).
//
// The zip calls the origin build.mjs is given: `--origin <address>` or ONEJUR_ORIGIN, else http://localhost:3201. A
// zip for lawyers is built with OneJur's production origin, never a preview's nor a development machine's; with a local
// origin the zip is a development one, and this says so.
import { zipSync } from "fflate";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.resolve(here, "..");
const target = path.join(web, "public", "extensao", "onejur-extensao.zip");
const built = mkdtempSync(path.join(tmpdir(), "onejur-extensao-"));
const args = process.argv.slice(2);
const origin = args.includes("--origin") ? args[args.indexOf("--origin") + 1] : undefined;

try {
  execFileSync(
    process.execPath,
    [path.join(here, "build.mjs"), "--out", built, ...(origin ? ["--origin", origin] : [])],
    {
      stdio: "inherit",
    },
  );
  // Every file inside one folder named after the extension, so unpacking gives the folder Chrome loads.
  const files = {};
  for (const name of readdirSync(built).sort()) {
    files[`onejur-extensao/${name}`] = [new Uint8Array(readFileSync(path.join(built, name))), { level: 9 }];
  }
  const zipped = zipSync(files);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, zipped);
  const manifest = JSON.parse(readFileSync(path.join(built, "manifest.json"), "utf8"));
  const calls = manifest.host_permissions.at(-1).replace(/\/\*$/, "");
  console.log(
    `extension ${manifest.version} packed: ${path.relative(process.cwd(), target)} (${zipped.byteLength} bytes), calling ${calls}`,
  );
  if (/^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(`${calls}/`)) {
    console.log("a development zip: for lawyers, pack it with OneJur's production origin (ONEJUR_ORIGIN or --origin)");
  }
} finally {
  rmSync(built, { recursive: true, force: true });
}
