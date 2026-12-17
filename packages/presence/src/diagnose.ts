import { randomBytes } from "node:crypto";

import {
  countsOf,
  runChecks,
  type Probe,
  type RobotsRead,
  type Scan,
  type ScanPage,
  type SitemapFile,
  type SitemapsRead,
} from "@onejur/presence/checks";
import { readPage } from "@onejur/presence/html";
import { ROBOTS_MAX_BYTES, parseRobots } from "@onejur/presence/robots";
import { parseSitemap } from "@onejur/presence/sitemap";
import type {
  DiagnosisReport,
  FetchedPage,
  PageFetcher,
  PageRead,
  PageSource,
  SpeedProvider,
  SpeedResult,
} from "@onejur/presence/types";
import { normalizeUrl } from "@onejur/presence/util";

/**
 * The diagnosis of a site: the home page, robots.txt, the sitemaps, up to
 * `maxPages` pages (the home and those of the sitemap, or the home page's own
 * links on the same host when there is no sitemap), an address that must not
 * exist (does the site answer 404?), the http address (does it lead to
 * https?), then the checks, and the home page's speed and accessibility on
 * the phone and on the computer when a `SpeedProvider` is given.
 *
 * It never throws for a site problem: a site that does not open is a report
 * whose verdict is `unreachable`.
 */

export const DIAGNOSIS_LIMITS = {
  /** Pages read, the home included. */
  pagesDefault: 10,
  pagesMax: 50,
  /** Sitemap files read: the one robots.txt names (or the first found) and the files of its index. */
  sitemapFiles: 5,
  /** How many pages are read at once. */
  parallelReads: 4,
  /** The other sites a page ended on whose robots.txt is read. */
  otherOrigins: 3,
} as const;

/** The usual addresses of a sitemap, tried when robots.txt names none. */
const GUESSES = ["/sitemap.xml", "/sitemap_index.xml", "/wp-sitemap.xml"];
/** A link to one of these is a file, not a page. */
const FILE_LINK =
  /\.(?:pdf|docx?|xlsx?|pptx?|zip|rar|7z|jpe?g|png|gif|webp|svg|ico|mp[34]|mov|avi|xml|txt|json|csv|rss)$/i;

export type DiagnoseOptions = {
  fetcher: PageFetcher;
  /** When given, the home page is measured on the phone, then on the computer. */
  speed?: SpeedProvider;
  maxPages?: number;
  now?: Date;
};

/** The site's address as typed: https when no scheme is given. Null when it is not an address. */
function siteUrl(input: string): { url: URL; schemeGiven: boolean } | null {
  let text = String(input ?? "").trim();
  if (!text) return null;
  const schemeGiven = /^[a-z][a-z0-9+.-]*:\/\//i.test(text);
  if (!schemeGiven) text = `https://${text}`;
  try {
    const url = new URL(text);
    url.hash = "";
    return { url, schemeGiven };
  } catch {
    return null;
  }
}

async function mapPool<T, R>(items: T[], limit: number, worker: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const lanes = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await worker(items[index]!);
    }
  });
  await Promise.all(lanes);
  return results;
}

function isHtml(fetched: FetchedPage): boolean {
  if (fetched.body === null || fetched.error || (fetched.status ?? 0) >= 400) return false;
  return /html|xml/i.test(fetched.contentType ?? "") || /^\s*</.test(fetched.body);
}

async function readOne(fetcher: PageFetcher, url: string, source: PageSource): Promise<ScanPage> {
  const fetched = await fetcher.fetch(url);
  const page = isHtml(fetched) && fetched.body !== null ? readPage(fetched.body, fetched.finalUrl ?? url) : null;
  // the body is read once; the scan keeps what the checks need
  return { requested: url, source, fetch: { ...fetched, body: null }, page, inSitemap: null, sitemapVariant: null };
}

async function readRobots(fetcher: PageFetcher, origin: string): Promise<RobotsRead> {
  const url = `${origin}/robots.txt`;
  const res = await fetcher.fetch(url, { maxBytes: ROBOTS_MAX_BYTES, accept: "text/plain,*/*;q=0.8" });
  const base = { url, status: res.status, error: res.error?.message ?? null };
  if (res.error) {
    // Past the redirects Google follows for robots.txt, it reads as if there were no file.
    if (res.error.code === "too_many_redirects") return { ...base, kind: "absent", parsed: parseRobots("") };
    return { ...base, kind: "unreachable", parsed: null };
  }
  const status = res.status ?? 0;
  if (status === 429 || status >= 500) return { ...base, kind: "unreachable", parsed: null };
  if (status >= 400) return { ...base, kind: "absent", parsed: parseRobots("") };
  const body = res.body ?? "";
  const html = /html/i.test(res.contentType ?? "") || /^\s*<(?:!doctype|html)/i.test(body);
  return { ...base, kind: html ? "html" : "ok", parsed: parseRobots(html ? "" : body) };
}

async function readSitemaps(fetcher: PageFetcher, origin: string, robots: RobotsRead): Promise<SitemapsRead> {
  const declared = (robots.parsed?.sitemaps ?? [])
    .map((value) => normalizeUrl(value, `${origin}/`))
    .filter((url): url is string => Boolean(url));
  const guessed = !declared.length;
  const queue = (guessed ? GUESSES.map((path) => `${origin}${path}`) : declared).map((url) => ({ url, depth: 0 }));
  const files: SitemapFile[] = [];
  const urls = new Map<string, string>();
  const seen = new Set<string>();
  let found = false;
  while (queue.length && files.length < DIAGNOSIS_LIMITS.sitemapFiles) {
    const { url, depth } = queue.shift() as { url: string; depth: number };
    if (seen.has(url)) continue;
    seen.add(url);
    const res = await fetcher.fetch(url, { gzip: true, accept: "application/xml,text/xml,text/plain;q=0.9,*/*;q=0.8" });
    const file: SitemapFile = {
      url,
      via: guessed && !depth ? "guess" : depth ? "index" : "robots",
      status: res.status,
      kind: null,
      count: 0,
      problems: [],
      truncated: res.truncated,
    };
    files.push(file);
    if (res.error || (res.status ?? 0) >= 400 || !res.body) {
      if (!guessed || depth)
        file.problems.push(res.error ? `não abriu (${res.error.message})` : `respondeu ${res.status}`);
      continue;
    }
    const parsed = parseSitemap(res.body);
    file.kind = parsed.kind;
    // a file cut at the byte limit loses its closing tags, not its addresses: only its own problems count
    file.problems.push(...parsed.problems);
    if (parsed.kind === "html" && guessed && !depth) {
      // a guessed address that answers with a page is not a sitemap: nothing to report about it
      file.problems = [];
      continue;
    }
    if (parsed.kind !== "urlset" && parsed.kind !== "index" && parsed.kind !== "text") continue;
    found = true;
    if (parsed.kind === "index") {
      file.count = parsed.sitemaps.length;
      if (depth < 2)
        for (const child of parsed.sitemaps)
          if (/^https?:\/\//i.test(child)) queue.push({ url: child, depth: depth + 1 });
    } else {
      file.count = parsed.urls.length;
      for (const loc of parsed.urls) {
        const key = normalizeUrl(loc);
        if (key && !urls.has(key)) urls.set(key, loc);
      }
    }
    if (guessed && !depth) {
      // the first guessed address that is a sitemap is the sitemap; keep reading what it points to
      for (let i = queue.length - 1; i >= 0; i--) if (queue[i]!.depth === 0) queue.splice(i, 1);
    }
  }
  const skippedFiles = queue.filter((item) => !seen.has(item.url) && item.depth > 0).length;
  const tried = guessed && !found ? files : files.filter((file) => file.kind || file.problems.length);
  return {
    found,
    guessed,
    complete: skippedFiles === 0 && !files.some((file) => file.truncated),
    files: tried,
    urls,
    skippedFiles,
  };
}

/** The sitemap's own address for a page, when it lists a variation of it (the slash, the scheme, www). */
function sitemapVariant(urls: Map<string, string>, url: string): string | null {
  const candidates = new Set<string>();
  try {
    const parsed = new URL(url);
    const swapSlash = new URL(parsed.href);
    swapSlash.pathname =
      parsed.pathname.endsWith("/") && parsed.pathname !== "/"
        ? parsed.pathname.replace(/\/+$/, "")
        : `${parsed.pathname}/`;
    candidates.add(swapSlash.href);
    const swapScheme = new URL(parsed.href);
    swapScheme.protocol = parsed.protocol === "https:" ? "http:" : "https:";
    candidates.add(swapScheme.href);
    const swapWww = new URL(parsed.href);
    swapWww.hostname = parsed.hostname.startsWith("www.") ? parsed.hostname.slice(4) : `www.${parsed.hostname}`;
    candidates.add(swapWww.href);
  } catch {
    return null;
  }
  for (const candidate of candidates) {
    const key = normalizeUrl(candidate);
    if (key && urls.has(key)) return urls.get(key) ?? null;
  }
  return null;
}

function probeOf(fetched: FetchedPage): Probe {
  return { url: fetched.url, status: fetched.status, redirects: fetched.redirects, error: fetched.error };
}

/** Measures `url` on the phone, then on the computer, unless the phone's answer says the next would be refused too. */
async function measureHome(speed: SpeedProvider, url: string): Promise<SpeedResult[]> {
  const results: SpeedResult[] = [];
  for (const strategy of ["mobile", "desktop"] as const) {
    const previous = results[results.length - 1];
    if (previous?.outcome === "limit") {
      results.push({ outcome: "limit", url, strategy, detail: previous.detail });
      continue;
    }
    if (previous?.outcome === "error" && (previous.reason === "key_refused" || previous.reason === "refused")) {
      results.push({ outcome: "error", url, strategy, reason: previous.reason, detail: previous.detail });
      continue;
    }
    try {
      results.push(await speed.measure(url, strategy));
    } catch {
      results.push({ outcome: "error", url, strategy, reason: "network", detail: "o teste do Google não respondeu" });
    }
  }
  return results;
}

function pageReadOf(record: ScanPage): PageRead {
  return {
    url: record.requested,
    finalUrl: record.fetch.finalUrl,
    source: record.source,
    status: record.fetch.status,
    error: record.fetch.error?.message ?? null,
    title: record.page?.title ?? null,
    mainWords: record.page ? record.page.mainWords : null,
    lang: record.page?.lang ?? null,
    jsonLdTypes: record.page ? [...new Set(record.page.jsonld.flatMap((item) => item.types))] : [],
  };
}

export async function diagnoseSite(input: string, options: DiagnoseOptions): Promise<DiagnosisReport> {
  const { fetcher, speed } = options;
  const now = options.now ?? new Date();
  const maxPages = Math.max(
    1,
    Math.min(Math.floor(options.maxPages ?? DIAGNOSIS_LIMITS.pagesDefault), DIAGNOSIS_LIMITS.pagesMax),
  );
  const given = siteUrl(input);
  const checkedAt = now.toISOString();

  if (!given) {
    const failed: FetchedPage = {
      url: String(input ?? ""),
      finalUrl: null,
      status: null,
      redirects: [],
      headers: {},
      body: null,
      truncated: false,
      contentType: null,
      error: { code: "invalid_url", message: "o endereço não é válido" },
    };
    return report(String(input ?? ""), null, [
      {
        requested: String(input ?? ""),
        source: "home",
        fetch: failed,
        page: null,
        inSitemap: null,
        sitemapVariant: null,
      },
    ]);
  }

  // the home page, trying http when the https address does not answer at all and no scheme was typed
  let homeUrl = `${given.url.origin}/`;
  let home = await readOne(fetcher, homeUrl, "home");
  const silent = home.fetch.error && ["refused", "tls", "timeout", "network"].includes(home.fetch.error.code);
  if (silent && given.url.protocol === "https:" && !given.schemeGiven) {
    const plainUrl = `http://${given.url.host}/`;
    const retry = await readOne(fetcher, plainUrl, "home");
    if (!retry.fetch.error) {
      home = retry;
      homeUrl = plainUrl;
    }
  }
  if (home.fetch.error && home.fetch.status === null) return report(given.url.href, null, [home]);

  const finalHome = home.fetch.finalUrl ?? homeUrl;
  const origin = new URL(finalHome).origin;
  const scan: Scan = {
    input: given.url.href,
    origin,
    pages: [home],
    robots: {},
    sitemaps: { found: false, guessed: false, complete: false, files: [], urls: new Map(), skippedFiles: 0 },
    probes: {},
    speed: null,
    limits: { maxPages, skipped: 0 },
  };

  scan.robots[origin] = await readRobots(fetcher, origin);
  scan.sitemaps = await readSitemaps(fetcher, origin, scan.robots[origin]);

  // the pages to read: the address typed (when it is not the home), then the sitemap's, or else the home page's links
  const wanted: { url: string; source: PageSource }[] = [];
  const seen = new Set([normalizeUrl(homeUrl), normalizeUrl(finalHome)]);
  const want = (url: string, source: PageSource) => {
    if (wanted.length + 1 >= maxPages || seen.has(url)) return;
    seen.add(url);
    wanted.push({ url, source });
  };
  if (given.url.pathname !== "/" || given.url.search) {
    const typed = normalizeUrl(given.url.href);
    if (typed) want(typed, "named");
  }
  const sameOrigin = [...scan.sitemaps.urls.keys()].filter((url) => {
    try {
      return new URL(url).origin === origin;
    } catch {
      return false;
    }
  });
  for (const url of sameOrigin) want(url, "sitemap");
  if (!sameOrigin.length && home.page) {
    const host = new URL(finalHome).hostname;
    for (const link of home.page.links) {
      let parsed: URL;
      try {
        parsed = new URL(link);
      } catch {
        continue;
      }
      if (parsed.hostname !== host || FILE_LINK.test(parsed.pathname)) continue;
      const url = normalizeUrl(`${parsed.origin}${parsed.pathname}${parsed.search}`);
      if (url) want(url, "link");
    }
  }
  scan.pages.push(
    ...(await mapPool(wanted, DIAGNOSIS_LIMITS.parallelReads, (item) => readOne(fetcher, item.url, item.source))),
  );

  if (scan.sitemaps.found) {
    for (const record of scan.pages) {
      const requested = normalizeUrl(record.requested);
      const final = normalizeUrl(record.fetch.finalUrl ?? record.requested);
      record.inSitemap = Boolean(
        (requested && scan.sitemaps.urls.has(requested)) || (final && scan.sitemaps.urls.has(final)),
      );
      if (!record.inSitemap)
        record.sitemapVariant = sitemapVariant(scan.sitemaps.urls, record.fetch.finalUrl ?? record.requested);
    }
    scan.limits.skipped = Math.max(0, sameOrigin.length - scan.pages.filter((record) => record.inSitemap).length);
  }

  // robots.txt of the other sites the pages ended on
  const origins = new Set<string>();
  for (const record of scan.pages) {
    try {
      origins.add(new URL(record.fetch.finalUrl ?? record.requested).origin);
    } catch {
      // an address that is not one has no robots.txt
    }
  }
  for (const other of [...origins].filter((item) => !scan.robots[item]).slice(0, DIAGNOSIS_LIMITS.otherOrigins)) {
    scan.robots[other] = await readRobots(fetcher, other);
  }

  // an address that does not exist, and the http address
  scan.probes.soft404 = probeOf(
    await fetcher.fetch(`${origin}/pagina-que-nao-existe-${randomBytes(4).toString("hex")}`),
  );
  if (/^https:/i.test(finalHome))
    scan.probes.http = probeOf(await fetcher.fetch(`http://${new URL(finalHome).host}/`, { maxRedirects: 1 }));

  // the home page's speed and accessibility, when it answered with a page
  if (speed && home.page && (home.fetch.status ?? 0) < 400) scan.speed = await measureHome(speed, finalHome);
  else if (speed) scan.speed = [];

  return report(given.url.href, scan, scan.pages);

  function report(url: string, full: Scan | null, pages: ScanPage[]): DiagnosisReport {
    const fallback: Scan = full ?? {
      input: url,
      origin: "",
      pages,
      robots: {},
      sitemaps: { found: false, guessed: false, complete: false, files: [], urls: new Map(), skippedFiles: 0 },
      probes: {},
      speed: null,
      limits: { maxPages, skipped: 0 },
    };
    const result = runChecks(fallback, { now });
    const counts = countsOf(result.findings);
    const verdict = !full ? "unreachable" : counts.bloqueia + counts.corrigir > 0 ? "not_ready" : "ready";
    return {
      url,
      origin: full ? full.origin : null,
      checkedAt,
      verdict,
      counts,
      findings: result.findings,
      speed: result.speed,
      accessibility: result.accessibility,
      crawlers: result.crawlers,
      pages: pages.map(pageReadOf),
      notChecked: result.notChecked,
    };
  }
}
