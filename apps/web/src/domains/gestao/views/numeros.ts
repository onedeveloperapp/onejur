/**
 * The firm's numbers (parity TR-051; ONE's `lib/numbers/lawsuits.ts`, carried as it was), as pure functions over the
 * one set behind all of them: each lawsuit the firm filed, grouped by a dimension on the server, each number with its
 * sample and the lawsuits behind it, no average, median or rate of fewer than five, and the cohorts by the month a
 * lawsuit was filed. What OneJur read and nobody checked is counted, and may be left out. General first (the owner,
 * 2026-12-05): no dimension of a module (the airline, the kind of problem) here; the module's cuts come with F13.
 */
import { CLAIM_KINDS, type ClaimKind } from "@onejur/rules/outcome";

/** What a judgment decided of one claim of the initial petition. */
export interface FactClaim {
  claim: ClaimKind;
  result: "concedido" | "negado";
  cents: number | null;
  /** The value is each claimant's. */
  perClaimant: boolean;
}

export type JudgmentResult = "procedente" | "parcial" | "improcedente";

export interface LawsuitRow {
  id: string;
  caseId: string;
  caseNumber: number | null;
  cnj: string;
  /** The area of the firm its case is in, by its id and its name. */
  areaId: string | null;
  area: string | null;
  court: string;
  comarca: string | null;
  /** The vara or juizado the court records. */
  unit: string | null;
  /** juizado or comum. */
  kind: string;
  filedOn: string;
  openedOn: string | null;
  result: JudgmentResult | null;
  judgedOn: string | null;
  judgedChecked: boolean;
  valueCents: number | null;
  settled: boolean;
  final: boolean;
  paidOn: string | null;
  closed: boolean;
  unchecked: number;
  isTest: boolean;
  /** What its judgment decided of each claim, and how many claimants it has. */
  claims: FactClaim[];
  claimants: number;
  /** What the settlement gave, in all, when the lawsuit ended in one with its value recorded. */
  settledCents: number | null;
  /** Who of the firm is its lawyer, by name; a lawsuit may have several. */
  lawyers: string[];
}

export const DIMENSIONS = ["area", "court", "comarca", "unit", "kind", "lawyer"] as const;
export type Dimension = (typeof DIMENSIONS)[number];
export const isDimension = (value: unknown): value is Dimension => (DIMENSIONS as readonly unknown[]).includes(value);

/** No average, median or rate of fewer than this many lawsuits. */
export const MIN_SAMPLE = 5;

const text = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null);
const DAY = /^\d{4}-\d{2}-\d{2}/u;
const whole = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.trunc(value)
    : typeof value === "string" && /^-?\d+$/u.test(value)
      ? Number(value)
      : null;

/** The claims a judgment decided, as the facts of a lawsuit keep them (`resultado-v2`, `pedidos-v2`). */
export function claimsOf(raw: unknown): FactClaim[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item): FactClaim[] => {
    if (typeof item !== "object" || item === null) return [];
    const claim = item as Record<string, unknown>;
    if (!(CLAIM_KINDS as readonly unknown[]).includes(claim.claim)) return [];
    if (claim.result !== "concedido" && claim.result !== "negado") return [];
    const cents = whole(claim.cents);
    return [
      {
        claim: claim.claim as ClaimKind,
        result: claim.result,
        cents: cents !== null && cents > 0 ? cents : null,
        perClaimant: claim.perClaimant === true || claim.per_claimant === true,
      },
    ];
  });
}

/** The set's rows as the database answers them (api.numbers_set); a row with no id or no day filed is left out. */
export function readLawsuitRows(raw: unknown): LawsuitRow[] {
  const rows = Array.isArray(raw) ? raw : [];
  return rows.flatMap((item): LawsuitRow[] => {
    if (typeof item !== "object" || item === null) return [];
    const row = item as Record<string, unknown>;
    const id = text(row.id);
    const filed = text(row.filed_on);
    if (!id || !filed || !DAY.test(filed)) return [];
    const result =
      row.result === "procedente" || row.result === "parcial" || row.result === "improcedente" ? row.result : null;
    const claimants = whole(row.claimants);
    const settledCents = whole(row.settled_cents);
    return [
      {
        id,
        caseId: text(row.case_id) ?? "",
        caseNumber: whole(row.case_number),
        cnj: text(row.cnj) ?? "",
        areaId: text(row.area_id),
        area: text(row.area),
        court: text(row.court) ?? "",
        comarca: text(row.comarca),
        unit: text(row.unit),
        kind: text(row.kind) ?? "",
        filedOn: filed.slice(0, 10),
        openedOn: text(row.opened_on)?.slice(0, 10) ?? null,
        result,
        judgedOn: text(row.judged_on)?.slice(0, 10) ?? null,
        judgedChecked: row.judged_checked === true,
        valueCents: whole(row.value_cents),
        settled: row.settled === true,
        final: row.final === true,
        paidOn: text(row.paid_on)?.slice(0, 10) ?? null,
        closed: row.closed === true,
        unchecked: whole(row.unchecked) ?? 0,
        isTest: row.is_test === true,
        claims: claimsOf(row.claims),
        claimants: claimants !== null && claimants > 0 ? claimants : 1,
        settledCents: settledCents !== null && settledCents > 0 ? settledCents : null,
        lawyers: Array.isArray(row.lawyers)
          ? row.lawyers.filter((name): name is string => typeof name === "string" && name.trim() !== "")
          : [],
      },
    ];
  });
}

const days = (from: string, to: string): number =>
  Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);

/** The median of a list, or null with fewer than the sample. */
export function median(values: readonly number[]): number | null {
  if (values.length < MIN_SAMPLE) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle]! : Math.round((sorted[middle - 1]! + sorted[middle]!) / 2);
}

/** A value at a share of a sorted list, between its neighbours. */
const at = (sorted: readonly number[], share: number): number => {
  const position = (sorted.length - 1) * share;
  const below = Math.floor(position);
  const above = Math.ceil(position);
  return Math.round(sorted[below]! + (sorted[above]! - sorted[below]!) * (position - below));
};

/** Where the middle half of a list lies (its quartiles) and its median; null with fewer than the sample. */
export function quartiles(values: readonly number[]): { low: number; median: number; high: number } | null {
  if (values.length < MIN_SAMPLE) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return { low: at(sorted, 0.25), median: median(sorted)!, high: at(sorted, 0.75) };
}

/**
 * The margin of a median at 95% confidence: the two values of the sample between which the median of all lawsuits
 * like these lies, by the ranks the binomial gives (nothing assumed of the times' shape). Null with fewer than the
 * sample, or while the sample is too small for those ranks to fall inside it.
 */
export function medianInterval(values: readonly number[]): { low: number; high: number } | null {
  const n = values.length;
  if (n < MIN_SAMPLE) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const spread = (1.96 * Math.sqrt(n)) / 2;
  const lower = Math.round(n / 2 - spread);
  const upper = Math.round(1 + n / 2 + spread);
  if (lower < 1 || upper > n) return null;
  return { low: sorted[lower - 1]!, high: sorted[upper - 1]! };
}

/** A judgment the numbers count: any, or only one a person checked. */
const judgment = (row: LawsuitRow, checkedOnly: boolean) =>
  row.result && (!checkedOnly || row.judgedChecked) ? row.result : null;

export interface Stats {
  key: string;
  lawsuits: number;
  judged: number;
  won: number;
  partial: number;
  lost: number;
  settled: number;
  /** Won in whole or in part, of the judged; null with fewer than the sample. */
  successRate: number | null;
  valuePerClaimant: number | null;
  daysToJudgment: number | null;
  daysToMoney: number | null;
  /** The firm's own time: from the case opening to the filing. */
  daysToFiling: number | null;
  /** The margin of the days to the judgment, at 95% confidence; null while the sample is too small for one. */
  judgmentRange: { low: number; high: number } | null;
  /** The settlements with their value, per claimant: how many, the median and the middle half. */
  settlements: number;
  settlementRange: { low: number; median: number; high: number } | null;
  unchecked: number;
  ids: string[];
}

export function statsOf(key: string, rows: readonly LawsuitRow[], checkedOnly: boolean): Stats {
  const judged = rows.filter((row) => judgment(row, checkedOnly) !== null);
  const won = judged.filter((row) => judgment(row, checkedOnly) === "procedente").length;
  const partial = judged.filter((row) => judgment(row, checkedOnly) === "parcial").length;
  const values = judged
    .filter((row) => judgment(row, checkedOnly) !== "improcedente" && row.valueCents !== null && row.valueCents > 0)
    .map((row) => row.valueCents!);
  const toJudgment = judged.filter((row) => row.judgedOn).map((row) => days(row.filedOn, row.judgedOn!));
  const settledValues = rows
    .filter((row) => row.settled && row.settledCents !== null)
    .map((row) => Math.round(row.settledCents! / Math.max(row.claimants, 1)));
  return {
    key,
    lawsuits: rows.length,
    judged: judged.length,
    won,
    partial,
    lost: judged.length - won - partial,
    settled: rows.filter((row) => row.settled).length,
    successRate: judged.length >= MIN_SAMPLE ? (won + partial) / judged.length : null,
    valuePerClaimant:
      values.length >= MIN_SAMPLE ? Math.round(values.reduce((acc, value) => acc + value, 0) / values.length) : null,
    daysToJudgment: median(toJudgment),
    judgmentRange: medianInterval(toJudgment),
    settlements: settledValues.length,
    settlementRange: quartiles(settledValues),
    daysToMoney: median(rows.filter((row) => row.paidOn).map((row) => days(row.filedOn, row.paidOn!))),
    daysToFiling: median(
      rows.filter((row) => row.openedOn).map((row) => Math.max(days(row.openedOn!, row.filedOn), 0)),
    ),
    unchecked: rows.reduce((acc, row) => acc + row.unchecked, 0),
    ids: rows.map((row) => row.id),
  };
}

const keyOf = (row: LawsuitRow, dimension: Exclude<Dimension, "lawyer">): string =>
  (dimension === "area"
    ? row.areaId
    : dimension === "court"
      ? row.court
      : dimension === "comarca"
        ? row.comarca
        : dimension === "unit"
          ? row.unit
          : row.kind) ?? "";

/** The key of each group a lawsuit counts in: one, or each of its lawyers; "" for what was not recorded. */
export function keysOf(row: LawsuitRow, dimension: Dimension): string[] {
  if (dimension === "lawyer") return row.lawyers.length > 0 ? [...new Set(row.lawyers)] : [""];
  return [keyOf(row, dimension)];
}

/** How the judgments decided one claim: of the judged lawsuits that decided it, how many granted and for how much. */
export interface ClaimStats {
  claim: ClaimKind;
  /** The judged lawsuits whose judgment decided this claim. */
  decided: number;
  granted: number;
  /** Granted, of the decided; null with fewer than the sample. */
  grantRate: number | null;
  /** The median value granted per claimant; null with fewer than the sample of values. */
  valuePerClaimant: number | null;
  ids: string[];
}

/** Each claim the judgments decided, in the order of the kinds, those no judgment decided left out. */
export function claimStats(rows: readonly LawsuitRow[], checkedOnly: boolean): ClaimStats[] {
  return CLAIM_KINDS.flatMap((kind): ClaimStats[] => {
    const decided = rows.flatMap((row) => {
      if (!judgment(row, checkedOnly)) return [];
      const claim = row.claims.find((item) => item.claim === kind);
      return claim ? [{ row, claim }] : [];
    });
    if (decided.length === 0) return [];
    const granted = decided.filter((item) => item.claim.result === "concedido");
    const values = granted
      .filter((item) => item.claim.cents !== null)
      .map((item) =>
        item.claim.perClaimant
          ? (item.claim.cents as number)
          : Math.round((item.claim.cents as number) / Math.max(item.row.claimants, 1)),
      );
    return [
      {
        claim: kind,
        decided: decided.length,
        granted: granted.length,
        grantRate: decided.length >= MIN_SAMPLE ? granted.length / decided.length : null,
        valuePerClaimant: median(values),
        ids: decided.map((item) => item.row.id),
      },
    ];
  });
}

/** The rows of a period: filed from `from` to `to`, both optional. */
export const withinPeriod = (rows: readonly LawsuitRow[], from: string | null, to: string | null): LawsuitRow[] =>
  rows.filter((row) => (!from || row.filedOn >= from) && (!to || row.filedOn <= to));

/** Each group of a dimension with its numbers, the largest first; a group with no key is "" (not recorded). */
export function groupStats(rows: readonly LawsuitRow[], dimension: Dimension, checkedOnly: boolean): Stats[] {
  const groups = new Map<string, LawsuitRow[]>();
  for (const row of rows) {
    for (const key of keysOf(row, dimension)) groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups.entries()]
    .map(([key, list]) => statsOf(key, list, checkedOnly))
    .sort((a, b) => b.lawsuits - a.lawsuits || a.key.localeCompare(b.key));
}

/** The lawsuits of one group of a dimension, as the group counts them (a lawyer's include those shared with others). */
export function rowsOfGroup(rows: readonly LawsuitRow[], dimension: Dimension, key: string): LawsuitRow[] {
  return rows.filter((row) => keysOf(row, dimension).includes(key));
}

export interface Cohort {
  month: string;
  filed: number;
  judged: number;
  final: number;
  executing: number;
  paid: number;
  closed: number;
  success: number;
  lost: number;
}

/** The cohorts by the month a lawsuit was filed, the latest first. */
export function cohorts(rows: readonly LawsuitRow[], checkedOnly: boolean): Cohort[] {
  const months = new Map<string, LawsuitRow[]>();
  for (const row of rows) months.set(row.filedOn.slice(0, 7), [...(months.get(row.filedOn.slice(0, 7)) ?? []), row]);
  return [...months.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([month, list]) => ({
      month,
      filed: list.length,
      judged: list.filter((row) => judgment(row, checkedOnly) !== null).length,
      final: list.filter((row) => row.final).length,
      executing: list.filter((row) => row.final && !row.paidOn).length,
      paid: list.filter((row) => row.paidOn !== null).length,
      closed: list.filter((row) => row.closed).length,
      success: list.filter((row) => {
        const result = judgment(row, checkedOnly);
        return result === "procedente" || result === "parcial" || row.settled;
      }).length,
      lost: list.filter((row) => judgment(row, checkedOnly) === "improcedente").length,
    }));
}

export interface Margin {
  caseId: string;
  caseNumber: number | null;
  feesCents: number;
  costsCents: number;
  marginCents: number;
}

/** The margins of the cases (api.numbers_margins); null for who does not read the books, or an answer that is none. */
export function readMargins(raw: unknown): Margin[] | null {
  if (!Array.isArray(raw)) return null;
  return raw.flatMap((item): Margin[] => {
    if (typeof item !== "object" || item === null) return [];
    const row = item as Record<string, unknown>;
    const caseId = text(row.case_id);
    if (!caseId) return [];
    return [
      {
        caseId,
        caseNumber: whole(row.case_number),
        feesCents: whole(row.fees_cents) ?? 0,
        costsCents: whole(row.costs_cents) ?? 0,
        marginCents: whole(row.margin_cents) ?? 0,
      },
    ];
  });
}

export interface ProjectedMonth {
  /** "YYYY-MM": the month a judgment is expected in; the first is this month, holding what is already past due. */
  month: string;
  judgments: number;
  /** The judgments expected won in whole or in part, by each court's own rate: a figure with one decimal. */
  wins: number;
}

export interface Projection {
  months: ProjectedMonth[];
  /** Lawsuits waiting for judgment that the firm's history cannot project (fewer than the sample in their court). */
  unprojected: number;
}

const addDays = (day: string, count: number): string =>
  new Date(Date.parse(`${day}T12:00:00Z`) + count * 86_400_000).toISOString().slice(0, 10);

/**
 * The judgments and wins of the months ahead, from the firm's own history: each lawsuit still waiting for its
 * judgment (none, no settlement, its case not ended) expects it the median days after its filing its court took, and
 * wins it by the rate its court gave; a court with fewer than the sample judged projects nothing of its lawsuits,
 * which are counted apart. A judgment already past its expected day is counted in this month. An estimate of the
 * firm's own numbers, never a promise of a result.
 */
export function winsProjection(
  rows: readonly LawsuitRow[],
  checkedOnly: boolean,
  today: string,
  monthsAhead = 6,
): Projection {
  const byCourt = new Map<string, LawsuitRow[]>();
  for (const row of rows) byCourt.set(row.court, [...(byCourt.get(row.court) ?? []), row]);
  const courtStats = new Map([...byCourt.entries()].map(([court, list]) => [court, statsOf(court, list, checkedOnly)]));
  const first = today.slice(0, 7);
  const months: ProjectedMonth[] = Array.from({ length: monthsAhead }, (_, index) => {
    const date = new Date(Date.UTC(Number(first.slice(0, 4)), Number(first.slice(5, 7)) - 1 + index, 1));
    return { month: date.toISOString().slice(0, 7), judgments: 0, wins: 0 };
  });
  let unprojected = 0;
  for (const row of rows) {
    if (judgment(row, checkedOnly) !== null || row.result !== null || row.settled || row.closed) continue;
    const stats = courtStats.get(row.court);
    if (!stats || stats.daysToJudgment === null || stats.successRate === null) {
      unprojected += 1;
      continue;
    }
    const expected = addDays(row.filedOn, stats.daysToJudgment).slice(0, 7);
    const slot = months.find((month) => month.month === (expected < first ? first : expected));
    if (!slot) continue;
    slot.judgments += 1;
    slot.wins += stats.successRate;
  }
  return {
    months: months.map((month) => ({ ...month, wins: Math.round(month.wins * 10) / 10 })),
    unprojected,
  };
}

/** The spreadsheet of a dimension's groups, as the page counts them: one line per group, separated by semicolons. */
export function numbersSheet(
  groups: readonly Stats[],
  label: (key: string) => string,
  header: readonly string[],
): string {
  const cell = (value: string | number | null) => {
    const said = value === null ? "" : String(value);
    return /[";\n]/u.test(said) ? `"${said.replace(/"/gu, '""')}"` : said;
  };
  const lines = [header.map(cell).join(";")];
  for (const group of groups) {
    lines.push(
      [
        label(group.key),
        group.lawsuits,
        group.judged,
        group.won,
        group.partial,
        group.lost,
        group.settled,
        group.successRate === null ? null : Math.round(group.successRate * 1000) / 10,
        group.valuePerClaimant === null ? null : (group.valuePerClaimant / 100).toFixed(2),
        group.daysToJudgment,
        group.settlementRange === null ? null : (group.settlementRange.median / 100).toFixed(2),
        group.daysToFiling,
        group.daysToMoney,
      ]
        .map(cell)
        .join(";"),
    );
  }
  return `${lines.join("\n")}\n`;
}
