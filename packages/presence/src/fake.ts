import { followRedirects } from "@onejur/presence/follow";
import { guardLiteral } from "@onejur/presence/ssrf";
import {
  type DnsReader,
  DnsUnavailableError,
  type FetchOptions,
  type FetchedPage,
  normalizeHost,
  type PageFetcher,
  type SpeedProvider,
  type SpeedResult,
  type SpeedStrategy,
} from "@onejur/presence/types";
import { normalizeUrl } from "@onejur/presence/util";

/**
 * The web, Google's PageSpeed Insights and the DNS in memory, for development
 * and tests. Sites in fixtures are invented, under the reserved `.test`
 * domain: never a real firm's site.
 */

/** One address of a fake site: a page, a redirect, or a network failure. */
export type FakeResponse = {
  /** Default 200, or 301 with `redirect`. */
  status?: number;
  /** Any case: the fetcher writes them in lower case. Default content type: text/html. */
  headers?: Record<string, string>;
  /** Text, or the bytes as the server sends them (another charset, a gzip file). */
  body?: string | Uint8Array;
  /** Where a redirect leads (absolute or relative). */
  redirect?: string;
  /** A network failure instead of an answer. */
  error?: "dns" | "refused" | "tls" | "timeout" | "network";
};

const ERROR_CODES: Record<NonNullable<FakeResponse["error"]>, string> = {
  dns: "ENOTFOUND",
  refused: "ECONNREFUSED",
  tls: "CERT_HAS_EXPIRED",
  timeout: "ETIMEDOUT",
  network: "ECONNRESET",
};

const NOT_FOUND: FakeResponse = {
  status: 404,
  headers: { "content-type": "text/html; charset=utf-8" },
  body: "<!doctype html><title>Não encontrada</title><h1>Página não encontrada</h1>",
};

/** A `Response` as a server would send it for one fake address. Shared with the tests, so the real fetcher can read the same site. */
export function responseOf(entry: FakeResponse): Response {
  if (entry.error)
    throw Object.assign(new TypeError("fetch failed"), {
      cause: Object.assign(new Error(entry.error), { code: ERROR_CODES[entry.error] }),
    });
  const headers = new Headers(entry.headers ?? {});
  if (entry.redirect !== undefined) {
    headers.set("location", entry.redirect);
    return new Response(null, { status: entry.status ?? 301, headers });
  }
  if (!headers.has("content-type")) headers.set("content-type", "text/html; charset=utf-8");
  // A copy on its own ArrayBuffer: the DOM's BodyInit takes no view of a shared one.
  const body =
    typeof entry.body === "string" || entry.body === undefined ? (entry.body ?? "") : new Uint8Array(entry.body);
  return new Response(body, { status: entry.status ?? 200, headers });
}

/**
 * A site in memory, keyed by address. It follows redirects and refuses what
 * the real fetcher refuses without asking the DNS (another scheme, an IP
 * literal of a private network, `localhost`), with the same loop.
 * `fallback` answers every address the map lacks (by default a 404; a single
 * page application answers 200 to anything).
 */
export class FakePageFetcher implements PageFetcher {
  private readonly site = new Map<string, FakeResponse>();
  private readonly fallback: FakeResponse;
  /** Every address asked, in order, redirects included. */
  readonly requests: string[] = [];

  constructor(site: Record<string, FakeResponse> = {}, options: { fallback?: FakeResponse } = {}) {
    for (const [url, entry] of Object.entries(site)) this.set(url, entry);
    this.fallback = options.fallback ?? NOT_FOUND;
  }

  set(url: string, entry: FakeResponse): void {
    const key = normalizeUrl(url);
    if (!key) throw new Error("a fake address must be absolute");
    this.site.set(key, entry);
  }

  fetch(url: string, opts: FetchOptions = {}): Promise<FetchedPage> {
    return followRedirects(url, opts, {
      guard: async (target) => guardLiteral(target),
      send: async (target) => {
        this.requests.push(target.href);
        const entry = this.site.get(normalizeUrl(target.href) ?? target.href) ?? this.fallback;
        return responseOf(entry);
      },
    });
  }
}

/**
 * Google's speed test in memory: a test declares what each address measures,
 * by strategy (`"<strategy> <url>"`) or for both (`"<url>"`). An address it
 * does not know answers an error of the page, as Google does for a page it
 * cannot load. `limitAfter` answers `limit` once that many calls were made.
 */
export class FakeSpeedProvider implements SpeedProvider {
  private readonly results = new Map<string, SpeedResult>();
  private readonly limitAfter: number | null;
  /** Every call, in order. */
  readonly calls: { url: string; strategy: SpeedStrategy }[] = [];

  constructor(results: Record<string, SpeedResult> = {}, options: { limitAfter?: number } = {}) {
    for (const [key, result] of Object.entries(results)) this.results.set(key, result);
    this.limitAfter = options.limitAfter ?? null;
  }

  async measure(url: string, strategy: SpeedStrategy): Promise<SpeedResult> {
    this.calls.push({ url, strategy });
    if (this.limitAfter !== null && this.calls.length > this.limitAfter) {
      return { outcome: "limit", url, strategy, detail: "o Google recusou o teste por limite de uso (429)" };
    }
    const found = this.results.get(`${strategy} ${url}`) ?? this.results.get(url);
    if (!found)
      return {
        outcome: "error",
        url,
        strategy,
        reason: "page_error",
        detail: "o teste do Google não mediu a página (500)",
      };
    return { ...found, url, strategy } as SpeedResult;
  }
}

/** One domain's records in the fake DNS. */
export type FakeZone = { ns?: string[]; mx?: { exchange: string; priority: number }[]; cname?: string[] };

const tidy = (name: string) => name.trim().toLowerCase().replace(/\.$/, "");

/** The DNS in memory: the zones a test declares, and the names whose servers do not answer. */
export class FakeDnsReader implements DnsReader {
  private readonly zones = new Map<string, FakeZone>();
  private readonly failing: Set<string>;

  constructor(zones: Record<string, FakeZone> = {}, options: { failing?: string[] } = {}) {
    for (const [host, zone] of Object.entries(zones)) this.zones.set(normalizeHost(host), zone);
    this.failing = new Set((options.failing ?? []).map(normalizeHost));
  }

  private zone(host: string): FakeZone | undefined {
    const name = normalizeHost(host);
    if (this.failing.has(name)) throw new DnsUnavailableError("ETIMEOUT");
    return this.zones.get(name);
  }

  async ns(host: string): Promise<string[]> {
    return (this.zone(host)?.ns ?? []).map(tidy);
  }

  async mx(host: string): Promise<string[]> {
    return [...(this.zone(host)?.mx ?? [])]
      .sort((a, b) => a.priority - b.priority)
      .map((entry) => tidy(entry.exchange));
  }

  async cname(host: string): Promise<string[]> {
    return (this.zone(host)?.cname ?? []).map(tidy);
  }
}
