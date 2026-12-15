import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { codeOfAnswer } from "./answers.ts";
import { FakeObjectStore } from "./fake.ts";
import { codeOfS3, parseListing, S3BackupStore, S3ObjectReader } from "./providers/s3.ts";
import { SupabaseObjectStore } from "./providers/supabase.ts";
import { putSigned } from "./put.ts";
import { authorization, EMPTY_SHA256, presign, sha256Hex } from "./sigv4.ts";
import {
  UPLOAD_ADDRESS_SECONDS,
  validPath,
  type BackupStore,
  type ObjectReader,
  type ObjectStore,
  type StreamedBody,
} from "./types.ts";

const PATH = "org/00000000-0000-4000-8000-00000000000a/upload/00000000-0000-4000-8000-0000000000f1";
const OTHER = "org/00000000-0000-4000-8000-00000000000a/upload/00000000-0000-4000-8000-0000000000f2";
const PDF = new TextEncoder().encode("%PDF-1.4\n%%EOF\n");

// ---------- Supabase Storage as measured on 2026-12-09 (measure 18, docs/medidas-f0.md) ----------

type Scripted = "network" | "timeout" | { status: number; body: unknown };

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** The bodies Storage answered, word for word (the bucket and the path left out). */
const RECORDED = {
  noSuchKey: { statusCode: "404", error: "not_found", message: "Object not found", code: "NoSuchKey" },
  exists: { statusCode: "409", error: "Duplicate", message: "The resource already exists", code: "KeyAlreadyExists" },
  tooLarge: {
    statusCode: "413",
    error: "Payload too large",
    message: "The object exceeded the maximum allowed size",
    code: "EntityTooLarge",
  },
  noSuchBucket: { statusCode: "404", error: "Bucket not found", message: "Bucket not found", code: "NoSuchBucket" },
  expired: {
    statusCode: "400",
    error: "InvalidJWT",
    message: '"exp" claim timestamp check failed',
    code: "InvalidJWT",
  },
  tampered: { statusCode: "400", error: "InvalidJWT", message: "signature verification failed", code: "InvalidJWT" },
  otherPath: { statusCode: "400", error: "InvalidSignature", message: "Invalid signature", code: "InvalidSignature" },
};

/**
 * A Storage that keeps objects for the test and answers in the shapes measured: errors as HTTP 400 with the state in
 * the body, signed addresses relative to /storage/v1, the key only in `apikey`, a bucket limited in bytes.
 */
function storageServer(options: { bucket?: string; key?: string; maxBytes?: number } = {}) {
  const bucket = options.bucket ?? "firm-files";
  const key = options.key ?? "sb_secret_teste";
  const maxBytes = options.maxBytes ?? 1024;
  const objects = new Map<string, { bytes: Uint8Array; type: string | null }>();
  const tokens = new Map<string, { path: string; kind: "upload" | "download"; exp: number }>();
  const queue: Scripted[] = [];
  const requests: { method: string; url: string; headers: Headers }[] = [];
  let clock = Date.parse("2026-12-09T15:00:00Z");
  let counter = 0;
  const base = "https://projeto.supabase.co/storage/v1";

  const fetchImpl = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const url = new URL(String(input));
    const method = (init?.method ?? "GET").toUpperCase();
    const headers = new Headers(init?.headers);
    requests.push({ method, url: url.toString(), headers });
    const scripted = queue.shift();
    if (scripted === "network") throw new TypeError("fetch failed");
    if (scripted === "timeout") throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
    if (scripted) return json(scripted.status, scripted.body);
    assert.ok(url.toString().startsWith(base), "every call goes to /storage/v1");
    const route = url.pathname.slice("/storage/v1".length);
    const at = (prefix: string) => {
      const rest = route.slice(prefix.length);
      const [b, ...p] = rest.split("/");
      return { b: decodeURIComponent(b ?? ""), p: p.map(decodeURIComponent).join("/") };
    };
    const token = url.searchParams.get("token");
    // The browser's side: a signed address carries its token and no key.
    if (token !== null) {
      const signed = tokens.get(token);
      const kind = route.startsWith("/object/upload/sign/") ? "upload" : "download";
      const { b, p } = at(kind === "upload" ? "/object/upload/sign/" : "/object/sign/");
      if (!signed) return json(400, RECORDED.tampered);
      if (signed.path !== p || signed.kind !== kind || b !== bucket) return json(400, RECORDED.otherPath);
      if (clock > signed.exp) return json(400, RECORDED.expired);
      if (kind === "upload") {
        if (objects.has(p)) return json(400, RECORDED.exists);
        const bytes = new Uint8Array(await new Response(init?.body ?? null).arrayBuffer());
        if (bytes.byteLength > maxBytes) return json(400, RECORDED.tooLarge);
        objects.set(p, { bytes, type: headers.get("content-type") });
        return json(200, { Key: `${bucket}/${p}`, version: "1a1853c7-1c28-4a2e-b3d1-1990ee96dffb" });
      }
      const stored = objects.get(p);
      if (!stored) return json(400, RECORDED.noSuchKey);
      const name = url.searchParams.get("download");
      return new Response(stored.bytes.slice(), {
        status: 200,
        headers: {
          "content-type": stored.type ?? "application/octet-stream",
          ...(name
            ? { "content-disposition": `attachment; filename="${name}"; filename*=UTF-8''${encodeURIComponent(name)}` }
            : {}),
        },
      });
    }
    // The secret key goes in apikey alone; with any other key the project finds no bucket (measured).
    if (headers.get("apikey") !== key || headers.has("authorization")) return json(400, RECORDED.noSuchBucket);
    const sign = (path: string, kind: "upload" | "download", seconds: number) => {
      counter += 1;
      const t = `eyJ.token${counter}.sig`;
      tokens.set(t, { path, kind, exp: clock + seconds * 1000 });
      return t;
    };
    if (method === "POST" && route.startsWith("/object/upload/sign/")) {
      const { b, p } = at("/object/upload/sign/");
      if (b !== bucket) return json(400, RECORDED.noSuchBucket);
      if (objects.has(p)) return json(400, RECORDED.exists);
      const t = sign(p, "upload", UPLOAD_ADDRESS_SECONDS);
      return json(200, { url: `/object/upload/sign/${b}/${p}?token=${t}`, token: t });
    }
    if (method === "POST" && route.startsWith("/object/sign/")) {
      const { b, p } = at("/object/sign/");
      if (b !== bucket) return json(400, RECORDED.noSuchBucket);
      if (!objects.has(p)) return json(400, RECORDED.noSuchKey);
      const { expiresIn } = JSON.parse(String(init?.body ?? "{}")) as { expiresIn: number };
      return json(200, { signedURL: `/object/sign/${b}/${p}?token=${sign(p, "download", expiresIn)}` });
    }
    if (method === "POST" && route.startsWith("/object/") && !route.startsWith("/object/sign/")) {
      const { b, p } = at("/object/");
      if (b !== bucket) return json(400, RECORDED.noSuchBucket);
      if (headers.get("x-upsert") !== "false") return json(400, { statusCode: "400", code: "InvalidRequest" });
      if (objects.has(p)) return json(400, RECORDED.exists);
      const bytes = new Uint8Array(await new Response(init?.body ?? null).arrayBuffer());
      if (bytes.byteLength > maxBytes) return json(400, RECORDED.tooLarge);
      objects.set(p, { bytes, type: headers.get("content-type") });
      return json(200, { Key: `${bucket}/${p}`, Id: "431c596d-859f-4bd6-87ad-cd1f35119bb5" });
    }
    if (method === "GET" && route.startsWith("/object/info/")) {
      const { p } = at("/object/info/");
      const stored = objects.get(p);
      if (!stored) return json(400, RECORDED.noSuchKey);
      return json(200, {
        id: "431c596d-859f-4bd6-87ad-cd1f35119bb5",
        name: p,
        version: "1a1853c7-1c28-4a2e-b3d1-1990ee96dffb",
        bucket_id: bucket,
        size: stored.bytes.byteLength,
        content_type: stored.type,
        cache_control: "no-cache",
        content_encoding: null,
        etag: '"f62b27e45a1dfb140c91a291ab586d3e"',
        metadata: {},
        last_modified: "2026-12-09T14:48:12.684Z",
        created_at: "2026-12-09T14:48:12.684Z",
        archived_at: null,
        is_delete_marker: false,
        is_versioned: false,
      });
    }
    if (method === "GET" && route.startsWith("/object/")) {
      const { p } = at("/object/");
      const stored = objects.get(p);
      if (!stored) return json(400, RECORDED.noSuchKey);
      return new Response(stored.bytes.slice(), { status: 200, headers: { "content-type": stored.type ?? "" } });
    }
    if (method === "DELETE" && route === `/object/${bucket}`) {
      const { prefixes } = JSON.parse(String(init?.body ?? "{}")) as { prefixes: string[] };
      const gone = prefixes.filter((p) => objects.delete(p));
      return json(
        200,
        gone.map((name) => ({
          name,
          bucket_id: bucket,
          owner: "",
          metadata: { size: 1, mimetype: "application/pdf" },
        })),
      );
    }
    return json(400, { statusCode: "400", error: "Bad Request", message: "route", code: "InvalidRequest" });
  }) as typeof fetch;

  return {
    fetchImpl,
    queue,
    requests,
    objects,
    base,
    advance: (ms: number) => {
      clock += ms;
    },
  };
}

// ---------- The contract any store keeps ----------

interface Subject {
  store: ObjectStore;
  /** The browser's network, which reaches the signed addresses. */
  browser: typeof fetch;
  advance(ms: number): void;
  /** The provider fails the next call of the store. */
  failNext(): void;
}

function storeContract(name: string, make: () => Subject) {
  describe(`storage contract: ${name}`, () => {
    it("the browser sends the bytes to a signed address with no key, and the store reads them back", async () => {
      const { store, browser } = make();
      const signed = await store.signUpload(PATH);
      assert.ok(signed.ok);
      assert.deepEqual(await putSigned(signed.url, PDF, "application/pdf", browser), { ok: true });
      assert.deepEqual(await store.info(PATH), { ok: true, bytes: PDF.byteLength, contentType: "application/pdf" });
      const read = await store.read(PATH);
      assert.ok(read.ok);
      assert.deepEqual([...read.bytes], [...PDF]);
    });

    it("a signed upload never replaces what is stored, and a path in use is not signed again", async () => {
      const { store, browser } = make();
      const signed = await store.signUpload(PATH);
      assert.ok(signed.ok);
      await putSigned(signed.url, PDF, "application/pdf", browser);
      assert.deepEqual(await putSigned(signed.url, new Uint8Array([1, 2, 3]), "application/pdf", browser), {
        ok: false,
        code: "exists",
      });
      assert.deepEqual(await store.signUpload(PATH), { ok: false, code: "exists" });
      const read = await store.read(PATH);
      assert.ok(read.ok);
      assert.equal(read.bytes.byteLength, PDF.byteLength);
    });

    it("the bucket's limit refuses more bytes", async () => {
      const { store, browser } = make();
      const signed = await store.signUpload(PATH);
      assert.ok(signed.ok);
      assert.deepEqual(await putSigned(signed.url, new Uint8Array(2048), "application/pdf", browser), {
        ok: false,
        code: "too_large",
      });
      assert.deepEqual(await store.info(PATH), { ok: false, code: "not_found" });
    });

    it("an upload address serves its own path only, and only for two hours", async () => {
      const { store, browser, advance } = make();
      const signed = await store.signUpload(PATH);
      assert.ok(signed.ok);
      const elsewhere = signed.url.replace(PATH, OTHER);
      assert.deepEqual(await putSigned(elsewhere, PDF, "application/pdf", browser), { ok: false, code: "refused" });
      advance(UPLOAD_ADDRESS_SECONDS * 1000 + 1000);
      assert.deepEqual(await putSigned(signed.url, PDF, "application/pdf", browser), { ok: false, code: "expired" });
      assert.deepEqual(await store.info(PATH), { ok: false, code: "not_found" });
    });

    it("a download address opens the bytes with no key, under the name given, for its seconds only", async () => {
      const { store, browser, advance } = make();
      const up = await store.signUpload(PATH);
      assert.ok(up.ok);
      await putSigned(up.url, PDF, "application/pdf", browser);
      const down = await store.signDownload(PATH, 60, "Contrato de Teste.pdf");
      assert.ok(down.ok);
      const opened = await browser(down.url);
      assert.equal(opened.status, 200);
      assert.match(opened.headers.get("content-disposition") ?? "", /Contrato%20de%20Teste\.pdf/u);
      assert.equal((await opened.arrayBuffer()).byteLength, PDF.byteLength);
      advance(61_000);
      const late = await browser(down.url);
      assert.equal(late.status, 400);
      assert.equal(codeOfAnswer(late.status, await late.json()), "expired");
    });

    it("what is not there is not_found, and a path the platform does not write is refused before any call", async () => {
      const { store } = make();
      assert.deepEqual(await store.info(PATH), { ok: false, code: "not_found" });
      assert.deepEqual(await store.read(PATH), { ok: false, code: "not_found" });
      assert.deepEqual(await store.signDownload(PATH, 60), { ok: false, code: "not_found" });
      for (const bad of ["", "../segredo", "org//x", "org/./x", "org/x y", "/org/x"]) {
        assert.equal(validPath(bad), false, bad);
        assert.deepEqual(await store.signUpload(bad), { ok: false, code: "invalid_path" });
      }
    });

    it("removing says which paths had an object, and removing again is no error", async () => {
      const { store, browser } = make();
      const signed = await store.signUpload(PATH);
      assert.ok(signed.ok);
      await putSigned(signed.url, PDF, "application/pdf", browser);
      assert.deepEqual(await store.remove([PATH, OTHER]), { ok: true, removed: [PATH] });
      assert.deepEqual(await store.remove([PATH]), { ok: true, removed: [] });
      assert.deepEqual(await store.remove([]), { ok: true, removed: [] });
      assert.deepEqual(await store.info(PATH), { ok: false, code: "not_found" });
    });

    it("a failure of the provider is unavailable, and the same call goes again", async () => {
      const { store, failNext } = make();
      failNext();
      assert.deepEqual(await store.signUpload(PATH), { ok: false, code: "unavailable" });
      const again = await store.signUpload(PATH);
      assert.ok(again.ok);
    });
  });
}

storeContract("the store in memory", () => {
  let clock = Date.parse("2026-12-09T15:00:00Z");
  const store = new FakeObjectStore({ maxBytes: 1024, now: () => clock });
  return {
    store,
    browser: store.fetch,
    advance: (ms) => {
      clock += ms;
    },
    failNext: () => store.script("unavailable"),
  };
});

storeContract("Supabase Storage", () => {
  const server = storageServer();
  return {
    store: new SupabaseObjectStore({
      url: "https://projeto.supabase.co/",
      secretKey: "sb_secret_teste",
      bucket: "firm-files",
      fetch: server.fetchImpl,
    }),
    browser: server.fetchImpl,
    advance: server.advance,
    failNext: () => server.queue.push({ status: 500, body: { statusCode: "500", error: "internal", message: "x" } }),
  };
});

// ---------- What only the REST provider does ----------

describe("Supabase Storage over REST", () => {
  const make = (secretKey = "sb_secret_teste") => {
    const server = storageServer();
    const store = new SupabaseObjectStore({
      url: "https://projeto.supabase.co",
      secretKey,
      bucket: "firm-files",
      fetch: server.fetchImpl,
    });
    return { server, store };
  };

  it("sends the secret key in apikey alone, and gives absolute addresses under /storage/v1", async () => {
    const { server, store } = make();
    const signed = await store.signUpload(PATH);
    assert.ok(signed.ok);
    assert.ok(signed.url.startsWith(`${server.base}/object/upload/sign/firm-files/${PATH}?token=`));
    const call = server.requests[0];
    assert.ok(call);
    assert.equal(call.headers.get("apikey"), "sb_secret_teste");
    assert.equal(call.headers.has("authorization"), false);
    assert.equal(call.headers.get("content-type"), "application/json");
  });

  it("a key the project does not know is refused, never read as a missing object", async () => {
    const { store } = make("sb_secret_errada");
    assert.deepEqual(await store.info(PATH), { ok: false, code: "refused" });
    assert.deepEqual(await store.read(PATH), { ok: false, code: "refused" });
  });

  it("no answer, a timeout or a busy provider is unavailable", async () => {
    const { server, store } = make();
    server.queue.push("network", "timeout", { status: 503, body: null }, { status: 429, body: {} });
    for (let i = 0; i < 4; i += 1) assert.deepEqual(await store.info(PATH), { ok: false, code: "unavailable" });
  });

  it("reads each recorded answer as its code", () => {
    assert.equal(codeOfAnswer(400, RECORDED.noSuchKey), "not_found");
    assert.equal(codeOfAnswer(400, RECORDED.exists), "exists");
    assert.equal(codeOfAnswer(400, RECORDED.tooLarge), "too_large");
    assert.equal(codeOfAnswer(400, RECORDED.noSuchBucket), "refused");
    assert.equal(codeOfAnswer(400, RECORDED.expired), "expired");
    assert.equal(codeOfAnswer(400, RECORDED.tampered), "refused");
    assert.equal(codeOfAnswer(400, RECORDED.otherPath), "refused");
    assert.equal(codeOfAnswer(502, null), "unavailable");
    assert.equal(codeOfAnswer(400, { statusCode: "404" }), "not_found");
    assert.equal(codeOfAnswer(400, "não é JSON"), "refused");
  });
});

// ---------- SigV4, on AWS's own published examples ----------

describe("SigV4", () => {
  it("signs the vanilla GET of AWS's signature test suite", () => {
    const signed = authorization({
      method: "GET",
      url: new URL("https://example.amazonaws.com/"),
      headers: { Host: "example.amazonaws.com", "X-Amz-Date": "20150830T123600Z" },
      payloadHash: EMPTY_SHA256,
      keys: {
        accessKeyId: "AKIDEXAMPLE",
        secretAccessKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY",
        region: "us-east-1",
        service: "service",
      },
    });
    assert.equal(
      signed,
      "AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20150830/us-east-1/service/aws4_request, SignedHeaders=host;x-amz-date, " +
        "Signature=5fa00fa31553b73ebf1942676e86291e8372ff2a2260956d9b8aae1d763fbf31",
    );
  });

  it("signs the GET Object example of S3's documentation", () => {
    const signed = authorization({
      method: "GET",
      url: new URL("https://examplebucket.s3.amazonaws.com/test.txt"),
      headers: {
        Host: "examplebucket.s3.amazonaws.com",
        Range: "bytes=0-9",
        "x-amz-content-sha256": EMPTY_SHA256,
        "x-amz-date": "20130524T000000Z",
      },
      payloadHash: EMPTY_SHA256,
      keys: {
        accessKeyId: "AKIAIOSFODNN7EXAMPLE",
        secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
        region: "us-east-1",
        service: "s3",
      },
    });
    assert.match(signed, /SignedHeaders=host;range;x-amz-content-sha256;x-amz-date, /u);
    assert.match(signed, /Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41$/u);
    assert.equal(sha256Hex(""), EMPTY_SHA256);
  });
});

// ---------- An S3 endpoint as AWS specifies it (Supabase's answers join once its S3 key exists) ----------

const S3_KEYS = {
  accessKeyId: "chave-s3-teste",
  secretAccessKey: "segredo-s3-teste",
  region: "sa-east-1",
  service: "s3",
};
const S3_ENDPOINT = "https://projeto.storage.supabase.co/storage/v1/s3";

const xmlError = (status: number, code: string) =>
  new Response(`<?xml version="1.0" encoding="UTF-8"?><Error><Code>${code}</Code><Message>m</Message></Error>`, {
    status,
    headers: { "content-type": "application/xml" },
  });

/**
 * Checks each request's signature with the test's key, path-style, and answers as Supabase's S3 did on 2026-12-10 (a
 * HEAD with no body; a GET in a missing bucket answers NoSuchKey, as for a missing object; HeadBucket 200 or 404).
 */
function s3Server(bucket = "firm-files") {
  const objects = new Map<string, { bytes: Uint8Array; type: string }>();
  const queue: Scripted[] = [];
  const fetchImpl = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const url = new URL(String(input));
    const method = (init?.method ?? "GET").toUpperCase();
    const headers = new Headers(init?.headers);
    const scripted = queue.shift();
    if (scripted === "network") throw new TypeError("fetch failed");
    if (scripted === "timeout") throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
    if (scripted) return json(scripted.status, scripted.body);
    // A presigned GET (query-string authentication): signed again with the test's key at the instant it says.
    const querySignature = url.searchParams.get("X-Amz-Signature");
    if (querySignature) {
      const unsigned = new URL(url.href);
      for (const name of [...unsigned.searchParams.keys()])
        if (name.startsWith("X-Amz-")) unsigned.searchParams.delete(name);
      const stamp = url.searchParams.get("X-Amz-Date") ?? "";
      const at = new Date(
        `${stamp.slice(0, 4)}-${stamp.slice(4, 6)}-${stamp.slice(6, 8)}T${stamp.slice(9, 11)}:${stamp.slice(11, 13)}:${stamp.slice(13, 15)}Z`,
      );
      const expected = presign({
        method,
        url: unsigned,
        keys: S3_KEYS,
        date: at,
        seconds: Number(url.searchParams.get("X-Amz-Expires")),
      });
      if (new URL(expected).searchParams.get("X-Amz-Signature") !== querySignature)
        return xmlError(403, "SignatureDoesNotMatch");
      const [, ...rest] = url.pathname.slice("/storage/v1/s3/".length).split("/");
      const stored = objects.get(rest.map(decodeURIComponent).join("/"));
      if (!stored) return xmlError(404, "NoSuchKey");
      const named = url.searchParams.get("response-content-disposition");
      return new Response(stored.bytes.slice(), {
        status: 200,
        headers: { "content-type": stored.type, ...(named ? { "content-disposition": named } : {}) },
      });
    }
    const given = headers.get("authorization") ?? "";
    const named = /SignedHeaders=([^,]+),/u.exec(given)?.[1]?.split(";") ?? [];
    const toSign: Record<string, string> = {};
    for (const name of named) toSign[name] = name === "host" ? url.host : (headers.get(name) ?? "");
    const sent = init?.body ? new Uint8Array(await new Response(init.body).arrayBuffer()) : null;
    // A body is signed by its own hash, which must be the hash of what came.
    const payloadHash = sent ? sha256Hex(sent) : EMPTY_SHA256;
    const expected = (() => {
      try {
        if (headers.get("x-amz-content-sha256") !== payloadHash) return "";
        return authorization({ method, url, headers: toSign, payloadHash, keys: S3_KEYS });
      } catch {
        return "";
      }
    })();
    const empty = (status: number) => new Response(null, { status });
    if (given !== expected || !named.includes("host") || !named.includes("x-amz-date"))
      return method === "HEAD" ? empty(403) : xmlError(403, "SignatureDoesNotMatch");
    const prefix = "/storage/v1/s3/";
    const [b, ...rest] = url.pathname.slice(prefix.length).split("/");
    const key = rest.map(decodeURIComponent).join("/");
    if (!key && method === "GET" && url.searchParams.get("list-type") === "2") {
      if (b !== bucket) return xmlError(404, "NoSuchBucket");
      // ListObjectsV2, a page of max-keys at a time, its continuation token the last key of the page.
      const prefix = url.searchParams.get("prefix") ?? "";
      const from = url.searchParams.get("continuation-token") ?? url.searchParams.get("start-after") ?? "";
      const max = Number(url.searchParams.get("max-keys") ?? 1000);
      const keys = [...objects.keys()].filter((k) => k.startsWith(prefix) && k > from).sort();
      const page = keys.slice(0, max);
      const escape = (v: string) => v.replace(/&/gu, "&amp;").replace(/</gu, "&lt;");
      const truncated = keys.length > page.length;
      return new Response(
        `<?xml version="1.0" encoding="UTF-8"?><ListBucketResult><Name>${b}</Name><Prefix>${escape(prefix)}</Prefix>` +
          `<KeyCount>${page.length}</KeyCount><MaxKeys>${max}</MaxKeys><IsTruncated>${truncated}</IsTruncated>` +
          page
            .map((k) => `<Contents><Key>${escape(k)}</Key><Size>${objects.get(k)!.bytes.byteLength}</Size></Contents>`)
            .join("") +
          (truncated ? `<NextContinuationToken>${escape(page.at(-1)!)}</NextContinuationToken>` : "") +
          "</ListBucketResult>",
        { status: 200, headers: { "content-type": "application/xml" } },
      );
    }
    if (!key) return method === "HEAD" ? empty(b === bucket ? 200 : 404) : xmlError(404, "NoSuchBucket");
    if (b !== bucket) return method === "HEAD" ? empty(404) : xmlError(404, "NoSuchKey");
    const stored = objects.get(key);
    if (method === "PUT") {
      // A declared length must be the body's own.
      const length = headers.get("content-length");
      if (length !== null && Number(length) !== (sent?.byteLength ?? 0)) return xmlError(400, "IncompleteBody");
      // PutObject replaces what is there: the reader asks with a HEAD first.
      objects.set(key, { bytes: sent ?? new Uint8Array(), type: headers.get("content-type") ?? "" });
      return empty(200);
    }
    if (method === "DELETE") {
      objects.delete(key);
      return empty(204);
    }
    if (!stored) return method === "HEAD" ? empty(404) : xmlError(404, "NoSuchKey");
    if (method === "HEAD")
      return new Response(null, {
        status: 200,
        headers: { "content-length": String(stored.bytes.byteLength), "content-type": stored.type },
      });
    const range = /^bytes=(\d+)-(\d+)$/u.exec(headers.get("range") ?? "");
    const body = range ? stored.bytes.slice(Number(range[1]), Number(range[2]) + 1) : stored.bytes.slice();
    return new Response(body, { status: range ? 206 : 200, headers: { "content-type": stored.type } });
  }) as typeof fetch;
  return { fetchImpl, objects, queue };
}

// ---------- The contract any reader keeps ----------

interface ReaderSubject {
  reader: ObjectReader;
  place(path: string, bytes: Uint8Array, type: string): void;
  failNext(): void;
}

function readerContract(name: string, make: () => ReaderSubject) {
  describe(`reader contract: ${name}`, () => {
    it("says an object's size and type without reading it, and reads its bytes", async () => {
      const { reader, place } = make();
      place(PATH, PDF, "application/pdf");
      assert.deepEqual(await reader.info(PATH), { ok: true, bytes: PDF.byteLength, contentType: "application/pdf" });
      const read = await reader.read(PATH);
      assert.ok(read.ok);
      assert.deepEqual([...read.bytes], [...PDF]);
    });

    it("what is not there is not_found, and a path the platform does not write is refused before any call", async () => {
      const { reader } = make();
      assert.deepEqual(await reader.info(PATH), { ok: false, code: "not_found" });
      assert.deepEqual(await reader.read(PATH), { ok: false, code: "not_found" });
      assert.deepEqual(await reader.info("../fora"), { ok: false, code: "invalid_path" });
    });

    it("removes what is there and says which paths had an object", async () => {
      const { reader, place } = make();
      place(PATH, PDF, "application/pdf");
      assert.deepEqual(await reader.remove([PATH, OTHER]), { ok: true, removed: [PATH] });
      assert.deepEqual(await reader.remove([PATH]), { ok: true, removed: [] });
      assert.deepEqual(await reader.info(PATH), { ok: false, code: "not_found" });
    });

    it("keeps the bytes the worker made, and never writes over a path in use", async () => {
      const { reader, place } = make();
      assert.deepEqual(await reader.write(PATH, PDF, "application/pdf"), { ok: true });
      assert.deepEqual(await reader.info(PATH), { ok: true, bytes: PDF.byteLength, contentType: "application/pdf" });
      const read = await reader.read(PATH);
      assert.ok(read.ok);
      assert.deepEqual([...read.bytes], [...PDF]);
      place(OTHER, PDF, "application/pdf");
      assert.deepEqual(await reader.write(OTHER, new Uint8Array([1]), "application/pdf"), {
        ok: false,
        code: "exists",
      });
      assert.deepEqual(await reader.write("../fora", PDF, "application/pdf"), { ok: false, code: "invalid_path" });
    });

    it("a failure of the provider is unavailable", async () => {
      const { reader, failNext } = make();
      failNext();
      assert.deepEqual(await reader.info(PATH), { ok: false, code: "unavailable" });
    });
  });
}

readerContract("the store in memory", () => {
  const store = new FakeObjectStore();
  return {
    reader: store,
    place: (path, bytes, type) => store.place(path, bytes, type),
    failNext: () => store.script("unavailable"),
  };
});

readerContract("Supabase Storage over REST", () => {
  const server = storageServer();
  return {
    reader: new SupabaseObjectStore({
      url: "https://projeto.supabase.co",
      secretKey: "sb_secret_teste",
      bucket: "firm-files",
      fetch: server.fetchImpl,
    }),
    place: (path, bytes, type) => server.objects.set(path, { bytes, type }),
    failNext: () => server.queue.push({ status: 503, body: null }),
  };
});

const s3Reader = (server: ReturnType<typeof s3Server>, keys = S3_KEYS, bucket = "firm-files") =>
  new S3ObjectReader({
    endpoint: S3_ENDPOINT,
    region: keys.region,
    accessKeyId: keys.accessKeyId,
    secretAccessKey: keys.secretAccessKey,
    bucket,
    fetch: server.fetchImpl,
  });

readerContract("an S3 endpoint", () => {
  const server = s3Server();
  return {
    reader: s3Reader(server),
    place: (path, bytes, type) => server.objects.set(path, { bytes, type }),
    failNext: () => server.queue.push({ status: 503, body: { code: "SlowDown" } }),
  };
});

describe("the S3 reader", () => {
  it("a wrong key or a missing bucket is refused, never read as a missing object", async () => {
    const server = s3Server();
    server.objects.set(PATH, { bytes: PDF, type: "application/pdf" });
    const wrong = s3Reader(server, { ...S3_KEYS, secretAccessKey: "outro" });
    assert.deepEqual(await wrong.info(PATH), { ok: false, code: "refused" });
    assert.deepEqual(await wrong.read(PATH), { ok: false, code: "refused" });
    const elsewhere = s3Reader(server, S3_KEYS, "outro-balde");
    assert.deepEqual(await elsewhere.info(PATH), { ok: false, code: "refused" });
    assert.deepEqual(await elsewhere.remove([PATH]), { ok: false, code: "refused" });
    assert.ok(server.objects.has(PATH));
  });

  it("reads Supabase's own S3 answers, recorded on 2026-12-10 (scripts/medidas/s3-respostas.mjs)", async () => {
    const noSuchKey =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Error><Resource>firm-files/org/x/upload/y</Resource>' +
      "<Code>NoSuchKey</Code><Message>Object not found</Message></Error>";
    assert.equal(codeOfS3(404, noSuchKey), "not_found");
    assert.equal(codeOfS3(403, ""), "refused");
    // The same NoSuchKey came from a missing bucket: the reader asks HeadBucket before it believes a missing object.
    const answers: Array<{ status: number; body: string }> = [];
    const replay = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      const url = new URL(String(input));
      const method = (init?.method ?? "GET").toUpperCase();
      const isBucket = url.pathname.endsWith("/balde-que-nao-existe") || url.pathname.endsWith("/firm-files");
      const missingBucket = url.pathname.includes("/balde-que-nao-existe");
      const answer = isBucket
        ? { status: missingBucket ? 404 : 200, body: "" }
        : {
            status: 404,
            body:
              method === "HEAD"
                ? ""
                : noSuchKey.replace("firm-files", missingBucket ? "balde-que-nao-existe" : "firm-files"),
          };
      answers.push(answer);
      return new Response(answer.body || null, {
        status: answer.status,
        headers: { "content-type": "application/xml; charset=utf-8" },
      });
    }) as typeof fetch;
    const reader = (bucket: string) =>
      new S3ObjectReader({
        endpoint: S3_ENDPOINT,
        region: "sa-east-1",
        accessKeyId: "k",
        secretAccessKey: "s",
        bucket,
        fetch: replay,
      });
    assert.deepEqual(await reader("firm-files").info(PATH), { ok: false, code: "not_found" });
    assert.deepEqual(await reader("balde-que-nao-existe").info(PATH), { ok: false, code: "refused" });
    const once = reader("firm-files");
    await once.info(PATH);
    const before = answers.length;
    await once.info(PATH);
    assert.equal(answers.length - before, 2, "HeadBucket is asked once per reader");
  });

  it("reads each answer's code: the XML first, Supabase's JSON when it came, the status last", () => {
    const xml = (code: string) => `<?xml version="1.0"?><Error><Code>${code}</Code></Error>`;
    assert.equal(codeOfS3(404, xml("NoSuchKey")), "not_found");
    assert.equal(codeOfS3(404, xml("NoSuchBucket")), "refused");
    assert.equal(codeOfS3(403, xml("SignatureDoesNotMatch")), "refused");
    assert.equal(codeOfS3(503, xml("SlowDown")), "unavailable");
    assert.equal(codeOfS3(400, JSON.stringify(RECORDED.noSuchKey)), "not_found");
    assert.equal(codeOfS3(400, JSON.stringify(RECORDED.noSuchBucket)), "refused");
    assert.equal(codeOfS3(502, ""), "unavailable");
    assert.equal(codeOfS3(403, ""), "refused");
  });
});

// ---------- The bucket outside the vendor (docs/PLANO.md 4.8, F9) ----------

describe("SigV4's presigned address", () => {
  it("signs the presigned GET Object example of S3's documentation", () => {
    const url = presign({
      method: "GET",
      url: new URL("https://examplebucket.s3.amazonaws.com/test.txt"),
      keys: {
        accessKeyId: "AKIAIOSFODNN7EXAMPLE",
        secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
        region: "us-east-1",
        service: "s3",
      },
      date: new Date("2013-05-24T00:00:00Z"),
      seconds: 86400,
    });
    assert.equal(
      url,
      "https://examplebucket.s3.amazonaws.com/test.txt?X-Amz-Algorithm=AWS4-HMAC-SHA256" +
        "&X-Amz-Credential=AKIAIOSFODNN7EXAMPLE%2F20130524%2Fus-east-1%2Fs3%2Faws4_request&X-Amz-Date=20130524T000000Z" +
        "&X-Amz-Expires=86400&X-Amz-SignedHeaders=host" +
        "&X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404",
    );
  });
});

const DUMP = "despejos/2099-01-02T060000Z-1.dump.age";
const streamed = (bytes: Uint8Array): StreamedBody => ({
  bytes: bytes.byteLength,
  sha256: sha256Hex(bytes),
  open: () => new Response(bytes.slice()).body as ReadableStream<Uint8Array>,
});

interface BackupSubject {
  store: BackupStore;
  place(path: string, bytes: Uint8Array, type: string): void;
  /** Opens a download address as a browser does, with no key. */
  open(url: string): Promise<Response>;
}

function backupContract(name: string, make: () => BackupSubject) {
  describe(`backup contract: ${name}`, () => {
    it("keeps streamed bytes signed by their hash, and never writes over a path in use", async () => {
      const { store } = make();
      const bytes = new TextEncoder().encode("age-encryption.org/v1 cifrado");
      assert.deepEqual(await store.writeStream(DUMP, streamed(bytes), "application/octet-stream"), { ok: true });
      assert.deepEqual(await store.info(DUMP), {
        ok: true,
        bytes: bytes.byteLength,
        contentType: "application/octet-stream",
      });
      assert.deepEqual(await store.writeStream(DUMP, streamed(bytes), "application/octet-stream"), {
        ok: false,
        code: "exists",
      });
      assert.deepEqual(await store.writeStream("../fora", streamed(bytes), "application/octet-stream"), {
        ok: false,
        code: "invalid_path",
      });
    });

    it("refuses bytes that are not the ones the hash says", async () => {
      const { store } = make();
      const bytes = new TextEncoder().encode("um");
      const body = { ...streamed(bytes), sha256: sha256Hex(new TextEncoder().encode("outro")) };
      const done = await store.writeStream(DUMP, body, "application/octet-stream");
      assert.equal(done.ok, false);
      assert.deepEqual(await store.info(DUMP), { ok: false, code: "not_found" });
    });

    it("lists a prefix in the order of its paths, after a path when asked, across pages", async () => {
      const { store, place } = make();
      for (const n of ["3", "1", "2", "4", "5"])
        place(`apagamentos/2099010${n}T000000Z-${n}.json`, PDF, "application/json");
      place("despejos/outro.dump.age", PDF, "application/octet-stream");
      const all = await store.list("apagamentos/");
      assert.ok(all.ok);
      assert.deepEqual(
        all.objects.map((o) => o.path),
        [1, 2, 3, 4, 5].map((n) => `apagamentos/2099010${n}T000000Z-${n}.json`),
      );
      assert.equal(all.objects[0]?.bytes, PDF.byteLength);
      const later = await store.list("apagamentos/", "apagamentos/20990103T000000Z");
      assert.ok(later.ok);
      assert.deepEqual(
        later.objects.map((o) => o.path),
        [3, 4, 5].map((n) => `apagamentos/2099010${n}T000000Z-${n}.json`),
      );
      assert.deepEqual(await store.list("nada/"), { ok: true, objects: [] });
    });

    it("reads an object as it comes, and what is not there is not_found", async () => {
      const { store, place } = make();
      place(DUMP, PDF, "application/octet-stream");
      const read = await store.readStream(DUMP);
      assert.ok(read.ok);
      assert.deepEqual([...new Uint8Array(await new Response(read.stream).arrayBuffer())], [...PDF]);
      assert.deepEqual(await store.readStream(OTHER), { ok: false, code: "not_found" });
    });

    it("signs an address that opens a copy with no key, under the name given", async () => {
      const { store, place, open } = make();
      place(DUMP, PDF, "application/octet-stream");
      const signed = await store.signDownload(DUMP, 3600, "copia-2099-01-02-0300.dump.age");
      assert.ok(signed.ok);
      const opened = await open(signed.url);
      assert.equal(opened.status, 200);
      assert.deepEqual([...new Uint8Array(await opened.arrayBuffer())], [...PDF]);
      assert.match(opened.headers.get("content-disposition") ?? "", /copia-2099-01-02-0300\.dump\.age/u);
    });
  });
}

backupContract("the store in memory", () => {
  const store = new FakeObjectStore({ bucket: "copias" });
  return {
    store,
    place: (path, bytes, type) => store.place(path, bytes, type),
    open: (url) => store.fetch(url),
  };
});

backupContract("an S3 endpoint", () => {
  const server = s3Server("copias");
  const store = new S3BackupStore({
    endpoint: S3_ENDPOINT,
    region: S3_KEYS.region,
    accessKeyId: S3_KEYS.accessKeyId,
    secretAccessKey: S3_KEYS.secretAccessKey,
    bucket: "copias",
    fetch: server.fetchImpl,
    pageSize: 2,
  });
  return {
    store,
    place: (path, bytes, type) => server.objects.set(path, { bytes, type }),
    open: (url) => server.fetchImpl(url),
  };
});

describe("the S3 bucket outside the vendor", () => {
  it("reads a ListObjectsV2 answer: its keys, sizes and the next page", () => {
    const text =
      '<?xml version="1.0" encoding="UTF-8"?><ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">' +
      "<Name>copias</Name><Prefix>apagamentos/</Prefix><KeyCount>2</KeyCount><MaxKeys>2</MaxKeys>" +
      "<IsTruncated>true</IsTruncated><Contents><Key>apagamentos/a&amp;b.json</Key>" +
      '<LastModified>2099-01-01T00:00:00.000Z</LastModified><ETag>"x"</ETag><Size>12</Size>' +
      "<StorageClass>STANDARD</StorageClass></Contents><Contents><Key>apagamentos/c.json</Key><Size>0</Size></Contents>" +
      "<NextContinuationToken>1ueGcxLPRx1Tr/XYExHnhbYLgveDs2J/wm36Hy4vbOwM=</NextContinuationToken></ListBucketResult>";
    assert.deepEqual(parseListing(text), {
      objects: [
        { path: "apagamentos/a&b.json", bytes: 12 },
        { path: "apagamentos/c.json", bytes: 0 },
      ],
      next: "1ueGcxLPRx1Tr/XYExHnhbYLgveDs2J/wm36Hy4vbOwM=",
    });
    assert.equal(parseListing("<ListBucketResult><IsTruncated>false</IsTruncated></ListBucketResult>").next, null);
  });

  it("a wrong key is refused when it lists, never read as an empty bucket", async () => {
    const server = s3Server("copias");
    const store = new S3BackupStore({
      endpoint: S3_ENDPOINT,
      region: S3_KEYS.region,
      accessKeyId: S3_KEYS.accessKeyId,
      secretAccessKey: "outro",
      bucket: "copias",
      fetch: server.fetchImpl,
    });
    assert.deepEqual(await store.list("despejos/"), { ok: false, code: "refused" });
  });
});
