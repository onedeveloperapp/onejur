/**
 * Resultados por canal (docs/PLANO.md F12; parity MK-036 to MK-038; ONE's `lib/marketing/results.ts`, carried as it
 * was): what each channel brought the firm in fees and what each case it closed cost. Pure: the database counts
 * (api.marketing_results), this reads its answer and says each number, so the page draws and never decides.
 */

/** The channels of a case, in the order the page lists them: the colour of each follows it, never its rank. */
export const RESULT_CHANNELS = [
  "ads",
  "referral",
  "organic",
  "site",
  "returning_client",
  "agency",
  "other",
  "none",
] as const;
export type ResultChannel = (typeof RESULT_CHANNELS)[number];

/** The channels a cost of marketing is given: Indicação and Cliente que voltou never get one (Estatuto, art. 34, IV). */
export const COST_CHANNELS = ["ads", "organic", "general"] as const;
export type CostChannel = (typeof COST_CHANNELS)[number];
export const isCostChannel = (value: unknown): value is CostChannel =>
  typeof value === "string" && (COST_CHANNELS as readonly string[]).includes(value);

/** The spans the page offers: the last whole month, the last three, the last twelve. */
export const RESULT_SPANS = [1, 3, 12] as const;
export type ResultSpan = (typeof RESULT_SPANS)[number];

export interface ChannelRow {
  key: ResultChannel;
  leads: number;
  /** Of the period's leads, those whose card became a case. */
  leadsWon: number;
  cases: number;
  receivedCents: number;
  openCents: number;
  /** The confirmed cost of the period; null for a channel that never has one. */
  costCents: number | null;
}

export interface CostItem {
  /** Its row of channels, null while OneJur has not looked at it yet. */
  row: string | null;
  kind: "bill" | "entry";
  id: string;
  payee: string | null;
  description: string | null;
  cents: number;
  day: string;
  /** The day a bill was paid, when it was; an entry's is its day. */
  paidOn: string | null;
  /** A bill's state; an entry is always paid. */
  status: string;
  proposed: CostChannel | null;
  proposedBy: "history" | "vendor" | "ai" | null;
  reason: string | null;
  /** OneJur read it three times and could not propose. */
  failed: boolean;
  /** Given by a person (the costs already with a channel). */
  channel: CostChannel | null;
  who: string | null;
  at: string | null;
}

/** What the channel of a bill of marketing says on a page of bills (MK-038, FI-084): api.marketing_bill_channels. */
export interface BillChannel {
  bill: string;
  proposed: CostChannel | null;
  proposed_by: "history" | "vendor" | "ai" | null;
  reason: string | null;
  failed: boolean;
  channel: CostChannel | null;
  who: string | null;
  at: string | null;
}

export interface ResultArea {
  id: string;
  name: string;
  module: boolean;
}

export interface ChannelResults {
  /** compareMoney: the books were open all through the span before, so its money is compared; else it is left out. */
  period: { first: string; last: string; months: ResultSpan; before: string; compareMoney: boolean };
  areas: ResultArea[];
  area: ResultArea | null;
  channels: ChannelRow[];
  totals: {
    receivedCents: number;
    receivedBeforeCents: number;
    openCents: number;
    cases: number;
    casesBefore: number;
    leads: number;
    leadsBefore: number;
    /** The firm's test cases opened in the period, which no count holds: said once, so a zero is understood. */
    testCases: number;
  };
  costs: {
    totalCents: number;
    beforeCents: number;
    adsCents: number;
    organicCents: number;
    generalCents: number;
    waitingCents: number;
  };
  /** The costs of the last year with no channel; of them, those that wait for a person (OneJur proposed, or could not). */
  waitingCount: number;
  waitingPerson: number;
  waiting: CostItem[];
  done: CostItem[];
  mayConfirm: boolean;
}

/** What the page reads: the results, or why there are none for this person. */
export type ResultsRead =
  { access: "ready"; results: ChannelResults } | { access: "none" } | { access: "closed"; decides: boolean };

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const whole = (value: unknown): number => {
  const number = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(number) ? Math.round(number) : 0;
};
const text = (value: unknown): string | null => (typeof value === "string" && value.trim() !== "" ? value : null);
const isChannel = (value: unknown): value is ResultChannel =>
  typeof value === "string" && (RESULT_CHANNELS as readonly string[]).includes(value);
const costChannel = (value: unknown): CostChannel | null => (isCostChannel(value) ? value : null);
const isDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(value);

function itemOf(raw: unknown): CostItem | null {
  const item = record(raw);
  const id = text(item.id);
  const kind = item.kind === "bill" || item.kind === "entry" ? item.kind : null;
  if (!id || !kind || !isDay(item.day)) return null;
  const by = item.proposed_by;
  return {
    row: text(item.row),
    kind,
    id,
    payee: text(item.payee),
    description: text(item.description),
    cents: whole(item.cents),
    day: item.day,
    paidOn: isDay(item.paid_on) ? item.paid_on : null,
    status: text(item.status) ?? "open",
    proposed: costChannel(item.proposed),
    proposedBy: by === "history" || by === "vendor" || by === "ai" ? by : null,
    reason: text(item.reason),
    failed: item.failed === true,
    channel: costChannel(item.channel),
    who: text(item.who),
    at: text(item.at),
  };
}

function areaOf(raw: unknown): ResultArea | null {
  const area = record(raw);
  const id = text(area.id);
  const name = text(area.name);
  return id && name ? { id, name, module: area.module === true } : null;
}

/** The database's answer as the page reads it; null when it is not one (a failed read is never an empty page). */
export function resultsOf(raw: unknown): ResultsRead | null {
  const answer = record(raw);
  if (answer.access === "none") return { access: "none" };
  if (answer.access === "closed") return { access: "closed", decides: answer.decides === true };
  if (answer.access !== "ready") return null;
  const period = record(answer.period);
  const months = whole(period.months);
  if (!isDay(period.first) || !isDay(period.last) || !isDay(period.before)) return null;
  if (!(RESULT_SPANS as readonly number[]).includes(months)) return null;
  if (!Array.isArray(answer.channels)) return null;
  const totals = record(answer.totals);
  const costs = record(answer.costs);
  const items = record(answer.items);
  return {
    access: "ready",
    results: {
      period: {
        first: period.first,
        last: period.last,
        months: months as ResultSpan,
        before: period.before,
        compareMoney: period.compare_money === true,
      },
      areas: (Array.isArray(answer.areas) ? answer.areas : []).map(areaOf).filter((area) => area !== null),
      area: areaOf(answer.area),
      channels: answer.channels
        .map((value) => record(value))
        .filter((value) => isChannel(value.key))
        .map((value) => ({
          key: value.key as ResultChannel,
          leads: whole(value.leads),
          leadsWon: whole(value.leads_won),
          cases: whole(value.cases),
          receivedCents: whole(value.received),
          openCents: whole(value.open),
          costCents: value.cost === null || value.cost === undefined ? null : whole(value.cost),
        })),
      totals: {
        receivedCents: whole(totals.received),
        receivedBeforeCents: whole(totals.received_before),
        openCents: whole(totals.open),
        cases: whole(totals.cases),
        casesBefore: whole(totals.cases_before),
        leads: whole(totals.leads),
        leadsBefore: whole(totals.leads_before),
        testCases: whole(totals.test_cases),
      },
      costs: {
        totalCents: whole(costs.total),
        beforeCents: whole(costs.before),
        adsCents: whole(costs.ads),
        organicCents: whole(costs.organic),
        generalCents: whole(costs.general),
        waitingCents: whole(costs.waiting),
      },
      waitingCount: whole(items.waiting_count),
      waitingPerson: whole(items.waiting_person),
      waiting: (Array.isArray(items.waiting) ? items.waiting : []).map(itemOf).filter((item) => item !== null),
      done: (Array.isArray(items.done) ? items.done : []).map(itemOf).filter((item) => item !== null),
      mayConfirm: record(answer.may).confirm === true,
    },
  };
}

/** What the address asks: the span (`?periodo=3`), the area (`?area=`), the costs' panel (`?custos=1`). */
export interface ResultsAddress {
  span: ResultSpan;
  area: string | null;
  costs: boolean;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const first = (value: string | string[] | undefined): string | undefined => (Array.isArray(value) ? value[0] : value);

/** The span the address asks, the last whole month when it asks none or another. */
export function spanOf(value: string | undefined): ResultSpan {
  const asked = Number(value);
  return (RESULT_SPANS as readonly number[]).includes(asked) ? (asked as ResultSpan) : 1;
}

export function resultsAddressOf(params: Record<string, string | string[] | undefined>): ResultsAddress {
  const area = first(params.area) ?? "";
  return {
    span: spanOf(first(params.periodo)),
    area: UUID.test(area) ? area : null,
    costs: first(params.custos) === "1",
  };
}

/** The page's address with a change, the defaults left out. */
export function resultsHref(address: ResultsAddress, change: Partial<ResultsAddress>): string {
  const next = { ...address, ...change };
  const query = new URLSearchParams();
  if (next.span !== 1) query.set("periodo", String(next.span));
  if (next.area) query.set("area", next.area);
  if (next.costs) query.set("custos", "1");
  const tail = query.toString();
  return tail ? `/marketing/resultados?${tail}` : "/marketing/resultados";
}

/** Words of the marketing catalog with their values. */
export interface Said {
  key: string;
  values?: Record<string, string | number>;
}

/** The key of a channel's name: as the Funil names an origin, and "Sem origem" for a case with none. */
export const channelNameKey = (key: ResultChannel): string =>
  key === "none" ? "res.channel.none" : key === "agency" ? "res.channel.agency" : `origin.${key}`;

/** The key of a cost's channel's name. */
export const COST_CHANNEL_KEY: Record<CostChannel, string> = {
  ads: "origin.ads",
  organic: "origin.organic",
  general: "cost.channel.general",
};

/** Whether a case's channel may have a cost of marketing at all. */
export const takesCost = (key: ResultChannel): key is "ads" | "organic" => key === "ads" || key === "organic";

/**
 * What a channel's row says of its cost and of its cost per case closed. A referral or a client who came back never
 * has a cost; a channel with no cost given says so, never R$ 0,00 per case; with an area chosen, the costs are the
 * whole firm's and are not divided by an area's cases.
 */
export function channelCost(
  row: ChannelRow,
  areaChosen: boolean,
  money: (cents: number) => string,
): { cost: Said; perCase: Said } {
  if (!takesCost(row.key)) {
    const none = row.key === "none" || row.key === "other";
    return {
      cost: { key: none ? "res.cost.no_channel" : "res.cost.never" },
      perCase: { key: "res.per_case.not_applicable" },
    };
  }
  if (areaChosen) return { cost: { key: "res.cost.firm_wide" }, perCase: { key: "res.cost.firm_wide" } };
  const cents = row.costCents ?? 0;
  if (cents <= 0) return { cost: { key: "res.cost.none_given" }, perCase: { key: "res.per_case.no_cost" } };
  if (row.cases === 0) {
    return { cost: { key: "res.money", values: { value: money(cents) } }, perCase: { key: "res.per_case.no_case" } };
  }
  return {
    cost: { key: "res.money", values: { value: money(cents) } },
    perCase: { key: "res.money", values: { value: money(Math.round(cents / row.cases)) } },
  };
}

/** The last day of the period, from the first day of its last month. */
function periodEnd(last: string): string {
  const [year, month] = last.split("-").map(Number);
  return new Date(Date.UTC(year ?? 1970, month ?? 1, 0)).toISOString().slice(0, 10);
}

/** The days of Brasília the page counts, the first and the last (both counted): what its links give /casos. */
export function resultsDays(period: Pick<ChannelResults["period"], "first" | "last">): { from: string; to: string } {
  return { from: period.first, to: periodEnd(period.last) };
}

/**
 * The channels a line of "Por canal" counts, as a case stores them: Indicação takes the agency in unless the module's
 * area is chosen (api.marketing_results), so its link to /casos asks for both (marketing-6).
 */
export function channelCaseKeys(key: ResultChannel, moduleArea: boolean): ResultChannel[] {
  return key === "referral" && !moduleArea ? ["referral", "agency"] : [key];
}

/**
 * The bills of marketing of the period still to pay: a cost counts when it is paid ("o que saiu"), so a bill open in
 * the period is said beside the cost, never left as if no cost had been given.
 */
export function costsToPay(
  results: { period: Pick<ChannelResults["period"], "first" | "last"> } & Pick<ChannelResults, "waiting" | "done">,
): number {
  const end = periodEnd(results.period.last);
  const seen = new Set<string>();
  let cents = 0;
  for (const item of [...results.waiting, ...results.done]) {
    if (item.kind !== "bill" || item.status !== "open" || seen.has(item.id)) continue;
    if (item.day < results.period.first || item.day > end) continue;
    seen.add(item.id);
    cents += item.cents;
  }
  return cents;
}

/**
 * Whether the period holds nothing at all (no lead, case, fee or cost, nothing waiting a channel nor to pay): the page
 * then says so once, in place of four numbers at zero and two empty cards.
 */
export function resultsEmpty(
  results: Pick<ChannelResults, "channels" | "totals" | "costs" | "waiting" | "done" | "waitingCount"> & {
    period: Pick<ChannelResults["period"], "first" | "last">;
  },
): boolean {
  const { totals, costs } = results;
  return (
    results.channels.length === 0 &&
    totals.receivedCents === 0 &&
    totals.openCents === 0 &&
    totals.cases === 0 &&
    totals.leads === 0 &&
    costs.totalCents === 0 &&
    costs.waitingCents === 0 &&
    results.waitingCount === 0 &&
    results.done.length === 0 &&
    costsToPay(results) === 0
  );
}

/** The cost per case closed of the whole firm, or null when there is no cost or no case to divide it by. */
export function costPerCase(costCents: number, cases: number): number | null {
  return costCents > 0 && cases > 0 ? Math.round(costCents / cases) : null;
}

/** What a row says of how far its leads went: "48 leads · 9 casos fechados · 19% dos leads viraram caso". */
export function channelReach(row: ChannelRow): Said[] {
  const parts: Said[] = [];
  if (row.key !== "none") {
    parts.push(
      row.leads === 1 ? { key: "res.reach.lead_one" } : { key: "res.reach.leads", values: { count: row.leads } },
    );
  }
  parts.push(
    row.cases === 0
      ? { key: "res.reach.cases_none" }
      : row.cases === 1
        ? { key: "res.reach.case_one" }
        : { key: "res.reach.cases", values: { count: row.cases } },
  );
  if (row.leads > 0) {
    parts.push({ key: "res.reach.rate", values: { rate: Math.round((row.leadsWon / row.leads) * 100) } });
  }
  return parts;
}

/** The shares of a row's bar, against the largest row's fees, so the rows compare at a glance. */
export function feeBar(row: ChannelRow, rows: readonly ChannelRow[]): { paid: number; open: number } {
  const top = Math.max(0, ...rows.map((item) => item.receivedCents + item.openCents));
  if (top <= 0) return { paid: 0, open: 0 };
  return { paid: (row.receivedCents / top) * 100, open: (row.openCents / top) * 100 };
}

/**
 * How OneJur came to its proposal of a cost's channel, in the person's words: `channel` is the key of the channel's
 * name, which the words take as `{channel}`.
 */
export function proposalWhy(item: CostItem): Said & { channel: string | null } {
  if (!item.proposed) {
    return { key: item.failed ? "cost.why.failed" : "cost.why.pending", channel: null };
  }
  const channel = COST_CHANNEL_KEY[item.proposed];
  if (item.proposedBy === "vendor") {
    // The list holds who sells ads and who sells a domain, a host or a site: the words say which.
    return {
      key: item.proposed === "ads" ? "cost.why.vendor_ads" : "cost.why.vendor_site",
      channel,
      values: { vendor: item.reason ?? item.payee ?? "" },
    };
  }
  if (item.proposedBy === "history") {
    return { key: "cost.why.history", channel, values: { payee: item.payee ?? "" } };
  }
  const reason = item.reason?.trim() ?? "";
  return reason
    ? { key: "cost.why.ai", channel, values: { reason: /[.?]$/u.test(reason) ? reason : `${reason}.` } }
    : { key: "cost.why.ai_plain", channel };
}

/** How a cost came to its channel: confirmed as OneJur proposed, or chosen by the person. */
export const givenAsProposed = (item: Pick<CostItem, "channel" | "proposed">): boolean =>
  item.channel !== null && item.channel === item.proposed;

/** The rows OneJur proposed for, which "Confirmar os N como o OneJur propôs" confirms. */
export const confirmableRows = (items: readonly CostItem[]): string[] =>
  items.filter((item) => item.proposed !== null && item.row !== null).map((item) => item.row as string);

// ---------- A number beside the same span before ----------

/** From what size a change is said as a share of what it was; below it, the difference itself says more. */
export const PERCENT_FROM = 20;

export type Move = "up" | "down" | "same";

export interface Compared {
  move: Move;
  /** Now less before. */
  difference: number;
  /** The difference as a whole share of what it was; null when what it was is too small to say it so. */
  percent: number | null;
}

export function compared(now: number, before: number): Compared {
  const difference = now - before;
  const move: Move = difference > 0 ? "up" : difference < 0 ? "down" : "same";
  const share = before >= PERCENT_FROM ? Math.round((difference / before) * 100) : null;
  // A share that rounds to nothing is said as the difference, which is not nothing.
  return { move, difference, percent: share === 0 && difference !== 0 ? null : share };
}

/** Whether a move is the one a card hopes for (more fees, more cases, a lower cost per case); null hopes for none. */
export const isHoped = (value: Compared, hope: "up" | "down" | null): boolean => hope !== null && value.move === hope;

/** The move in a few characters, money or a count: "+9%", "-R$ 40,00", "+1"; null when nothing moved. */
export function deltaText(value: Compared, unit: (n: number) => string): string | null {
  if (value.move === "same") return null;
  const sign = value.difference > 0 ? "+" : "-";
  return value.percent !== null ? `${sign}${Math.abs(value.percent)}%` : `${sign}${unit(Math.abs(value.difference))}`;
}
