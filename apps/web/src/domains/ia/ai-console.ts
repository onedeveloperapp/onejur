// What the operator's console of AI reads (parity IA-008, IA-016, IA-017, IA-020, IA-071 to IA-073; D43: counts and
// cost, never an answer), read from the jsonb admin answers into the shapes the page draws, and the pure rules of how
// it says them: a cost in micros of a dollar in dollars and, with the operator's exchange rate, in reais; the days of
// a window with the days that cost nothing filled in; the share of a task's answers approved as they came.

import { LOCALE } from "@onejur/content";
export interface SpendDay {
  day: string;
  cost: number;
  calls: number;
  unpriced: number;
}

export interface SpendFirm {
  id: string;
  name: string;
  cost: number;
  calls: number;
  unpriced: number;
  days: SpendDay[];
}

export interface SpendTask {
  task: string;
  name: string;
  cost: number;
  calls: number;
  unpriced: number;
}

export interface SpendModel {
  model: string;
  cost: number;
  calls: number;
  unpriced: number;
  tokensIn: number;
  tokensOut: number;
}

export interface AiSpend {
  from: string;
  to: string;
  usdBrl: number | null;
  days: SpendDay[];
  firms: SpendFirm[];
  tasks: SpendTask[];
  models: SpendModel[];
}

export interface ProviderHealth {
  provider: string;
  downSince: string | null;
  lastCode: string | null;
  checkedAt: string | null;
  /** Whether production holds the provider's key: null until the worker of production said. */
  hasKey: boolean | null;
  inForce: number;
}

export type Ceiling = "autonomous" | "sampled" | "approval";

export interface ConsoleTask {
  key: string;
  name: string;
  shadow: boolean;
  active: boolean;
  revisable: boolean;
  ceiling: Ceiling;
  ceilingPercent: number | null;
  general: { version: number; model: string; effort: string | null } | null;
  modules: { module: string; version: number; model: string }[];
  versions: number;
}

export interface ConsoleDecision {
  key: string;
  stage: string;
  task: string | null;
  moduleKey: string | null;
  held: boolean;
  heldNote: string | null;
  heldAt: string | null;
}

export interface Accuracy {
  task: string;
  approved: number;
  edited: number;
  rejected: number;
  returned: number;
}

export interface ModelPrice {
  model: string;
  in: number;
  out: number;
  cacheRead: number | null;
  cacheWrite: number | null;
  longContext: { aboveTokensIn: number; in: number; out: number } | null;
  changes: { from: string; in: number | null; out: number | null }[];
  source: string | null;
  checkedOn: string | null;
}

export interface ExecutorCheck {
  id: string;
  firm: string;
  status: "waiting" | "done" | "failed";
  code: string | null;
  requestedAt: string;
  finishedAt: string | null;
  model: string | null;
  cost: number | null;
  /** False when the run's model has no price: its cost is unknown, never zero. */
  priced: boolean | null;
  ms: number | null;
}

export interface AiConsole {
  checks: ExecutorCheck[];
  firms: { id: string; name: string; test: boolean }[];
  providers: ProviderHealth[];
  tasks: ConsoleTask[];
  decisions: ConsoleDecision[];
  accuracy: Accuracy[];
  prices: ModelPrice[];
  usdBrl: number | null;
}

export interface FirmAiMonth {
  month: string;
  cost: number;
  calls: number;
  unpriced: number;
  /** The share of the AI its plan includes used in the month, in percent; null when the plan names no quota. */
  share: number | null;
  usdBrl: number | null;
  days: SpendDay[];
}

type Raw = Record<string, unknown>;

function obj(value: unknown): Raw {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : {};
}

function list(value: unknown): Raw[] {
  return Array.isArray(value) ? value.map(obj) : [];
}

function num(value: unknown): number {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(n) ? n : 0;
}

function numOrNull(value: unknown): number | null {
  if (typeof value !== "number" && (typeof value !== "string" || value === "")) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function strOrNull(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

function day(raw: Raw): SpendDay {
  return { day: str(raw.day), cost: num(raw.cost), calls: num(raw.calls), unpriced: num(raw.unpriced) };
}

const CEILINGS: readonly Ceiling[] = ["autonomous", "sampled", "approval"];

function ceiling(value: unknown): Ceiling {
  return CEILINGS.includes(value as Ceiling) ? (value as Ceiling) : "autonomous";
}

/** The cost of the last days, as admin.ai_spend answers it. */
export function readSpend(value: unknown): AiSpend {
  const raw = obj(value);
  return {
    from: str(raw.from),
    to: str(raw.to),
    usdBrl: numOrNull(raw.usd_brl),
    days: list(raw.days).map(day),
    firms: list(raw.firms).map((f) => ({
      id: str(f.id),
      name: str(f.name),
      cost: num(f.cost),
      calls: num(f.calls),
      unpriced: num(f.unpriced),
      days: list(f.days).map(day),
    })),
    tasks: list(raw.tasks).map((t) => ({
      task: str(t.task),
      name: str(t.name) || str(t.task),
      cost: num(t.cost),
      calls: num(t.calls),
      unpriced: num(t.unpriced),
    })),
    models: list(raw.models).map((m) => ({
      model: str(m.model),
      cost: num(m.cost),
      calls: num(m.calls),
      unpriced: num(m.unpriced),
      tokensIn: num(m.tokens_in),
      tokensOut: num(m.tokens_out),
    })),
  };
}

/** The console, as admin.ai_console answers it; the prices sorted by model. */
export function readConsole(value: unknown): AiConsole {
  const raw = obj(value);
  const prices = obj(raw.prices);
  return {
    checks: list(raw.checks).map((c) => ({
      id: str(c.id),
      firm: str(c.firm),
      status: c.status === "done" || c.status === "failed" ? c.status : "waiting",
      code: strOrNull(c.code),
      requestedAt: str(c.requested_at),
      finishedAt: strOrNull(c.finished_at),
      model: strOrNull(c.model),
      cost: numOrNull(c.cost),
      priced: typeof c.priced === "boolean" ? c.priced : null,
      ms: numOrNull(c.ms),
    })),
    firms: list(raw.firms).map((f) => ({ id: str(f.id), name: str(f.name), test: f.test === true })),
    providers: list(raw.providers).map((p) => ({
      provider: str(p.provider),
      downSince: strOrNull(p.down_since),
      lastCode: strOrNull(p.last_code),
      checkedAt: strOrNull(p.checked_at),
      hasKey: typeof p.has_key === "boolean" ? p.has_key : null,
      inForce: num(p.in_force),
    })),
    tasks: list(raw.tasks).map((t) => {
      const general = t.general ? obj(t.general) : null;
      return {
        key: str(t.key),
        name: str(t.name) || str(t.key),
        shadow: t.shadow === true,
        active: t.active !== false,
        revisable: t.revisable === true,
        ceiling: ceiling(t.ceiling),
        ceilingPercent: numOrNull(t.ceiling_percent),
        general: general
          ? { version: num(general.version), model: str(general.model), effort: strOrNull(general.effort) }
          : null,
        modules: list(t.modules).map((m) => ({ module: str(m.module), version: num(m.version), model: str(m.model) })),
        versions: num(t.versions),
      };
    }),
    decisions: list(raw.decisions).map((d) => ({
      key: str(d.key),
      stage: str(d.stage),
      task: strOrNull(d.task),
      moduleKey: strOrNull(d.module_key),
      held: d.held === true,
      heldNote: strOrNull(d.held_note),
      heldAt: strOrNull(d.held_at),
    })),
    accuracy: list(raw.accuracy).map((a) => ({
      task: str(a.task),
      approved: num(a.approved),
      edited: num(a.edited),
      rejected: num(a.rejected),
      returned: num(a.returned),
    })),
    prices: Object.keys(prices)
      .sort()
      .map((model) => {
        const p = obj(prices[model]);
        const long = p.longContext ? obj(p.longContext) : null;
        return {
          model,
          in: num(p.in),
          out: num(p.out),
          cacheRead: numOrNull(p.cacheRead),
          cacheWrite: numOrNull(p.cacheWrite),
          longContext: long ? { aboveTokensIn: num(long.aboveTokensIn), in: num(long.in), out: num(long.out) } : null,
          changes: list(p.changes).map((c) => ({ from: str(c.from), in: numOrNull(c.in), out: numOrNull(c.out) })),
          source: strOrNull(p.source),
          checkedOn: strOrNull(p.checkedOn),
        };
      }),
    usdBrl: numOrNull(raw.usd_brl),
  };
}

/** A firm's month, as admin.firm_ai_month answers it. */
export function readFirmMonth(value: unknown): FirmAiMonth {
  const raw = obj(value);
  return {
    month: str(raw.month),
    cost: num(raw.cost),
    calls: num(raw.calls),
    unpriced: num(raw.unpriced),
    share: numOrNull(raw.share),
    usdBrl: numOrNull(raw.usd_brl),
    days: list(raw.days).map(day),
  };
}

const USD = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "USD" });
const BRL = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "BRL" });

/** A cost in micros of a dollar, in dollars; a cost under a cent is said as such, never as zero. */
export function dollars(micros: number): string {
  if (micros > 0 && micros < 10_000) return `< ${USD.format(0.01)}`;
  return USD.format(micros / 1_000_000);
}

/** The same cost in reais by the operator's exchange rate; null with no rate written. */
export function reais(micros: number, rate: number | null): string | null {
  if (rate === null || rate <= 0) return null;
  const value = (micros / 1_000_000) * rate;
  if (value > 0 && value < 0.01) return `< ${BRL.format(0.01)}`;
  return BRL.format(value);
}

/** Every day from `from` to `to` (YYYY-MM-DD), the days with no cost filled in with zeros. */
export function everyDay(days: SpendDay[], from: string, to: string): SpendDay[] {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return days;
  const byDay = new Map(days.map((d) => [d.day, d]));
  const out: SpendDay[] = [];
  for (let at = start; at <= end; at += 86_400_000) {
    const key = new Date(at).toISOString().slice(0, 10);
    out.push(byDay.get(key) ?? { day: key, cost: 0, calls: 0, unpriced: 0 });
  }
  return out;
}

/** The share of a task's answers a person approved as they came, in whole percent; null with none decided. */
export function approvedAsCame(a: Accuracy): number | null {
  const decided = a.approved + a.edited + a.rejected + a.returned;
  return decided ? Math.round((a.approved * 100) / decided) : null;
}
