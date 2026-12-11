import { codeOfAnswer, NO_ANSWER } from "@onejur/storage/answers";
import { amzDate, authorization, EMPTY_SHA256, encodeRfc3986, sha256Hex } from "@onejur/storage/sigv4";
import { validPath, type ObjectInfo, type ObjectReader, type StoreCode, type StoreResult } from "@onejur/storage/types";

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
  private readonly endpoint: string;
  private readonly keys: { accessKeyId: string; secretAccessKey: string; region: string; service: string };
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;
  private readonly now: () => Date;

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

  private async call(
    method: "HEAD" | "GET" | "PUT" | "DELETE",
    path: string,
    extra: Record<string, string>,
    signal: AbortSignal | undefined,
    timeoutMs = this.timeoutMs,
    body?: Uint8Array,
  ): Promise<Response | null> {
    // An empty path is the bucket itself (HeadBucket).
    const url = new URL(`${this.endpoint}/${encodeRfc3986(this.bucket)}${path ? `/${encodePath(path)}` : ""}`);
    const payloadHash = body ? sha256Hex(body) : EMPTY_SHA256;
    const headers: Record<string, string> = {
      host: url.host,
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amzDate(this.now()),
      ...extra,
    };
    const signed = authorization({ method, url, headers, payloadHash, keys: this.keys });
    // fetch writes the host itself, the same as url.host.
    const { host: _host, ...sent } = headers;
    try {
      return await this.fetchImpl(url, {
        method,
        headers: { ...sent, authorization: signed },
        body: body as RequestInit["body"],
        signal: AbortSignal.any([AbortSignal.timeout(timeoutMs), ...(signal ? [signal] : [])]),
      });
    } catch {
      return null;
    }
  }

  private async failure(response: Response | null): Promise<{ ok: false; code: StoreCode }> {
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
