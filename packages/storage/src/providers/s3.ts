import { codeOfAnswer, NO_ANSWER } from "@onejur/storage/answers";
import { amzDate, authorization, EMPTY_SHA256, encodeRfc3986, presign, sha256Hex } from "@onejur/storage/sigv4";
import {
  validPath,
  type BackupStore,
  type ListedObject,
  type ObjectInfo,
  type ObjectReader,
  type StoreCode,
  type StoreResult,
  type StreamedBody,
} from "@onejur/storage/types";

export interface S3ReaderOptions {
  /** The S3 endpoint, path-style: for Supabase, `https://<ref>.storage.supabase.co/storage/v1/s3`. */
  endpoint: string;
  /** The region the endpoint signs with (the project's: sa-east-1 in São Paulo). */
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
  /** The clock, for the test's fixed instants. */
  now?: () => Date;
}

/**
 * The code of an S3 answer: the XML `<Code>` first (NoSuchBucket, a wrong key or a bad signature are `refused`, never a
 * missing object), Supabase's JSON when that is what came, the status last.
 */
export function codeOfS3(status: number, text: string): StoreCode {
  const code = /<Code>([^<]{1,64})<\/Code>/u.exec(text)?.[1] ?? "";
  if (code === "NoSuchKey") return "not_found";
  if (
    [
      "NoSuchBucket",
      "AccessDenied",
      "InvalidAccessKeyId",
      "SignatureDoesNotMatch",
      "RequestTimeTooSkewed",
      "InvalidRequest",
    ].includes(code)
  )
    return "refused";
  if (["SlowDown", "InternalError", "ServiceUnavailable"].includes(code)) return "unavailable";
  if (!code && text.trim().startsWith("{")) {
    try {
      return codeOfAnswer(status, JSON.parse(text));
    } catch {
      // Not JSON after all: the status says it.
    }
  }
  if (status >= 500 || status === 429) return "unavailable";
  if (status === 404) return "not_found";
  return "refused";
}

const encodePath = (path: string): string => path.split("/").map(encodeRfc3986).join("/");

/**
 * Reads, writes and removes objects over the S3 protocol with a key that reaches Storage alone (Supabase's S3 access
 * key), so the worker never holds the project's secret key. HeadObject, GetObject, PutObject and DeleteObject,
 * path-style, signed by SigV4 with no SDK; the body of a PutObject is signed by its own SHA-256.
 */
export class S3ObjectReader implements ObjectReader {
  readonly bucket: string;
  protected readonly endpoint: string;
  protected readonly keys: { accessKeyId: string; secretAccessKey: string; region: string; service: string };
  protected readonly fetchImpl: typeof fetch;
  protected readonly timeoutMs: number;
  protected readonly now: () => Date;

  constructor(options: S3ReaderOptions) {
    this.bucket = options.bucket;
    this.endpoint = options.endpoint.replace(/\/+$/u, "");
    this.keys = {
      accessKeyId: options.accessKeyId,
      secretAccessKey: options.secretAccessKey,
      region: options.region,
      service: "s3",
    };
    this.fetchImpl = options.fetch ?? fetch;
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.now = options.now ?? (() => new Date());
  }

  /** The object's address, path-style; an empty path is the bucket itself (HeadBucket, ListObjectsV2). */
  protected address(path: string, query: Record<string, string> = {}): URL {
    const url = new URL(`${this.endpoint}/${encodeRfc3986(this.bucket)}${path ? `/${encodePath(path)}` : ""}`);
    for (const [name, value] of Object.entries(query)) url.searchParams.set(name, value);
    return url;
  }

  protected async call(
    method: "HEAD" | "GET" | "PUT" | "DELETE",
    path: string,
    extra: Record<string, string>,
    signal: AbortSignal | undefined,
    timeoutMs = this.timeoutMs,
    body?: Uint8Array | StreamedBody,
    query: Record<string, string> = {},
  ): Promise<Response | null> {
    const url = this.address(path, query);
    const streamed = body !== undefined && !(body instanceof Uint8Array);
    const payloadHash = body === undefined ? EMPTY_SHA256 : streamed ? body.sha256 : sha256Hex(body);
    const headers: Record<string, string> = {
      host: url.host,
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amzDate(this.now()),
      ...(streamed ? { "content-length": String(body.bytes) } : {}),
      ...extra,
    };
    const signed = authorization({ method, url, headers, payloadHash, keys: this.keys });
    // fetch writes the host itself, the same as url.host.
    const { host: _host, ...sent } = headers;
    try {
      return await this.fetchImpl(url, {
        method,
        headers: { ...sent, authorization: signed },
        body: (streamed ? body.open() : body) as RequestInit["body"],
        // A stream is sent as it is read (Node's fetch asks it to be said).
        ...(streamed ? { duplex: "half" } : {}),
        signal: AbortSignal.any([AbortSignal.timeout(timeoutMs), ...(signal ? [signal] : [])]),
      } as RequestInit);
    } catch {
      return null;
    }
  }

  protected async failure(response: Response | null): Promise<{ ok: false; code: StoreCode }> {
    if (!response) return { ok: false, code: NO_ANSWER };
    const text = await response.text().catch(() => "");
    return { ok: false, code: codeOfS3(response.status, text) };
  }

  /**
   * A HEAD answers a missing object and a missing bucket alike, 404 with no body: the error's code is asked of a GET
   * of one byte. Supabase answers that GET NoSuchKey in a missing bucket too (recorded on 2026-12-10), so a missing
   * object is believed only once HeadBucket found the bucket: a wrong bucket is never taken for a missing file.
   */
  private async whyMissing(path: string, signal?: AbortSignal): Promise<{ ok: false; code: StoreCode }> {
    const probe = await this.call("GET", path, { range: "bytes=0-0" }, signal);
    if (probe?.ok) {
      await probe.body?.cancel().catch(() => {});
      return { ok: false, code: NO_ANSWER };
    }
    const why = await this.failure(probe);
    if (why.code !== "not_found") return why;
    const bucket = await this.bucketThere(signal);
    return bucket === true ? why : { ok: false, code: bucket === false ? "refused" : bucket };
  }

  private bucketSeen = false;

  /** HeadBucket: true when the bucket answers 200 (remembered by this reader), false when 404, else the failure. */
  private async bucketThere(signal?: AbortSignal): Promise<boolean | StoreCode> {
    if (this.bucketSeen) return true;
    const response = await this.call("HEAD", "", {}, signal);
    if (response?.ok) {
      this.bucketSeen = true;
      return true;
    }
    if (response?.status === 404) return false;
    return (await this.failure(response)).code;
  }

  async info(path: string, signal?: AbortSignal): Promise<StoreResult<ObjectInfo>> {
    if (!validPath(path)) return { ok: false, code: "invalid_path" };
    const response = await this.call("HEAD", path, {}, signal);
    if (response?.ok) {
      const length = Number(response.headers.get("content-length"));
      if (!Number.isFinite(length) || length < 0) return { ok: false, code: NO_ANSWER };
      return { ok: true, bytes: length, contentType: response.headers.get("content-type") };
    }
    if (response?.status === 404) return this.whyMissing(path, signal);
    return this.failure(response);
  }

  async read(path: string, signal?: AbortSignal): Promise<StoreResult<{ bytes: Uint8Array }>> {
    if (!validPath(path)) return { ok: false, code: "invalid_path" };
    const response = await this.call("GET", path, {}, signal, this.timeoutMs * 4);
    if (!response?.ok) return this.failure(response);
    try {
      return { ok: true, bytes: new Uint8Array(await response.arrayBuffer()) };
    } catch {
      // The connection fell while the bytes came.
      return { ok: false, code: NO_ANSWER };
    }
  }

  /** A PutObject replaces what is there: the HEAD before it says a path in use, and nothing is written over it. */
  async write(path: string, bytes: Uint8Array, contentType: string, signal?: AbortSignal): Promise<StoreResult> {
    if (!validPath(path)) return { ok: false, code: "invalid_path" };
    const there = await this.info(path, signal);
    if (there.ok) return { ok: false, code: "exists" };
    if (there.code !== "not_found") return there;
    const response = await this.call("PUT", path, { "content-type": contentType }, signal, this.timeoutMs * 4, bytes);
    if (!response?.ok) return this.failure(response);
    await response.body?.cancel().catch(() => {});
    return { ok: true };
  }

  async remove(paths: readonly string[], signal?: AbortSignal): Promise<StoreResult<{ removed: string[] }>> {
    if (!paths.every(validPath)) return { ok: false, code: "invalid_path" };
    const removed: string[] = [];
    for (const path of paths) {
      // A delete answers 204 whether or not there was an object: the HEAD says which paths had one.
      const there = await this.info(path, signal);
      if (!there.ok && there.code === "not_found") continue;
      if (!there.ok) return there;
      const response = await this.call("DELETE", path, {}, signal);
      if (!response?.ok) return this.failure(response);
      removed.push(path);
    }
    return { ok: true, removed };
  }
}

export interface S3BackupOptions extends S3ReaderOptions {
  /** How many keys a page of a listing asks for (S3's own limit is 1,000). */
  pageSize?: number;
}

const xmlText = (value: string): string =>
  value
    .replace(/&lt;/gu, "<")
    .replace(/&gt;/gu, ">")
    .replace(/&quot;/gu, '"')
    .replace(/&apos;/gu, "'")
    .replace(/&amp;/gu, "&");

/** The objects and the next page of a ListObjectsV2 answer. */
export function parseListing(text: string): { objects: ListedObject[]; next: string | null } {
  const objects: ListedObject[] = [];
  for (const [, block] of text.matchAll(/<Contents>([\s\S]*?)<\/Contents>/gu)) {
    const key = /<Key>([\s\S]*?)<\/Key>/u.exec(block ?? "")?.[1];
    const size = Number(/<Size>(\d+)<\/Size>/u.exec(block ?? "")?.[1]);
    if (key !== undefined && Number.isFinite(size)) objects.push({ path: xmlText(key), bytes: size });
  }
  const truncated = /<IsTruncated>true<\/IsTruncated>/u.test(text);
  const next = /<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/u.exec(text)?.[1];
  return { objects, next: truncated && next ? xmlText(next) : null };
}

/**
 * The bucket outside the vendor over the S3 protocol (docs/PLANO.md 4.8): what S3ObjectReader does, and a PutObject of a
 * stream signed by its known hash (a dump too large to hold in memory), ListObjectsV2 read page by page, a GetObject
 * read as it comes, and the presigned GetObject that opens a copy for an hour with no key. Any S3 endpoint but
 * Cloudflare's (D46); one PutObject carries up to 5 GB.
 */
export class S3BackupStore extends S3ObjectReader implements BackupStore {
  private readonly pageSize: number;

  constructor(options: S3BackupOptions) {
    super(options);
    this.pageSize = Math.min(Math.max(options.pageSize ?? 1000, 1), 1000);
  }

  /** A PutObject replaces what is there: the HEAD before it says a path in use, and nothing is written over it. */
  async writeStream(path: string, body: StreamedBody, contentType: string, signal?: AbortSignal): Promise<StoreResult> {
    if (!validPath(path)) return { ok: false, code: "invalid_path" };
    if (!/^[0-9a-f]{64}$/u.test(body.sha256) || !Number.isSafeInteger(body.bytes) || body.bytes < 0)
      return { ok: false, code: "refused" };
    const there = await this.info(path, signal);
    if (there.ok) return { ok: false, code: "exists" };
    if (there.code !== "not_found") return there;
    // A long send: an hour at most, the copies' lease.
    const response = await this.call("PUT", path, { "content-type": contentType }, signal, 3_600_000, body);
    if (!response?.ok) return this.failure(response);
    await response.body?.cancel().catch(() => {});
    return { ok: true };
  }

  async list(prefix: string, after?: string, signal?: AbortSignal): Promise<StoreResult<{ objects: ListedObject[] }>> {
    const objects: ListedObject[] = [];
    let token: string | null = null;
    do {
      const query: Record<string, string> = { "list-type": "2", prefix, "max-keys": String(this.pageSize) };
      if (token) query["continuation-token"] = token;
      else if (after) query["start-after"] = after;
      const response = await this.call("GET", "", {}, signal, this.timeoutMs, undefined, query);
      if (!response?.ok) return this.failure(response);
      let text: string;
      try {
        text = await response.text();
      } catch {
        return { ok: false, code: "unavailable" };
      }
      const page = parseListing(text);
      objects.push(...page.objects);
      token = page.next;
    } while (token);
    return { ok: true, objects };
  }

  async readStream(path: string, signal?: AbortSignal): Promise<StoreResult<{ stream: ReadableStream<Uint8Array> }>> {
    if (!validPath(path)) return { ok: false, code: "invalid_path" };
    const response = await this.call("GET", path, {}, signal, 3_600_000);
    if (!response?.ok || !response.body) return this.failure(response);
    return { ok: true, stream: response.body };
  }

  /** Signed here, with no call: the address S3 checks when it is opened. */
  async signDownload(path: string, seconds: number, downloadName?: string): Promise<StoreResult<{ url: string }>> {
    if (!validPath(path)) return { ok: false, code: "invalid_path" };
    const query: Record<string, string> = downloadName
      ? { "response-content-disposition": `attachment; filename="${downloadName.replace(/[^A-Za-z0-9._-]/gu, "_")}"` }
      : {};
    const url = presign({
      method: "GET",
      url: this.address(path, query),
      keys: this.keys,
      date: this.now(),
      seconds: Math.min(Math.max(Math.floor(seconds), 1), 7 * 24 * 3600),
    });
    return { ok: true, url };
  }
}
