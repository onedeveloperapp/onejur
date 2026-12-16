// Packs OneJur's browser extension for the lawyers to download from OneJur itself: `node apps/web/extension/package.mjs`
// builds it (build.mjs) into a folder of its own and writes the zip a lawyer unpacks and loads in Chrome to
// apps/web/public/extensao/onejur-extensao.zip, which OneJur serves at /extensao/onejur-extensao.zip, until the
// extension is in the Chrome Web Store (decision D33).
//
// The zip calls the origin build.mjs is given: `--origin <address>` or ONEJUR_ORIGIN, else http://localhost:3201. A
// zip for lawyers is built with OneJur's production origin, never a preview's nor a development machine's; with a local
// origin the zip is a development one, and this says so.
//
// `--loja` packs the zip the Chrome Web Store takes (D33): every file at the zip's root, as the store reads the
// manifest, written to apps/web/extension/loja/onejur-extensao-<version>.zip (git-ignored) and never served by OneJur.
// It calls https://onejur.com.br unless `--origin` or ONEJUR_ORIGIN says another https address, and refuses an origin
// on the machine itself, which would also carry the stand-in court.
import { zipSync } from "fflate";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.resolve(here, "..");
const args = process.argv.slice(2);
const store = args.includes("--loja");
const origin =
  (args.includes("--origin") ? args[args.indexOf("--origin") + 1] : undefined) ??
  (store ? process.env.ONEJUR_ORIGIN || "https://onejur.com.br" : undefined);
if (store) {
  const address = new URL(origin);
  if (address.protocol !== "https:" || ["localhost", "127.0.0.1"].includes(address.hostname)) {
    throw new Error(`the store's zip calls OneJur in production, over https: ${address.href}`);
  }
}
const built = mkdtempSync(path.join(tmpdir(), "onejur-extensao-"));

try {
  execFileSync(
    process.execPath,
    [path.join(here, "build.mjs"), "--out", built, ...(origin ? ["--origin", origin] : [])],
    {
      stdio: "inherit",
    },
  );
  const manifest = JSON.parse(readFileSync(path.join(built, "manifest.json"), "utf8"));
  // For a lawyer, every file inside one folder named after the extension, so unpacking gives the folder Chrome loads;
  // for the store, every file at the root.
  const files = {};
  for (const name of readdirSync(built).sort()) {
    files[store ? name : `onejur-extensao/${name}`] = [
      new Uint8Array(readFileSync(path.join(built, name))),
      { level: 9 },
    ];
  }
  const target = store
    ? path.join(here, "loja", `onejur-extensao-${manifest.version}.zip`)
    : path.join(web, "public", "extensao", "onejur-extensao.zip");
  const zipped = zipSync(files);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, zipped);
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
