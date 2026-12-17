import { constants, createGunzip } from "node:zlib";

import {
  FETCH_LIMITS,
  type FetchError,
  type FetchOptions,
  type FetchedPage,
  type RedirectHop,
} from "@onejur/presence/types";

/**
 * How one address is read, whatever answers it: the network (the real
 * fetcher) or a map in memory (the fake). Both run this same loop, so the
 * contract they share is the one written here: redirects followed by hand,
 * each hop checked by `guard` before it is asked, at most five, a loop told
 * apart, one deadline for the whole chain, the body cut at its byte limit and
 * decoded by its charset. It never throws for a site problem.
 */

export const DEFAULT_ACCEPT = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";

const REDIRECT = new Set([301, 302, 303, 307, 308]);

export type Transport = {
  /** Null when the hop may be read; the reason otherwise. */
  guard(url: URL): Promise<FetchError | null>;
  /** One GET that never follows a redirect. Throws on a network failure, with node's code on the error or its cause. */
  send(url: URL, init: { accept: string; signal: AbortSignal }): Promise<Response>;
  /** The deadline of the whole chain. Default `FETCH_LIMITS.timeoutMs`. */
  timeoutMs?: number;
};

const MESSAGES = {
  timeout: "não respondeu a tempo",
  dns: "o domínio não foi encontrado",
  refused: "o servidor recusou a conexão",
  tls: "o certificado de segurança não confere",
  network: "a conexão caiu no meio",
  blocked_address: "o endereço leva a uma rede interna, que a conferência não abre",
};

function codeOf(error: unknown): string {
  const own = (error as { code?: unknown })?.code;
  const cause = (error as { cause?: { code?: unknown } })?.cause?.code;
  return String(cause ?? own ?? "");
}

/** A network failure in plain words. The address never goes in; node's code may, when it says something (a certificate). */
export function errorOf(error: unknown, timedOut: boolean): FetchError {
  const name = (error as { name?: unknown })?.name;
  if (timedOut || name === "AbortError" || name === "TimeoutError")
    return { code: "timeout", message: MESSAGES.timeout };
  const code = codeOf(error);
  if (code === "E_BLOCKED_ADDRESS") return { code: "blocked_address", message: MESSAGES.blocked_address };
  if (/ENOTFOUND|EAI_AGAIN|EAI_NONAME|ENODATA/.test(code)) return { code: "dns", message: MESSAGES.dns };
  if (/ECONNREFUSED/.test(code)) return { code: "refused", message: MESSAGES.refused };
  if (/CERT|SSL|TLS|SELF_SIGNED|ALTNAME|UNABLE_TO_VERIFY|EPROTO/.test(code)) {
    return { code: "tls", message: /^[A-Z_]+$/.test(code) ? `${MESSAGES.tls} (${code})` : MESSAGES.tls };
  }
  if (/UND_ERR_CONNECT_TIMEOUT|ETIMEDOUT/.test(code)) return { code: "timeout", message: MESSAGES.timeout };
  return { code: "network", message: MESSAGES.network };
}

function charsetOf(contentType: string | null, head: string): string {
  const declared = /charset\s*=\s*["']?([\w.:-]+)/i.exec(contentType ?? "")?.[1];
  if (declared) return declared.toLowerCase();
  const meta = /<meta[^>]+charset\s*=\s*["']?([\w.:-]+)/i.exec(head);
  return meta ? meta[1]!.toLowerCase() : "utf-8";
}

/** Bytes as text, by the charset the header or the page declares; UTF-8 when it names none or one unknown. */
export function decodeBody(bytes: Uint8Array, contentType: string | null): string {
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 2048));
  const label = charsetOf(contentType, head);
  try {
    return new TextDecoder(label, { fatal: false }).decode(bytes);
  } catch {
    return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  }
}

async function readCapped(response: Response, maxBytes: number): Promise<{ bytes: Uint8Array; truncated: boolean }> {
  if (!response.body) return { bytes: new Uint8Array(0), truncated: false };
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let truncated = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.byteLength;
    if (total > maxBytes) {
      truncated = true;
      await reader.cancel().catch(() => {});
      break;
    }
  }
  return { bytes: joined(chunks, Math.min(total, maxBytes)), truncated };
}

/** The first `length` bytes of the chunks, in one array. */
function joined(chunks: Uint8Array[], length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    const room = length - offset;
    if (room <= 0) break;
    const piece = chunk.byteLength > room ? chunk.subarray(0, room) : chunk;
    bytes.set(piece, offset);
    offset += piece.byteLength;
  }
  return bytes;
}

/**
 * A gzip file unpacked up to `maxBytes` of output: a small file that unpacks
 * into gigabytes stops at the limit, and a file the byte limit cut short
 * gives what it holds.
 */
function gunzipCapped(input: Uint8Array, maxBytes: number): Promise<{ bytes: Uint8Array; truncated: boolean }> {
  return new Promise((resolve, reject) => {
    const gunzip = createGunzip({ finishFlush: constants.Z_SYNC_FLUSH });
    const chunks: Uint8Array[] = [];
    let total = 0;
    let settled = false;
    const finish = (truncated: boolean) => {
      if (settled) return;
      settled = true;
      resolve({ bytes: joined(chunks, Math.min(total, maxBytes)), truncated });
    };
    gunzip.on("data", (chunk: Uint8Array) => {
      if (settled) return;
      chunks.push(chunk);
      total += chunk.byteLength;
      if (total > maxBytes) {
        finish(true);
        gunzip.destroy();
      }
    });
    gunzip.on("end", () => finish(false));
    gunzip.on("error", (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    });
    gunzip.end(input);
  });
}

function headersOf(response: Response): Record<string, string> {
  const out: Record<string, string> = {};
  response.headers.forEach((value, name) => {
    out[name.toLowerCase()] = value;
  });
  return out;
}

/** Reads `url` through `transport`. See the module's comment for what it promises. */
export async function followRedirects(url: string, opts: FetchOptions, transport: Transport): Promise<FetchedPage> {
  const maxRedirects = Math.max(0, Math.min(opts.maxRedirects ?? FETCH_LIMITS.maxRedirects, FETCH_LIMITS.maxRedirects));
  const maxBytes = Math.max(1, Math.min(opts.maxBytes ?? FETCH_LIMITS.maxBytes, FETCH_LIMITS.maxBytes));
  const accept = opts.accept ?? DEFAULT_ACCEPT;
  const redirects: RedirectHop[] = [];
  const base: FetchedPage = {
    url,
    finalUrl: null,
    status: null,
    redirects,
    headers: {},
    body: null,
    truncated: false,
    contentType: null,
    error: null,
  };

  let current: URL;
  try {
    current = new URL(url);
  } catch {
    return { ...base, error: { code: "invalid_url", message: "o endereço não é válido" } };
  }

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, transport.timeoutMs ?? FETCH_LIMITS.timeoutMs);
  const done = (fields: Partial<FetchedPage>): FetchedPage => {
    clearTimeout(timer);
    return { ...base, finalUrl: current.href, ...fields };
  };

  const seen = new Set<string>();
  try {
    for (;;) {
      const refused = await transport.guard(current);
      if (refused) return done({ error: refused });
      if (seen.has(current.href))
        return done({
          error: { code: "redirect_loop", message: "os redirecionamentos voltam a um endereço já visitado" },
        });
      seen.add(current.href);
      if (timedOut) return done({ error: { code: "timeout", message: MESSAGES.timeout } });

      const response = await transport.send(current, { accept, signal: controller.signal });
      const location = response.headers.get("location");
      if (REDIRECT.has(response.status) && location) {
        await response.body?.cancel().catch(() => {});
        let target: URL;
        try {
          target = new URL(location, current);
        } catch {
          return done({
            status: response.status,
            headers: headersOf(response),
            error: { code: "bad_redirect", message: "redireciona para um endereço inválido" },
          });
        }
        target.hash = "";
        redirects.push({ url: current.href, status: response.status, location: target.href });
        if (redirects.length > maxRedirects) {
          return done({
            status: response.status,
            error: { code: "too_many_redirects", message: `passou de ${maxRedirects} redirecionamentos` },
          });
        }
        current = target;
        continue;
      }

      const headers = headersOf(response);
      const contentType = headers["content-type"] ?? null;
      const read = await readCapped(response, maxBytes);
      let raw = read.bytes;
      let truncated = read.truncated;
      if (opts.gzip && raw.length > 2 && raw[0] === 0x1f && raw[1] === 0x8b) {
        try {
          const unpacked = await gunzipCapped(raw, maxBytes);
          raw = unpacked.bytes;
          truncated = truncated || unpacked.truncated;
        } catch {
          return done({
            status: response.status,
            headers,
            contentType,
            truncated,
            error: { code: "gzip", message: "o arquivo compactado não abriu" },
          });
        }
      }
      return done({ status: response.status, headers, contentType, body: decodeBody(raw, contentType), truncated });
    }
  } catch (error) {
    return done({ error: errorOf(error, timedOut) });
  }
}
