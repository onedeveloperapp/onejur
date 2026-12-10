// Supabase's own S3 answers, for the storage contract (packages/storage, rule 3: the real implementation joins the
// contract with recorded responses). Against the free project, with Storage's S3 key from apps/web/.env.local, it asks
// only for what is not there (a missing object, a missing bucket, a wrong key), so it writes nothing, and prints each
// answer's status, type and body with the project's address and the request ids taken out.
//
//   node scripts/medidas/s3-respostas.mjs
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { S3ObjectReader } from "../../packages/storage/src/providers/s3.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const env = Object.fromEntries(
  fs
    .readFileSync(path.join(ROOT, "apps", "web", ".env.local"), "utf8")
    .split(/\r?\n/u)
    .filter((line) => /^[A-Z_][A-Z0-9_]*=/u.test(line))
    .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1).trim()]),
);
for (const name of ["SUPABASE_URL", "STORAGE_S3_KEY_ID", "STORAGE_S3_SECRET"]) {
  if (!env[name]) throw new Error(`${name} is missing in apps/web/.env.local`);
}
const host = new URL(env.SUPABASE_URL).host;
const ref = host.split(".")[0];
const endpoint = `https://${ref}.storage.supabase.co/storage/v1/s3`;

const answers = [];
let label = "";
const recording = async (input, init) => {
  const response = await fetch(input, init);
  const body = await response.text();
  answers.push({
    label,
    method: (init?.method ?? "GET").toUpperCase(),
    status: response.status,
    type: response.headers.get("content-type") ?? "",
    body: body
      .replaceAll(ref, "<ref>")
      .replace(/<RequestId>[^<]*<\/RequestId>/gu, "<RequestId>x</RequestId>")
      .replace(/"requestId":"[^"]*"/gu, '"requestId":"x"'),
  });
  return new Response(body, { status: response.status, headers: response.headers });
};

const reader = (overrides = {}) =>
  new S3ObjectReader({
    endpoint,
    region: "sa-east-1",
    accessKeyId: env.STORAGE_S3_KEY_ID,
    secretAccessKey: env.STORAGE_S3_SECRET,
    bucket: "firm-files",
    fetch: recording,
    ...overrides,
  });

const missing = `org/${randomUUID()}/upload/${randomUUID()}`;
const results = {};
label = "missing object";
results["info of a missing object"] = await reader().info(missing);
results["read of a missing object"] = await reader().read(missing);
label = "remove a missing object";
results["remove of a missing object"] = await reader().remove([missing]);
label = "missing bucket";
results["info in a missing bucket"] = await reader({ bucket: "balde-que-nao-existe" }).info(missing);
label = "wrong secret";
results["info with a wrong secret"] = await reader({ secretAccessKey: "x".repeat(40) }).info(missing);

console.log(JSON.stringify({ results, answers }, null, 2));
