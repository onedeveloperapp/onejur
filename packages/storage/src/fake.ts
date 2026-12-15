import {
  UPLOAD_ADDRESS_SECONDS,
  validPath,
  type BackupStore,
  type ListedObject,
  type ObjectInfo,
  type ObjectStore,
  type StoreCode,
  type StoreResult,
  type StreamedBody,
} from "@onejur/storage/types";

export interface FakeStoreOptions {
  bucket?: string;
  /** The bucket's limit: a PUT of more bytes is `too_large`. */
  maxBytes?: number;
  /** The clock, in milliseconds, so a test can let an address expire. */
  now?: () => number;
}

interface Stored {
  bytes: Uint8Array;
  contentType: string | null;
}

interface Signed {
  path: string;
  expiresAt: number;
  kind: "upload" | "download";
  downloadName?: string;
}

const ORIGIN = "https://storage.fake.invalid";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** The answer Supabase gives for each code, in its shape (measure 18), so `putSigned` reads the fake as the real one. */
const ANSWERS: Record<StoreCode, { statusCode: string; code: string; message: string }> = {
  not_found: { statusCode: "404", code: "NoSuchKey", message: "Object not found" },
  exists: { statusCode: "409", code: "KeyAlreadyExists", message: "The resource already exists" },
  too_large: { statusCode: "413", code: "EntityTooLarge", message: "The object exceeded the maximum allowed size" },
  expired: { statusCode: "400", code: "InvalidJWT", message: '"exp" claim timestamp check failed' },
  invalid_path: { statusCode: "400", code: "InvalidKey", message: "Invalid key" },
  refused: { statusCode: "400", code: "InvalidSignature", message: "Invalid signature" },
  unavailable: { statusCode: "500", code: "InternalError", message: "Internal Server Error" },
};

/**
 * A bucket in memory that keeps the contract of `ObjectStore`, with the addresses the browser uses: its `fetch` takes
 * the PUT of a signed upload address and the GET of a signed download address, as the provider does; and the contract of
 * `BackupStore`, the bucket outside the vendor. Deterministic; `script` makes the next calls fail with the given codes.
 */
export class FakeObjectStore implements ObjectStore, BackupStore {
  readonly bucket: string;
  readonly objects = new Map<string, Stored>();
  private readonly maxBytes: number;
  private readonly now: () => number;
  private readonly addresses = new Map<string, Signed>();
  private readonly failures: StoreCode[] = [];
  private tokens = 0;

  constructor(options: FakeStoreOptions = {}) {
    this.bucket = options.bucket ?? "firm-files";
    this.maxBytes = options.maxBytes ?? 50 * 1024 * 1024;
    this.now = options.now ?? Date.now;
  }

  /** The next calls of the store (not the browser's PUT) fail with these codes, in order. */
  script(...codes: StoreCode[]): void {
    this.failures.push(...codes);
  }

  /** Puts an object as if the browser had sent it, for a test that starts from a stored file. */
  place(path: string, bytes: Uint8Array, contentType: string | null = null): void {
    this.objects.set(path, { bytes, contentType });
  }

  private failure(): { ok: false; code: StoreCode } | null {
    const code = this.failures.shift();
    return code ? { ok: false, code } : null;
  }

  private sign(signed: Signed): string {
    this.tokens += 1;
    const token = `t${this.tokens}`;
    this.addresses.set(token, signed);
    const route = signed.kind === "upload" ? "upload" : "object";
    const named = signed.downloadName ? `&download=${encodeURIComponent(signed.downloadName)}` : "";
    return `${ORIGIN}/${route}/${this.bucket}/${signed.path}?token=${token}${named}`;
  }

  async signUpload(path: string): Promise<StoreResult<{ url: string }>> {
    if (!validPath(path)) return { ok: false, code: "invalid_path" };
    const failed = this.failure();
    if (failed) return failed;
    // Measured: signing a path that already holds an object answers KeyAlreadyExists.
    if (this.objects.has(path)) return { ok: false, code: "exists" };
    return {
      ok: true,
      url: this.sign({ path, kind: "upload", expiresAt: this.now() + UPLOAD_ADDRESS_SECONDS * 1000 }),
    };
  }

  async signDownload(path: string, seconds: number, downloadName?: string): Promise<StoreResult<{ url: string }>> {
    if (!validPath(path)) return { ok: false, code: "invalid_path" };
    const failed = this.failure();
    if (failed) return failed;
    if (!this.objects.has(path)) return { ok: false, code: "not_found" };
    const expiresAt = this.now() + Math.max(1, Math.floor(seconds)) * 1000;
    return { ok: true, url: this.sign({ path, kind: "download", expiresAt, downloadName }) };
  }

  async info(path: string): Promise<StoreResult<ObjectInfo>> {
    if (!validPath(path)) return { ok: false, code: "invalid_path" };
    const failed = this.failure();
    if (failed) return failed;
    const stored = this.objects.get(path);
    if (!stored) return { ok: false, code: "not_found" };
    return { ok: true, bytes: stored.bytes.byteLength, contentType: stored.contentType };
  }

  async read(path: string): Promise<StoreResult<{ bytes: Uint8Array }>> {
    if (!validPath(path)) return { ok: false, code: "invalid_path" };
    const failed = this.failure();
    if (failed) return failed;
    const stored = this.objects.get(path);
    if (!stored) return { ok: false, code: "not_found" };
    return { ok: true, bytes: stored.bytes.slice() };
  }

  async write(path: string, bytes: Uint8Array, contentType: string): Promise<StoreResult> {
    if (!validPath(path)) return { ok: false, code: "invalid_path" };
    const failed = this.failure();
    if (failed) return failed;
    if (this.objects.has(path)) return { ok: false, code: "exists" };
    if (bytes.byteLength > this.maxBytes) return { ok: false, code: "too_large" };
    this.objects.set(path, { bytes: bytes.slice(), contentType });
    return { ok: true };
  }

  async writeStream(path: string, body: StreamedBody, contentType: string): Promise<StoreResult> {
    if (!validPath(path)) return { ok: false, code: "invalid_path" };
    const failed = this.failure();
    if (failed) return failed;
    if (this.objects.has(path)) return { ok: false, code: "exists" };
    const bytes = new Uint8Array(await new Response(body.open()).arrayBuffer());
    // The provider checks the body against the hash and the size it was signed with.
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    const hex = [...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    if (bytes.byteLength !== body.bytes || hex !== body.sha256) return { ok: false, code: "refused" };
    if (bytes.byteLength > this.maxBytes) return { ok: false, code: "too_large" };
    this.objects.set(path, { bytes, contentType });
    return { ok: true };
  }

  async list(prefix: string, after?: string): Promise<StoreResult<{ objects: ListedObject[] }>> {
    const failed = this.failure();
    if (failed) return failed;
    const objects = [...this.objects.entries()]
      .filter(([path]) => path.startsWith(prefix) && (after === undefined || path > after))
      .map(([path, stored]) => ({ path, bytes: stored.bytes.byteLength }))
      .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    return { ok: true, objects };
  }

  async readStream(path: string): Promise<StoreResult<{ stream: ReadableStream<Uint8Array> }>> {
    const read = await this.read(path);
    if (!read.ok) return read;
    const bytes = read.bytes;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes);
        controller.close();
      },
    });
    return { ok: true, stream };
  }

  async remove(paths: readonly string[]): Promise<StoreResult<{ removed: string[] }>> {
    if (paths.length === 0) return { ok: true, removed: [] };
    if (!paths.every(validPath)) return { ok: false, code: "invalid_path" };
    const failed = this.failure();
    if (failed) return failed;
    const removed = paths.filter((path) => this.objects.delete(path));
    return { ok: true, removed };
  }

  /** The provider's side of the signed addresses: the browser's PUT, and the GET of a download. */
  readonly fetch = (async (input: Parameters<typeof fetch>[0], init?: RequestInit): Promise<Response> => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    const fail = (code: StoreCode) => json(400, { ...ANSWERS[code], error: ANSWERS[code].code });
    const signed = this.addresses.get(url.searchParams.get("token") ?? "");
    const match = /^\/(upload|object)\/([^/]+)\/(.+)$/u.exec(url.pathname);
    if (url.origin !== ORIGIN || !match || match[2] !== this.bucket) return fail("not_found");
    const path = decodeURIComponent(match[3] ?? "");
    if (!signed || signed.path !== path || signed.kind !== (match[1] === "upload" ? "upload" : "download"))
      return fail("refused");
    if (this.now() > signed.expiresAt) return fail("expired");
    const method = (init?.method ?? "GET").toUpperCase();
    if (signed.kind === "upload") {
      if (method !== "PUT") return fail("refused");
      if (this.objects.has(path)) return fail("exists");
      const bytes = new Uint8Array(await new Response(init?.body ?? null).arrayBuffer());
      if (bytes.byteLength > this.maxBytes) return fail("too_large");
      const headers = new Headers(init?.headers);
      this.objects.set(path, { bytes, contentType: headers.get("content-type") });
      return json(200, { Key: `${this.bucket}/${path}`, version: `v${this.tokens}` });
    }
    const stored = this.objects.get(path);
    if (!stored) return fail("not_found");
    const name = signed.downloadName;
    return new Response(stored.bytes.slice(), {
      status: 200,
      headers: {
        "content-type": stored.contentType ?? "application/octet-stream",
        ...(name ? { "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}` } : {}),
      },
    });
  }) as typeof fetch;
}
