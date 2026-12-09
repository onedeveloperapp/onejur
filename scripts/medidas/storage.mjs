#!/usr/bin/env node
/**
 * Measure 18 (docs/medidas-f0.md): Supabase Storage's HTTP API with the new secret key, before the adapter is written,
 * on a private bucket of its own that it creates and removes. It prints statuses, field names and sizes, never a key,
 * a token or a signed address.
 *
 *   node scripts/medidas/storage.mjs
 */
import { randomBytes } from "node:crypto";
import { readEnv } from "./env.mjs";

const base = `${readEnv("SUPABASE_URL").replace(/\/+$/u, "")}/storage/v1`;
const secret = readEnv("SUPABASE_SECRET_KEY");
const publishable = readEnv("SUPABASE_PUBLISHABLE_KEY");
const bucket = `medida-${randomBytes(4).toString("hex")}`;
const path = `org/00000000-0000-0000-0000-000000000000/geral/${randomBytes(8).toString("hex")}`;
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

const shape = (value) =>
  Array.isArray(value)
    ? `[${value.length}: ${value[0] && typeof value[0] === "object" ? Object.keys(value[0]).join(",") : typeof value[0]}]`
    : value && typeof value === "object"
      ? `{${Object.keys(value).join(",")}}`
      : typeof value;

async function call(label, url, init = {}) {
  const response = await fetch(url, init);
  const type = response.headers.get("content-type") ?? "";
  const body = type.includes("json") ? await response.json().catch(() => null) : await response.arrayBuffer();
  const what = body instanceof ArrayBuffer ? `${body.byteLength} bytes of ${type || "no type"}` : shape(body);
  const extra =
    body && !(body instanceof ArrayBuffer) && !response.ok
      ? ` error=${body.error ?? "-"} code=${body.code ?? "-"} statusCode=${body.statusCode ?? "-"}`
      : "";
  console.log(`${label}: ${response.status} ${what}${extra}`);
  return { status: response.status, body };
}

const json = (headers, body) => ({
  headers: { ...headers, "content-type": "application/json" },
  body: JSON.stringify(body),
});
const apikeyOnly = { apikey: secret };
const both = { apikey: secret, authorization: `Bearer ${secret}` };

try {
  console.log("-- the secret key's headers, by creating the bucket");
  let made = await call("create bucket, apikey only", `${base}/bucket`, {
    method: "POST",
    ...json(apikeyOnly, { id: bucket, name: bucket, public: false, file_size_limit: 1024 }),
  });
  let auth = apikeyOnly;
  if (made.status >= 300) {
    made = await call("create bucket, apikey + Bearer", `${base}/bucket`, {
      method: "POST",
      ...json(both, { id: bucket, name: bucket, public: false, file_size_limit: 1024 }),
    });
    auth = both;
  }
  if (made.status >= 300) throw new Error("no bucket");
  await call("list buckets, apikey only", `${base}/bucket`, { headers: apikeyOnly });

  console.log("-- the signed upload");
  const signed = await call("sign upload", `${base}/object/upload/sign/${bucket}/${path}`, {
    method: "POST",
    ...json(auth, {}),
  });
  const relative = signed.body?.url ?? "";
  console.log(`  url starts with ${relative.split("?")[0].replace(path, "<path>").replace(bucket, "<bucket>")}`);
  const target = `${base}${relative}`;
  await call("PUT with no key at all", target, {
    method: "PUT",
    headers: { "content-type": "application/pdf", "x-upsert": "false" },
    body: PDF,
  });
  await call("PUT again, with the publishable key", target, {
    method: "PUT",
    headers: { apikey: publishable, "content-type": "application/pdf", "x-upsert": "false" },
    body: PDF,
  });
  const big = await call(
    "sign upload for a file over the bucket's limit",
    `${base}/object/upload/sign/${bucket}/${path}-grande`,
    {
      method: "POST",
      ...json(auth, {}),
    },
  );
  await call("PUT 2 KiB into a bucket limited to 1 KiB", `${base}${big.body?.url ?? ""}`, {
    method: "PUT",
    headers: { apikey: publishable, "content-type": "application/pdf" },
    body: Buffer.alloc(2048, 65),
  });

  console.log("-- reading it back");
  const info = await call("info", `${base}/object/info/${bucket}/${path}`, { headers: auth });
  if (info.body?.metadata) console.log(`  metadata: ${shape(info.body.metadata)}`);
  if (info.body && typeof info.body === "object")
    console.log(
      `  size=${info.body.size ?? info.body.metadata?.size} mimetype=${info.body.metadata?.mimetype ?? info.body.content_type ?? "-"}`,
    );
  await call("GET /object/<bucket>/<path>", `${base}/object/${bucket}/${path}`, { headers: auth });
  await call("GET /object/authenticated/<bucket>/<path>", `${base}/object/authenticated/${bucket}/${path}`, {
    headers: auth,
  });
  await call("GET with the publishable key only", `${base}/object/${bucket}/${path}`, {
    headers: { apikey: publishable },
  });
  await call("GET a missing object", `${base}/object/${bucket}/${path}-nada`, { headers: auth });
  await call("info of a missing object", `${base}/object/info/${bucket}/${path}-nada`, { headers: auth });

  console.log("-- the signed download");
  const download = await call("sign download for 60", `${base}/object/sign/${bucket}/${path}`, {
    method: "POST",
    ...json(auth, { expiresIn: 60 }),
  });
  const href = download.body?.signedURL ?? "";
  console.log(`  signedURL starts with ${href.split("?")[0].replace(path, "<path>").replace(bucket, "<bucket>")}`);
  await call("GET the signed download with no key", `${base}${href}`);

  console.log("-- removing");
  await call("DELETE the objects", `${base}/object/${bucket}`, {
    method: "DELETE",
    ...json(auth, { prefixes: [path, `${path}-grande`, `${path}-nada`] }),
  });
  await call("DELETE them again", `${base}/object/${bucket}`, {
    method: "DELETE",
    ...json(auth, { prefixes: [path] }),
  });
} finally {
  await fetch(`${base}/bucket/${bucket}/empty`, {
    method: "POST",
    headers: { apikey: secret, authorization: `Bearer ${secret}` },
  }).catch(() => {});
  const gone = await fetch(`${base}/bucket/${bucket}`, {
    method: "DELETE",
    headers: { apikey: secret, authorization: `Bearer ${secret}` },
  }).catch(() => null);
  console.log(`-- the measure's bucket removed: ${gone?.status ?? "no answer"}`);
}
