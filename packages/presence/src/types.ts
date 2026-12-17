/**
 * The diagnosis of a law firm's public website (docs/PLANO.md,
 * M7 item E: the "Site" feature): whether Google and the AI search engines can
 * find and cite it, how fast it is, and its accessibility.
 *
 * Three vendors stand behind interfaces: the web itself (`PageFetcher`, the
 * pages read as a crawler reads them), Google's PageSpeed Insights
 * (`SpeedProvider`) and the DNS (`DnsReader`). Everything else in the package
 * is pure: it reads what they answered and decides nothing a person must.
 *
 * Every text a person reads (a finding's title, its fix, its evidence, what
 * was not checked) is pt-BR, plain, with no dash, exclamation mark or emoji.
 * A site's address is the firm's public site, not personal data; even so, an
 * error message never carries it.
 */

import { domainToASCII } from "node:url";

// ---------- Reading a page ----------

/** Why an address could not be read. */
export type FetchErrorCode =
  | "invalid_url"
  | "not_http"
  | "blocked_address"
  | "dns"
  | "refused"
  | "tls"
  | "timeout"
  | "network"
  | "too_many_redirects"
  | "redirect_loop"
  | "bad_redirect"
  | "gzip";

/** `message` is pt-BR and never carries the address. */
export type FetchError = { code: FetchErrorCode; message: string };

/** One redirect followed: the address, its status and where it sent the reader. */
export type RedirectHop = { url: string; status: number; location: string };

export type FetchOptions = {
  /** The Accept header. Default: HTML first. */
  accept?: string;
  /** At most `FETCH_LIMITS.maxRedirects` (5); fewer when asked. */
  maxRedirects?: number;
  /** At most `FETCH_LIMITS.maxBytes` (2 MB); fewer when asked (robots.txt: 500 KiB). */
  maxBytes?: number;
  /** A body that starts as a gzip file (a sitemap.xml.gz) is unpacked. */
  gzip?: boolean;
};

/** What a read came to. Never thrown: a site problem comes back in `error`, with what was learned before it. */
export type FetchedPage = {
  /** The address asked for. */
  url: string;
  /** Where the redirects ended; null when the address was not one. */
  finalUrl: string | null;
  /** The last status received; null when nothing answered. */
  status: number | null;
  redirects: RedirectHop[];
  /** Header names in lower case. */
  headers: Record<string, string>;
  /** The body as text, decoded by its charset, cut at the byte limit. */
  body: string | null;
  truncated: boolean;
  contentType: string | null;
  error: FetchError | null;
};

export interface PageFetcher {
  /**
   * GETs `url` the way a crawler would: http and https only, no cookies, no
   * credentials, redirects followed by hand (each hop checked again), one
   * deadline for the whole chain and a cap on the bytes.
   */
  fetch(url: string, opts?: FetchOptions): Promise<FetchedPage>;
}

/** The limits of every read (a criterion of the app, references in `sources.ts`: criterio-app). */
export const FETCH_LIMITS = { timeoutMs: 10_000, maxBytes: 2 * 1024 * 1024, maxRedirects: 5 } as const;

// ---------- Speed and accessibility ----------

export type SpeedStrategy = "mobile" | "desktop";

/**
 * Whose real-user data (Chrome UX Report, 28 days, percentile 75) the field
 * metrics are: the page's own, the whole origin's (the page has too few
 * visits), or none (only the lab test ran).
 */
export type FieldSource = "page" | "origin" | "lab_only";

/** The field metrics. CLS is unitless (the API's ×100 already undone). */
export type FieldMetrics = { lcpMs: number | null; inpMs: number | null; cls: number | null };

/** One lab metric: its value (ms, or unitless for CLS) and Lighthouse's own score for it, 0 to 100. */
export type LabMetric = { value: number; score: number | null };

export type LabData = {
  /** Lighthouse's performance score, 0 to 100. */
  performanceScore: number | null;
  lcp: LabMetric | null;
  cls: LabMetric | null;
  tbt: LabMetric | null;
  fcp: LabMetric | null;
  /** The lab test's own error (it could not load the page), in plain words. */
  error: string | null;
  lighthouseVersion: string | null;
};

/** An audit of the lab test that did not pass, with what it would save per metric (ms, or CLS units). */
export type LabOpportunity = {
  id: string;
  title: string;
  savings: Partial<Record<"LCP" | "FCP" | "CLS" | "TBT" | "INP", number>>;
};

/** An accessibility audit that failed, and how many elements it found. */
export type AccessibilityAudit = { id: string; title: string; items: number };

export type AccessibilityData = {
  /** Lighthouse's accessibility score, 0 to 100. */
  score: number | null;
  failed: AccessibilityAudit[];
};

export type SpeedMeasured = {
  outcome: "measured";
  url: string;
  strategy: SpeedStrategy;
  analyzedAt: string | null;
  fieldSource: FieldSource;
  /** Null when `fieldSource` is `lab_only`. */
  field: FieldMetrics | null;
  lab: LabData | null;
  opportunities: LabOpportunity[];
  accessibility: AccessibilityData | null;
};

/** Why a measurement failed: the key, a refusal of the whole service, the page, the clock, the network, an answer that is not one. */
export type SpeedFailureReason = "key_refused" | "refused" | "page_error" | "timeout" | "network" | "bad_answer";

/**
 * What a measurement came to. `limit` is the vendor's quota (HTTP 429): the
 * next call will be refused too. Never thrown; `detail` is pt-BR and never
 * carries a key.
 */
export type SpeedResult =
  | SpeedMeasured
  | { outcome: "limit"; url: string; strategy: SpeedStrategy; detail: string }
  | { outcome: "error"; url: string; strategy: SpeedStrategy; reason: SpeedFailureReason; detail: string };

export interface SpeedProvider {
  measure(url: string, strategy: SpeedStrategy): Promise<SpeedResult>;
}

// ---------- DNS ----------

export interface DnsReader {
  /** The name servers of a domain, lower case, no trailing dot. Empty for NXDOMAIN or no data. */
  ns(host: string): Promise<string[]>;
  /** The mail exchanges, by priority, lower case, no trailing dot. Empty for NXDOMAIN or no data. */
  mx(host: string): Promise<string[]>;
  /** The canonical names, lower case, no trailing dot. Empty for NXDOMAIN or no data. */
  cname(host: string): Promise<string[]>;
}

/** The name is not a domain: nothing is asked of the DNS. */
export class InvalidHostError extends Error {
  constructor() {
    super("o nome não é um domínio");
    this.name = "InvalidHostError";
  }
}

/**
 * A domain as the DNS is asked for it: lower case, no trailing dot, an
 * international name in its ASCII form. Throws `InvalidHostError` for what is
 * not a domain. Every implementation starts here.
 */
export function normalizeHost(host: string): string {
  let value = String(host ?? "")
    .trim()
    .toLowerCase()
    .replace(/\.$/, "");
  if (/[^\x20-\x7e]/.test(value)) value = domainToASCII(value);
  const labels = value.split(".");
  if (
    !value ||
    value.length > 253 ||
    !/^[a-z0-9_-]+(?:\.[a-z0-9_-]+)*$/.test(value) ||
    labels.some((label) => label.length > 63)
  ) {
    throw new InvalidHostError();
  }
  return value;
}

/** The DNS did not answer (a timeout, a refusal, a server failure): ask later. The message never carries the name. */
export class DnsUnavailableError extends Error {
  readonly code: string;
  constructor(code: string) {
    super("o DNS não respondeu");
    this.name = "DnsUnavailableError";
    this.code = code;
  }
}

// ---------- The report ----------

/** What blocks a page from appearing, what to fix, what to improve, the site owner's choices. */
export type FindingGroup = "bloqueia" | "corrigir" | "melhorar" | "escolha";

/** A source of a rule, as `sources.ts` holds it. `url` is null for the app's own criteria. */
export type SourceRef = { id: string; url: string | null; checkedOn: string };

/** Where a finding was seen. `page` is null for the whole site; `pages` lists every page a repeated text reaches. */
export type FindingOccurrence = { page: string | null; url: string | null; evidence: string; pages?: string[] };

export type Finding = {
  id: string;
  group: FindingGroup;
  rank: number;
  title: string;
  fix: string;
  sources: SourceRef[];
  /** How many pages it reaches (1 for the whole site). */
  count: number;
  occurrences: FindingOccurrence[];
};

export type CrawlerPurpose = "google" | "search" | "user" | "training" | "preview";

/**
 * What robots.txt says to one crawler over the pages read. `access` is the
 * crawler's own; `choice` is what differs from Googlebot, the site owner's
 * choice about AI: a path closed to every robot is a rule of the site, already
 * said for Google (`like_google`).
 */
export type CrawlerVerdict = {
  token: string;
  vendor: string;
  product: string;
  purpose: CrawlerPurpose;
  access: "allowed" | "blocked" | "partial" | "blocked_by_error" | "not_checked";
  choice: "allowed" | "blocked" | "partial" | "like_google" | "blocked_by_error" | "not_checked";
  blockedPages: string[];
  /** The rule that decided, in plain words, or null. */
  rule: string | null;
  /** The vendor says robots.txt may not apply to it (a read on someone's request). */
  robotsMayNotApply: boolean;
  ifBlocked: string;
  source: string;
};

export type PageSource = "home" | "named" | "sitemap" | "link";

export type PageRead = {
  url: string;
  finalUrl: string | null;
  source: PageSource;
  status: number | null;
  /** Why it could not be read, in plain words. */
  error: string | null;
  title: string | null;
  /** Words of the HTML the server sends, outside navigation, asides and the page footer. */
  mainWords: number | null;
  lang: string | null;
  jsonLdTypes: string[];
};

export type MetricVerdict = "good" | "needs_improvement" | "poor";

export type JudgedMetric = { value: number; verdict: MetricVerdict | null };

export type SpeedReport = {
  url: string;
  strategy: SpeedStrategy;
  outcome: SpeedResult["outcome"];
  /** Which data decided: the page's real users, the origin's, or the lab test. */
  basis: "page" | "origin" | "lab" | null;
  verdict: MetricVerdict | null;
  analyzedAt: string | null;
  field: { lcp: JudgedMetric | null; inp: JudgedMetric | null; cls: JudgedMetric | null } | null;
  lab: {
    score: number | null;
    verdict: MetricVerdict | null;
    lcp: JudgedMetric | null;
    cls: JudgedMetric | null;
    tbt: JudgedMetric | null;
    fcp: JudgedMetric | null;
  } | null;
  /** What the lab test points to, in its order, for the metrics that are not good. */
  hints: string[];
  /** Why there is no verdict, in plain words. */
  detail: string | null;
};

export type AccessibilityReport = {
  url: string;
  strategy: SpeedStrategy;
  score: number | null;
  failed: AccessibilityAudit[];
};

export type NotChecked = { what: string; why: string };

export type DiagnosisVerdict = "ready" | "not_ready" | "unreachable";

export type DiagnosisReport = {
  /** The address diagnosed, as read. */
  url: string;
  /** The origin the home page ended on; null when it did not open. */
  origin: string | null;
  checkedAt: string;
  /** `ready`: nothing blocks and nothing to fix; `not_ready`: something does; `unreachable`: the home page could not be read. */
  verdict: DiagnosisVerdict;
  counts: Record<FindingGroup, number>;
  /** Ordered by group, then rank, then how many pages each reaches. */
  findings: Finding[];
  speed: SpeedReport[];
  accessibility: AccessibilityReport[];
  crawlers: CrawlerVerdict[];
  pages: PageRead[];
  notChecked: NotChecked[];
};
