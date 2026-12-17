import type {
  JudgedMetric,
  LabMetric,
  LabOpportunity,
  MetricVerdict,
  SpeedMeasured,
  SpeedReport,
  SpeedResult,
  SpeedStrategy,
} from "@onejur/presence/types";

/**
 * The verdict of a page's speed, by the limits Google publishes (sources
 * `pagespeed-about`, `lighthouse-scoring`, checked on 2026-12-04). The real
 * users' data comes first, the page's own, then the whole origin's; without
 * either, the lab test. A verdict comes from these numbers, never from an AI.
 * Ported from flyee.club's search-presence (speed.mjs).
 */

export const SPEED_LIMITS = {
  checkedOn: "2026-12-04",
  /** Chrome UX Report: 28 days, percentile 75. Good up to and including `goodMax`; poor above `poorAbove`. */
  field: {
    days: 28,
    percentile: 75,
    lcp: { goodMax: 2500, poorAbove: 4000 },
    inp: { goodMax: 200, poorAbove: 500 },
    cls: { goodMax: 0.1, poorAbove: 0.25 },
  },
  /** Lighthouse's score: good from 90, poor below 50. */
  lab: { goodMin: 90, poorBelow: 50 },
} as const;

type FieldName = "lcp" | "inp" | "cls";
type LabName = "lcp" | "cls" | "tbt" | "fcp";

const NAME: Record<string, string> = { lcp: "LCP", inp: "INP", cls: "CLS", tbt: "TBT", fcp: "FCP" };
const STRATEGY_LABEL: Record<SpeedStrategy, string> = { mobile: "no celular", desktop: "no computador" };
const VERDICT_LABEL: Record<MetricVerdict, string> = {
  good: "bom",
  needs_improvement: "precisa melhorar",
  poor: "ruim",
};
/** Which savings of a lab audit help each metric: the lab has no INP, so INP also looks at TBT. */
const SAVINGS: Record<string, string[]> = {
  lcp: ["LCP"],
  cls: ["CLS"],
  inp: ["INP", "TBT"],
  tbt: ["TBT"],
  fcp: ["FCP"],
};

/** A field metric judged by Google's limits: good up to and including the limit. */
export function fieldVerdict(name: FieldName, value: number): MetricVerdict {
  const limits = SPEED_LIMITS.field[name];
  if (value <= limits.goodMax) return "good";
  if (value <= limits.poorAbove) return "needs_improvement";
  return "poor";
}

/** A Lighthouse score (0 to 100) judged by its ranges. */
export function labVerdict(score: number): MetricVerdict {
  if (score >= SPEED_LIMITS.lab.goodMin) return "good";
  if (score >= SPEED_LIMITS.lab.poorBelow) return "needs_improvement";
  return "poor";
}

export type SpeedJudgement = {
  basis: "page" | "origin" | "lab" | null;
  verdict: MetricVerdict | null;
  /** The Core Web Vitals assessment: all good (INP may be missing), not all good, or no LCP or no CLS. */
  assessment: "passes" | "fails" | "no_data";
  field: { lcp: JudgedMetric | null; inp: JudgedMetric | null; cls: JudgedMetric | null } | null;
  lab: {
    score: number | null;
    verdict: MetricVerdict | null;
    lcp: JudgedMetric | null;
    cls: JudgedMetric | null;
    tbt: JudgedMetric | null;
    fcp: JudgedMetric | null;
  } | null;
  /** The metrics that are not good, the ones the hints help. */
  weak: string[];
  /** What the lab test points to for the weak metrics: for each in turn, the audit with the largest saving, until three. */
  hints: string[];
};

function judgedLab(metric: LabMetric | null): JudgedMetric | null {
  if (!metric) return null;
  return { value: metric.value, verdict: metric.score === null ? null : labVerdict(metric.score) };
}

function hintsOf(opportunities: LabOpportunity[], metricNames: string[], max = 3): string[] {
  const lists = metricNames.map((name) => {
    const keys = SAVINGS[name] ?? [];
    const saving = (item: LabOpportunity) =>
      Math.max(0, ...keys.map((key) => Number(item.savings[key as keyof LabOpportunity["savings"]]) || 0));
    return opportunities.filter((item) => saving(item) > 0).sort((a, b) => saving(b) - saving(a));
  });
  const out: LabOpportunity[] = [];
  for (let round = 0; out.length < max && lists.some((list) => list.length > round); round++) {
    for (const list of lists) {
      const item = list[round];
      if (item && out.length < max && !out.some((chosen) => chosen.id === item.id)) out.push(item);
    }
  }
  return out.map((item) => item.title);
}

/** The whole measurement judged: which data decides, the verdict per metric and overall, and what the lab test points to. */
export function judgeSpeed(result: SpeedMeasured): SpeedJudgement {
  let field: SpeedJudgement["field"] = null;
  let assessment: SpeedJudgement["assessment"] = "no_data";
  let fieldOverall: MetricVerdict | null = null;
  if (result.field && result.fieldSource !== "lab_only") {
    const judge = (name: FieldName, value: number | null): JudgedMetric | null =>
      value === null || !Number.isFinite(value) ? null : { value, verdict: fieldVerdict(name, value) };
    field = {
      lcp: judge("lcp", result.field.lcpMs),
      inp: judge("inp", result.field.inpMs),
      cls: judge("cls", result.field.cls),
    };
    if (field.lcp && field.cls) {
      const judged = [field.lcp, field.cls, ...(field.inp ? [field.inp] : [])];
      assessment = judged.every((metric) => metric.verdict === "good") ? "passes" : "fails";
      fieldOverall = judged.some((metric) => metric.verdict === "poor")
        ? "poor"
        : assessment === "passes"
          ? "good"
          : "needs_improvement";
    }
  }
  const lab: SpeedJudgement["lab"] = result.lab
    ? {
        score: result.lab.performanceScore,
        verdict: result.lab.performanceScore === null ? null : labVerdict(result.lab.performanceScore),
        lcp: judgedLab(result.lab.lcp),
        cls: judgedLab(result.lab.cls),
        tbt: judgedLab(result.lab.tbt),
        fcp: judgedLab(result.lab.fcp),
      }
    : null;

  let basis: SpeedJudgement["basis"] = null;
  let verdict: MetricVerdict | null = null;
  let weak: string[] = [];
  if (field && fieldOverall) {
    basis = result.fieldSource === "page" ? "page" : "origin";
    verdict = fieldOverall;
    weak = (["lcp", "inp", "cls"] as const).filter((name) => field[name] && field[name].verdict !== "good");
  } else if (lab?.verdict) {
    basis = "lab";
    verdict = lab.verdict;
    weak = (["lcp", "cls", "tbt", "fcp"] as const).filter((name) => lab[name]?.verdict && lab[name].verdict !== "good");
  }
  const hints = verdict && verdict !== "good" ? hintsOf(result.opportunities, weak) : [];
  return { basis, verdict, assessment, field, lab, weak, hints };
}

const number = (value: number, digits: number) =>
  value.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const short = (value: number, digits: number) =>
  value.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: digits });

/** A metric as a person reads it: seconds for the paints, milliseconds for the waits, CLS as it is. */
export function formatMetric(name: string, value: number): string {
  if (!Number.isFinite(value)) return "";
  if (name === "cls") return number(value, 2);
  if (name === "lcp" || name === "fcp") return `${number(value / 1000, 1)} s`;
  return `${number(Math.round(value), 0)} ms`;
}

/** A limit as Google writes it: 2,5 s and 4 s, 0,1 and 0,25, 200 ms. */
function formatLimit(name: string, value: number): string {
  if (name === "cls") return short(value, 2);
  if (name === "lcp" || name === "fcp") return `${short(value / 1000, 1)} s`;
  return `${short(value, 0)} ms`;
}

function boundText(name: FieldName, verdict: MetricVerdict | null): string {
  const limits = SPEED_LIMITS.field[name];
  if (verdict === "good") return `bom, até ${formatLimit(name, limits.goodMax)}`;
  if (verdict === "needs_improvement")
    return `precisa melhorar, acima de ${formatLimit(name, limits.goodMax)} e até ${formatLimit(name, limits.poorAbove)}`;
  return `ruim, acima de ${formatLimit(name, limits.poorAbove)}`;
}

function scoreText(score: number): string {
  const verdict = labVerdict(score);
  const { goodMin, poorBelow } = SPEED_LIMITS.lab;
  const range =
    verdict === "good"
      ? `boa, de ${goodMin} a 100`
      : verdict === "needs_improvement"
        ? `precisa melhorar, de ${poorBelow} a ${goodMin - 1}`
        : `ruim, abaixo de ${poorBelow}`;
  return `nota ${score} de 100 (${range})`;
}

/** The evidence of a slow page, from the measurement and Google's limits, with what the test points to. */
export function speedEvidence(result: SpeedMeasured, judgement: SpeedJudgement, label: string): string {
  const device = STRATEGY_LABEL[result.strategy];
  const hints = judgement.hints.length ? ` O teste do Google aponta: ${judgement.hints.join("; ")}.` : "";
  const { field, lab } = judgement;
  if ((judgement.basis === "page" || judgement.basis === "origin") && field) {
    const metrics = (["lcp", "inp", "cls"] as const).map((name) => {
      const metric = field[name];
      return metric
        ? `${NAME[name]} ${formatMetric(name, metric.value)} (${boundText(name, metric.verdict)})`
        : `${NAME[name]} sem dados suficientes`;
    });
    const day = result.analyzedAt ? result.analyzedAt.slice(0, 10) : null;
    const until = day ? ` até ${day}` : "";
    const whose = judgement.basis === "page" ? "a página" : "o site";
    const head = judgement.basis === "page" ? `${label}, ${device}` : `O site todo, ${device}`;
    const own = judgement.basis === "origin" ? ` ${label} não tem visitas suficientes para ter dados próprios.` : "";
    return `${head}: ${metrics.join(", ")}. Dados reais de quem visitou ${whose} com o Chrome nos ${SPEED_LIMITS.field.days} dias${until}, no percentil ${SPEED_LIMITS.field.percentile}.${own}${hints}`;
  }
  const values = lab
    ? (["lcp", "cls", "tbt"] as LabName[])
        .filter((name) => lab[name])
        .map((name) => {
          const metric = lab[name] as JudgedMetric;
          return `${NAME[name]} ${formatMetric(name, metric.value)}${metric.verdict ? ` (${VERDICT_LABEL[metric.verdict]})` : ""}`;
        })
    : [];
  const score = lab?.score ?? 0;
  return `${label}, ${device}: ${scoreText(score)} no teste de laboratório do Google, num aparelho simulado, sem dados reais suficientes da página e do site.${values.length ? ` ${values.join(", ")}.` : ""}${hints}`;
}

/** Why a measurement has no verdict, in plain words. */
function failureText(result: SpeedResult): string | null {
  if (result.outcome === "limit" || result.outcome === "error") return result.detail;
  const lab = result.lab;
  if (lab?.error) return `o teste de laboratório do Google deu erro (${lab.error})`;
  return "o Google não devolveu dados reais nem o teste de laboratório";
}

export type SpeedFinding = {
  id: "speed_poor" | "speed_needs_improvement";
  page: string | null;
  url: string | null;
  evidence: string;
};

/**
 * Each measurement as the report shows it, and the findings of the slow ones.
 * A verdict from the whole origin's data is said once per device, for the
 * site. `labelOf` names a page as the report does.
 */
export function speedFindings(
  results: SpeedResult[],
  labelOf: (url: string) => string,
): { reports: SpeedReport[]; findings: SpeedFinding[] } {
  const reports: SpeedReport[] = [];
  const findings: SpeedFinding[] = [];
  const siteSeen = new Set<string>();
  for (const result of results) {
    const label = labelOf(result.url);
    if (result.outcome !== "measured") {
      reports.push({
        url: result.url,
        strategy: result.strategy,
        outcome: result.outcome,
        basis: null,
        verdict: null,
        analyzedAt: null,
        field: null,
        lab: null,
        hints: [],
        detail: failureText(result),
      });
      continue;
    }
    const judgement = judgeSpeed(result);
    reports.push({
      url: result.url,
      strategy: result.strategy,
      outcome: "measured",
      basis: judgement.basis,
      verdict: judgement.verdict,
      analyzedAt: result.analyzedAt,
      field: judgement.field,
      lab: judgement.lab,
      hints: judgement.hints,
      detail: judgement.verdict ? null : failureText(result),
    });
    if (!judgement.verdict || judgement.verdict === "good") continue;
    const id = judgement.verdict === "poor" ? "speed_poor" : "speed_needs_improvement";
    const evidence = speedEvidence(result, judgement, label);
    if (judgement.basis === "origin") {
      const key = `${result.strategy}|${id}`;
      if (siteSeen.has(key)) continue;
      siteSeen.add(key);
      findings.push({ id, page: null, url: null, evidence });
    } else {
      findings.push({ id, page: label, url: result.url, evidence });
    }
  }
  return { reports, findings };
}

export { STRATEGY_LABEL };
