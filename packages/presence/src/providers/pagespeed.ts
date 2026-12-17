import type {
  AccessibilityAudit,
  AccessibilityData,
  FieldMetrics,
  FieldSource,
  LabData,
  LabMetric,
  LabOpportunity,
  SpeedFailureReason,
  SpeedMeasured,
  SpeedProvider,
  SpeedResult,
  SpeedStrategy,
} from "@onejur/presence/types";
import { clip, plain } from "@onejur/presence/util";

/**
 * Google's PageSpeed Insights API, version 5 (sources `pagespeed-api`,
 * `pagespeed-get-started`, `pagespeed-about`, `google-site-kit-psi`, read on
 * 2026-12-04):
 *
 *   GET https://pagespeedonline.googleapis.com/pagespeedonline/v5/runPagespeed
 *       ?url=<page>&strategy=MOBILE|DESKTOP&category=PERFORMANCE&category=ACCESSIBILITY&locale=pt-BR[&key=<key>]
 *
 * The answer carries `loadingExperience` (the page's real users, Chrome UX
 * Report, 28 days, percentile 75; `origin_fallback: true` when they are the
 * whole origin's), `originLoadingExperience` (the origin's), and
 * `lighthouseResult` (the lab test: the categories' scores and the audits).
 * The CLS percentile comes multiplied by 100 (Site Kit divides it; the API's
 * documentation does not say so).
 *
 * The key is optional: Google accepts the test without one, with a lower
 * limit (observed on 2026-12-04: a day's limit of 0 from one machine, so a
 * call without a key may come back 429 at once). The key goes only into the
 * request; it never comes back in a result, a detail or an error.
 */

export const PAGESPEED_ENDPOINT = "https://pagespeedonline.googleapis.com/pagespeedonline/v5/runPagespeed";

export type PageSpeedConfig = {
  /** Optional: Google accepts the test without a key, with a lower limit. */
  apiKey?: string | null;
  fetch?: typeof fetch;
  /** A test takes up to a minute or two. Default 120 s. */
  timeoutMs?: number;
  /** The language of the audits' titles. Default pt-BR. */
  locale?: string;
};

const API_FIELDS = {
  lcp: "LARGEST_CONTENTFUL_PAINT_MS",
  inp: "INTERACTION_TO_NEXT_PAINT",
  cls: "CUMULATIVE_LAYOUT_SHIFT_SCORE",
  clsScale: 100,
} as const;
/** The lab audits read for each metric, by their Lighthouse ids. */
const LAB_AUDITS = {
  lcp: "largest-contentful-paint",
  cls: "cumulative-layout-shift",
  tbt: "total-blocking-time",
  fcp: "first-contentful-paint",
} as const;
const SAVING_KEYS = ["LCP", "FCP", "CLS", "TBT", "INP"] as const;
const ANSWER_MAX_BYTES = 20 * 1024 * 1024;

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const finite = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);
const score100 = (value: unknown): number | null => {
  const raw = finite(value);
  return raw === null ? null : Math.round(raw * 100);
};

function metricsOf(entry: unknown): FieldMetrics | null {
  if (!isObject(entry) || !isObject(entry.metrics) || !Object.keys(entry.metrics).length) return null;
  const metrics = entry.metrics;
  const percentile = (key: string) => (isObject(metrics[key]) ? finite((metrics[key] as Json).percentile) : null);
  const cls = percentile(API_FIELDS.cls);
  const out: FieldMetrics = {
    lcpMs: percentile(API_FIELDS.lcp),
    inpMs: percentile(API_FIELDS.inp),
    cls: cls === null ? null : cls / API_FIELDS.clsScale,
  };
  return out.lcpMs === null && out.inpMs === null && out.cls === null ? null : out;
}

/**
 * Whose field data counts: the page's own when it has an assessment (LCP and
 * CLS), else the origin's when it has one, else whichever has any metric.
 */
function fieldOf(data: Json): { source: FieldSource; metrics: FieldMetrics | null } {
  const page = isObject(data.loadingExperience) ? data.loadingExperience : null;
  const fallback = page?.origin_fallback === true;
  const candidates: { source: FieldSource; metrics: FieldMetrics | null }[] = [
    { source: "page", metrics: fallback ? null : metricsOf(page) },
    { source: "origin", metrics: metricsOf(fallback ? page : data.originLoadingExperience) },
  ];
  const assessable = candidates.find(
    (item) => item.metrics && item.metrics.lcpMs !== null && item.metrics.cls !== null,
  );
  const any = assessable ?? candidates.find((item) => item.metrics);
  return any ?? { source: "lab_only", metrics: null };
}

function labOf(lighthouse: Json | null): LabData | null {
  if (!lighthouse) return null;
  const runtime = isObject(lighthouse.runtimeError) ? lighthouse.runtimeError : null;
  const version = typeof lighthouse.lighthouseVersion === "string" ? lighthouse.lighthouseVersion : null;
  if (runtime && typeof runtime.code === "string" && runtime.code !== "NO_ERROR") {
    const said = typeof runtime.message === "string" && runtime.message ? runtime.message : runtime.code;
    return {
      performanceScore: null,
      lcp: null,
      cls: null,
      tbt: null,
      fcp: null,
      error: plain(clip(said, 160)),
      lighthouseVersion: version,
    };
  }
  const audits = isObject(lighthouse.audits) ? lighthouse.audits : {};
  const categories = isObject(lighthouse.categories) ? lighthouse.categories : {};
  const metric = (id: string): LabMetric | null => {
    const audit = audits[id];
    if (!isObject(audit)) return null;
    const value = finite(audit.numericValue);
    return value === null ? null : { value, score: score100(audit.score) };
  };
  return {
    performanceScore: isObject(categories.performance) ? score100(categories.performance.score) : null,
    lcp: metric(LAB_AUDITS.lcp),
    cls: metric(LAB_AUDITS.cls),
    tbt: metric(LAB_AUDITS.tbt),
    fcp: metric(LAB_AUDITS.fcp),
    error: null,
    lighthouseVersion: version,
  };
}

/** The audits that did not pass (or that Lighthouse only informs about) with a saving for some metric, largest first. */
function opportunitiesOf(lighthouse: Json | null): LabOpportunity[] {
  const audits = lighthouse && isObject(lighthouse.audits) ? lighthouse.audits : {};
  const out: LabOpportunity[] = [];
  for (const audit of Object.values(audits)) {
    if (
      !isObject(audit) ||
      typeof audit.id !== "string" ||
      typeof audit.title !== "string" ||
      !isObject(audit.metricSavings)
    )
      continue;
    const score = finite(audit.score);
    if (!(audit.scoreDisplayMode === "informative" || (score !== null && score < 1))) continue;
    const savings: LabOpportunity["savings"] = {};
    for (const key of SAVING_KEYS) {
      const value = finite(audit.metricSavings[key]);
      if (value !== null && value > 0) savings[key] = value;
    }
    if (Object.keys(savings).length) out.push({ id: audit.id, title: plain(clip(audit.title, 90)), savings });
  }
  const largest = (item: LabOpportunity) => Math.max(0, ...Object.values(item.savings).map((value) => value ?? 0));
  return out.sort((a, b) => largest(b) - largest(a));
}

/** The accessibility audits of the category that failed, with how many elements each found. */
function accessibilityOf(lighthouse: Json | null): AccessibilityData | null {
  const categories = lighthouse && isObject(lighthouse.categories) ? lighthouse.categories : null;
  const category = categories && isObject(categories.accessibility) ? categories.accessibility : null;
  if (!lighthouse || !category) return null;
  const audits = isObject(lighthouse.audits) ? lighthouse.audits : {};
  const refs = Array.isArray(category.auditRefs) ? category.auditRefs : [];
  const failed: AccessibilityAudit[] = [];
  for (const ref of refs) {
    if (!isObject(ref) || typeof ref.id !== "string") continue;
    const audit = audits[ref.id];
    if (!isObject(audit)) continue;
    const score = finite(audit.score);
    // binary audits score 0 or 1; manual, informative and not applicable ones have no score
    if (score === null || score >= 1) continue;
    const details = isObject(audit.details) ? audit.details : null;
    const items = details && Array.isArray(details.items) ? details.items.length : 0;
    failed.push({ id: ref.id, title: plain(clip(typeof audit.title === "string" ? audit.title : ref.id, 140)), items });
  }
  return { score: score100(category.score), failed };
}

/** A whole answer of the API, read. */
export function parsePageSpeed(data: unknown, url: string, strategy: SpeedStrategy): SpeedMeasured {
  const body = isObject(data) ? data : {};
  const lighthouse = isObject(body.lighthouseResult) ? body.lighthouseResult : null;
  const field = fieldOf(body);
  return {
    outcome: "measured",
    url,
    strategy,
    analyzedAt: typeof body.analysisUTCTimestamp === "string" ? body.analysisUTCTimestamp : null,
    fieldSource: field.source,
    field: field.metrics,
    lab: labOf(lighthouse),
    opportunities: opportunitiesOf(lighthouse),
    accessibility: accessibilityOf(lighthouse),
  };
}

function scrub(text: string, key: string | null): string {
  return key ? text.split(key).join("[chave]") : text;
}

/** Why Google refused, as an outcome: the quota, the key, the service, or the page. */
function refusalOf(
  status: number,
  body: unknown,
  key: string | null,
  url: string,
  strategy: SpeedStrategy,
): SpeedResult {
  const error = isObject(body) && isObject(body.error) ? body.error : {};
  const reasons = [
    ...(Array.isArray(error.errors) ? error.errors.map((item) => (isObject(item) ? item.reason : null)) : []),
    ...(Array.isArray(error.details) ? error.details.map((item) => (isObject(item) ? item.reason : null)) : []),
    error.status,
  ]
    .filter((reason): reason is string => typeof reason === "string")
    .map(String);
  const said = plain(scrub(clip(typeof error.message === "string" ? error.message : "", 160), key));
  const detail = `${status}${said ? `: ${said}` : ""}`;
  if (
    status === 429 ||
    reasons.some((reason) =>
      /RESOURCE_EXHAUSTED|RATE_LIMIT_EXCEEDED|rateLimitExceeded|dailyLimitExceeded|quotaExceeded/i.test(reason),
    )
  ) {
    return {
      outcome: "limit",
      url,
      strategy,
      detail: key
        ? `o Google recusou o teste por limite de uso da chave (${status})`
        : `o Google recusou o teste sem chave, por limite de uso (${status})`,
    };
  }
  const refusedKey = reasons.some((reason) =>
    /API_KEY_INVALID|keyInvalid|API_KEY_SERVICE_BLOCKED|SERVICE_DISABLED|accessNotConfigured|PERMISSION_DENIED|forbidden/i.test(
      reason,
    ),
  );
  if (refusedKey || status === 401 || status === 403) {
    const reason: SpeedFailureReason = key ? "key_refused" : "refused";
    return {
      outcome: "error",
      url,
      strategy,
      reason,
      detail: key
        ? `o Google recusou a chave do PageSpeed Insights (${detail})`
        : `o Google recusou o teste sem chave (${detail})`,
    };
  }
  return {
    outcome: "error",
    url,
    strategy,
    reason: "page_error",
    detail: `o teste do Google não mediu a página (${detail})`,
  };
}

async function readText(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) return response.text();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      throw Object.assign(new Error("answer too large"), { code: "too_large" });
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("utf-8").decode(bytes);
}

export class PageSpeedProvider implements SpeedProvider {
  private readonly key: string | null;
  private readonly run: typeof fetch;
  private readonly timeoutMs: number;
  private readonly locale: string;

  constructor(config: PageSpeedConfig = {}) {
    this.key = config.apiKey?.trim() || null;
    this.run = config.fetch ?? fetch;
    this.timeoutMs = config.timeoutMs ?? 120_000;
    this.locale = config.locale ?? "pt-BR";
  }

  /** The address of one test. Carries the key: never log it. */
  private requestUrl(url: string, strategy: SpeedStrategy): string {
    const query = new URLSearchParams({ url, strategy: strategy.toUpperCase(), locale: this.locale });
    query.append("category", "PERFORMANCE");
    query.append("category", "ACCESSIBILITY");
    if (this.key) query.set("key", this.key);
    return `${PAGESPEED_ENDPOINT}?${query}`;
  }

  async measure(url: string, strategy: SpeedStrategy): Promise<SpeedResult> {
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, this.timeoutMs);
    try {
      const response = await this.run(this.requestUrl(url, strategy), {
        signal: controller.signal,
        headers: { accept: "application/json" },
      });
      const text = await readText(response, ANSWER_MAX_BYTES);
      let body: unknown = null;
      try {
        body = JSON.parse(text);
      } catch {
        body = null;
      }
      if (!response.ok) return refusalOf(response.status, body, this.key, url, strategy);
      if (!isObject(body))
        return {
          outcome: "error",
          url,
          strategy,
          reason: "bad_answer",
          detail: "o teste do Google respondeu algo que não é JSON",
        };
      return parsePageSpeed(body, url, strategy);
    } catch (error) {
      if (timedOut || (error as { name?: string })?.name === "AbortError") {
        return {
          outcome: "error",
          url,
          strategy,
          reason: "timeout",
          detail: `o teste de velocidade do Google passou de ${Math.round(this.timeoutMs / 1000)} s e foi encerrado`,
        };
      }
      if ((error as { code?: string })?.code === "too_large")
        return {
          outcome: "error",
          url,
          strategy,
          reason: "bad_answer",
          detail: "o teste do Google mandou uma resposta grande demais",
        };
      const cause = String(
        (error as { cause?: { code?: unknown } })?.cause?.code ?? (error as { code?: unknown })?.code ?? "",
      );
      const code = /^[A-Z_]+$/.test(cause) ? ` (${cause})` : "";
      return {
        outcome: "error",
        url,
        strategy,
        reason: "network",
        detail: scrub(`o teste do Google não respondeu${code}`, this.key),
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
