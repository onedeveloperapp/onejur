import { codeOfAnswer, NO_ANSWER } from "@onejur/storage/answers";
import { validPath, type ObjectInfo, type ObjectStore, type StoreResult } from "@onejur/storage/types";

export interface SupabaseStoreOptions {
  /** The project's address (`SUPABASE_URL`). */
  url: string;
  /** The project's secret key (`SUPABASE_SECRET_KEY`): sent only in the `apikey` header (measure 18). */
  secretKey: string;
  bucket: string;
  fetch?: typeof fetch;
  /** Every call but `read` gives up after this; `read` after four times as long. */
  timeoutMs?: number;
}

const encodePath = (path: string): string => path.split("/").map(encodeURIComponent).join("/");

/**
 * Supabase Storage over its REST API (read and measured on 2026-12-09, measure 18 in docs/medidas-f0.md), with no
 * library: the key goes in `apikey`, an answer's code is read from its body, and every signed address the API gives
 * is relative to `/storage/v1`.
 */
export class SupabaseObjectStore implements ObjectStore {
  readonly bucket: string;
  private readonly base: string;
  private readonly secretKey: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(options: SupabaseStoreOptions) {
    this.bucket = options.bucket;
    this.base = `${options.url.replace(/\/+$/u, "")}/storage/v1`;
    this.secretKey = options.secretKey;
    this.fetchImpl = options.fetch ?? fetch;
    this.timeoutMs = options.timeoutMs ?? 15_000;
  }

  private async call(
    method: string,
    route: string,
    body: unknown,
    signal: AbortSignal | undefined,
    timeoutMs = this.timeoutMs,
  ): Promise<{ ok: true; response: Response } | { ok: false; code: ReturnType<typeof codeOfAnswer> }> {
    const signals = [AbortSignal.timeout(timeoutMs), ...(signal ? [signal] : [])];
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.base}${route}`, {
        method,
        headers: {
          apikey: this.secretKey,
          ...(body === undefined ? {} : { "content-type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.any(signals),
      });
    } catch {
      return { ok: false, code: NO_ANSWER };
    }
    if (response.ok) return { ok: true, response };
    const answer = await response.json().catch(() => null);
    return { ok: false, code: codeOfAnswer(response.status, answer) };
  }

  private object(path: string): string {
    return `${encodeURIComponent(this.bucket)}/${encodePath(path)}`;
  }

  async signUpload(path: string, signal?: AbortSignal): Promise<StoreResult<{ url: string }>> {
    if (!validPath(path)) return { ok: false, code: "invalid_path" };
    const answer = await this.call("POST", `/object/upload/sign/${this.object(path)}`, {}, signal);
    if (!answer.ok) return answer;
    const body = (await answer.response.json().catch(() => null)) as { url?: unknown } | null;
    if (typeof body?.url !== "string" || !body.url.startsWith("/")) return { ok: false, code: "unavailable" };
    return { ok: true, url: `${this.base}${body.url}` };
  }

  async signDownload(
    path: string,
    seconds: number,
    downloadName?: string,
    signal?: AbortSignal,
  ): Promise<StoreResult<{ url: string }>> {
    if (!validPath(path)) return { ok: false, code: "invalid_path" };
    const expiresIn = Math.max(1, Math.floor(seconds));
    const answer = await this.call("POST", `/object/sign/${this.object(path)}`, { expiresIn }, signal);
    if (!answer.ok) return answer;
    const body = (await answer.response.json().catch(() => null)) as { signedURL?: unknown } | null;
    if (typeof body?.signedURL !== "string" || !body.signedURL.startsWith("/"))
      return { ok: false, code: "unavailable" };
    // The name the browser saves it under (measured: `content-disposition: attachment; filename=...`).
    const named = downloadName ? `&download=${encodeURIComponent(downloadName)}` : "";
    return { ok: true, url: `${this.base}${body.signedURL}${named}` };
  }

  async info(path: string, signal?: AbortSignal): Promise<StoreResult<ObjectInfo>> {
    if (!validPath(path)) return { ok: false, code: "invalid_path" };
    const answer = await this.call("GET", `/object/info/${this.object(path)}`, undefined, signal);
    if (!answer.ok) return answer;
    const body = (await answer.response.json().catch(() => null)) as {
      size?: unknown;
      content_type?: unknown;
    } | null;
    if (typeof body?.size !== "number") return { ok: false, code: "unavailable" };
    return {
      ok: true,
      bytes: body.size,
      contentType: typeof body.content_type === "string" ? body.content_type : null,
    };
  }

  async read(path: string, signal?: AbortSignal): Promise<StoreResult<{ bytes: Uint8Array }>> {
    if (!validPath(path)) return { ok: false, code: "invalid_path" };
    const answer = await this.call("GET", `/object/${this.object(path)}`, undefined, signal, this.timeoutMs * 4);
    if (!answer.ok) return answer;
    try {
      return { ok: true, bytes: new Uint8Array(await answer.response.arrayBuffer()) };
    } catch {
      // The connection fell while the bytes came.
      return { ok: false, code: NO_ANSWER };
    }
  }

  /** The upload of bytes with the key (POST /object/{bucket}/{path}, x-upsert false): a path in use is `exists`. */
  async write(path: string, bytes: Uint8Array, contentType: string, signal?: AbortSignal): Promise<StoreResult> {
    if (!validPath(path)) return { ok: false, code: "invalid_path" };
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.base}/object/${this.object(path)}`, {
        method: "POST",
        headers: { apikey: this.secretKey, "content-type": contentType, "x-upsert": "false" },
        body: bytes as RequestInit["body"],
        signal: AbortSignal.any([AbortSignal.timeout(this.timeoutMs * 4), ...(signal ? [signal] : [])]),
      });
    } catch {
      return { ok: false, code: NO_ANSWER };
    }
    if (response.ok) {
      await response.body?.cancel().catch(() => {});
      return { ok: true };
    }
    const answer = await response.json().catch(() => null);
    return { ok: false, code: codeOfAnswer(response.status, answer) };
  }

  async remove(paths: readonly string[], signal?: AbortSignal): Promise<StoreResult<{ removed: string[] }>> {
    if (paths.length === 0) return { ok: true, removed: [] };
    if (!paths.every(validPath)) return { ok: false, code: "invalid_path" };
    const answer = await this.call("DELETE", `/object/${encodeURIComponent(this.bucket)}`, { prefixes: paths }, signal);
    if (!answer.ok) return answer;
    const body = (await answer.response.json().catch(() => null)) as { name?: unknown }[] | null;
    if (!Array.isArray(body)) return { ok: false, code: "unavailable" };
    const asked = new Set(paths);
    return {
      ok: true,
      removed: body
        .map((row) => row?.name)
        .filter((name): name is string => typeof name === "string" && asked.has(name)),
    };
  }
}
