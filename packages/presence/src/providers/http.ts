import { request as httpRequest, type IncomingMessage } from "node:http";
import { request as httpsRequest } from "node:https";
import { isIP } from "node:net";
import { Readable, pipeline } from "node:stream";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";

import { followRedirects } from "@onejur/presence/follow";
import { BLOCKED_CODE, guardUrl, isBlockedIp, pinnedLookup, systemLookup, type LookupAll } from "@onejur/presence/ssrf";
import { FETCH_LIMITS, type FetchOptions, type FetchedPage, type PageFetcher } from "@onejur/presence/types";

/**
 * The real `PageFetcher`: a firm's public site read from OneJur's server as a
 * crawler reads it. SSRF-safe (see `ssrf.ts`): http and https only, every hop
 * resolved and refused when any address it resolves to is internal, at most
 * five redirects followed by hand, 10 s for the whole chain, 2 MB of body.
 *
 * By default the request goes through `pinnedFetch`, a fetch-shaped GET over
 * node's own http and https whose connection resolves the name again through
 * the same guard, so an answer that changes between the check and the
 * connection (DNS rebinding) is refused too. A `fetch` may be injected
 * instead (the tests do, so they never touch the network); the check before
 * each hop still runs, with the injected `lookup`.
 */

export const USER_AGENT = "OneJur-diagnostico-de-site/1.0";

export type HttpFetcherConfig = {
  /** A fetch to use in place of the pinned transport. It must not follow redirects (`redirect: "manual"`). */
  fetch?: typeof fetch;
  /** How a name is resolved, for the check and for the pinned connection. Default: the system's resolver. */
  lookup?: LookupAll;
  /** Default 10 s, for the whole chain of redirects. */
  timeoutMs?: number;
  userAgent?: string;
};

type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

/** Response headers as a `Headers`, skipping a value `Headers` refuses rather than failing the read. */
function headersOf(message: IncomingMessage): Headers {
  const headers = new Headers();
  for (let i = 0; i + 1 < message.rawHeaders.length; i += 2) {
    try {
      headers.append(message.rawHeaders[i]!, message.rawHeaders[i + 1]!);
    } catch {
      // a header Headers refuses is a header no check reads
    }
  }
  return headers;
}

/** The body, unpacked by its content encoding. */
function bodyOf(message: IncomingMessage): Readable {
  const encoding = String(message.headers["content-encoding"] ?? "")
    .trim()
    .toLowerCase();
  const done = () => {};
  if (encoding === "gzip" || encoding === "x-gzip") return pipeline(message, createGunzip(), done);
  if (encoding === "deflate") return pipeline(message, createInflate(), done);
  if (encoding === "br") return pipeline(message, createBrotliDecompress(), done);
  return message;
}

/**
 * A GET over node's http and https with the guarded `lookup` at the
 * connection: it never follows a redirect, sends no cookie, and refuses an IP
 * literal of a refused range before connecting.
 */
export function pinnedFetch(lookup: LookupAll = systemLookup): FetchLike {
  const guarded = pinnedLookup(lookup);
  return (input, init) =>
    new Promise<Response>((resolve, reject) => {
      let url: URL;
      try {
        url = new URL(input);
      } catch (error) {
        reject(error);
        return;
      }
      const host = url.hostname.replace(/^\[|\]$/g, "");
      if (isIP(host) && isBlockedIp(host)) {
        reject(Object.assign(new Error("refused address"), { code: BLOCKED_CODE }));
        return;
      }
      const send = url.protocol === "https:" ? httpsRequest : url.protocol === "http:" ? httpRequest : null;
      if (!send) {
        reject(Object.assign(new Error("not http"), { code: "ERR_INVALID_PROTOCOL" }));
        return;
      }
      const headers: Record<string, string> = { "accept-encoding": "gzip, deflate, br" };
      new Headers(init.headers ?? {}).forEach((value, name) => {
        headers[name] = value;
      });
      const request = send(
        url,
        { method: "GET", headers, lookup: guarded as never, agent: false, signal: init.signal ?? undefined },
        (message) => {
          const status = message.statusCode ?? 0;
          if (status < 200 || status > 599) {
            message.resume();
            reject(Object.assign(new Error("bad status"), { code: "ECONNRESET" }));
            return;
          }
          const empty = status === 204 || status === 205 || status === 304;
          if (empty) message.resume();
          const body = empty ? null : (Readable.toWeb(bodyOf(message)) as unknown as ReadableStream<Uint8Array>);
          resolve(new Response(body, { status, headers: headersOf(message) }));
        },
      );
      request.on("error", reject);
      request.end();
    });
}

export class HttpPageFetcher implements PageFetcher {
  private readonly lookup: LookupAll;
  private readonly send: FetchLike;
  private readonly timeoutMs: number;
  private readonly userAgent: string;

  constructor(config: HttpFetcherConfig = {}) {
    this.lookup = config.lookup ?? systemLookup;
    this.send = (config.fetch as FetchLike | undefined) ?? pinnedFetch(this.lookup);
    this.timeoutMs = config.timeoutMs ?? FETCH_LIMITS.timeoutMs;
    this.userAgent = config.userAgent ?? USER_AGENT;
  }

  fetch(url: string, opts: FetchOptions = {}): Promise<FetchedPage> {
    return followRedirects(url, opts, {
      timeoutMs: this.timeoutMs,
      guard: (target) => guardUrl(target, this.lookup),
      send: (target, init) =>
        this.send(target.href, {
          method: "GET",
          redirect: "manual",
          credentials: "omit",
          signal: init.signal,
          headers: { "user-agent": this.userAgent, accept: init.accept, "accept-language": "pt-BR,pt;q=0.9,en;q=0.5" },
        }),
    });
  }
}
