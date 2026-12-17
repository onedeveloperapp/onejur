/**
 * The control of the cases (parity TR-054, TR-055), the pure half: the cut each number of /controladoria counts and
 * the very cut its link gives /casos (so a number opens a list of the size it says: both count by
 * private.gestao_cut_match), the cut read back from the list's address, the days each cut compares against (from
 * today in Brasília and the rule estoque-v1), and the stock of the board, each column's age and its stagnant cases by
 * the same rule. The numbers of the marketing open /casos with a cut too (marketing-6): the cases closed in a span by
 * the rule of Resultados, by their channel, or those a card of the Funil became in a span (private.gestao_case_cut_ok).
 */
import {
  daysSince,
  isStagnant,
  STAGNANT_DAYS,
  stagnantBefore,
  stepDays,
  STOCK_STEPS,
  type StockStep,
} from "@onejur/rules/estoque";

const HOLDERS = ["client", "firm", "platform", "court"] as const;
export type CutHolder = (typeof HOLDERS)[number];

/** A cut of the firm's open cases: each key keeps only the cases that answer it; days of Brasília. */
export type CaseCut = {
  /** No test case. */
  real?: true;
  /** At this step of its way, before the court. */
  step?: StockStep;
  /** Reached its step before this day (estoque-v1 gives the day). */
  before?: string;
  holder?: CutHolder;
  /** A lawsuit of it in court moved on or after this day. */
  moved_since?: string;
  /** Nothing happened in its lawsuits in court since before this day. */
  quiet_before?: string;
  /** A lawsuit of it in court was never read by any source. */
  never_read?: true;
  /** Opened in these days of Brasília (both counted), never brought in nor refused: a case closed of Resultados. */
  closed?: CutSpan;
  /** A card of the Funil became it in these days of Brasília (both counted). */
  won?: CutSpan;
  /** The channel it stores, "none" for none: one of these. */
  channels?: readonly CutChannel[];
};

/** Days of Brasília, the first and the last, both counted. */
export type CutSpan = { from: string; to: string };

/** The channels a case stores (MK-036, MK-A13), and "none" for a case with none. */
export const CUT_CHANNELS = [
  "ads",
  "referral",
  "organic",
  "site",
  "returning_client",
  "agency",
  "other",
  "none",
] as const;
export type CutChannel = (typeof CUT_CHANNELS)[number];

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/u;
const COMPACT = /^(\d{4})(\d{2})(\d{2})$/u;

const validDay = (day: string): boolean => {
  const match = DAY.exec(day);
  if (!match) return false;
  const at = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return at.getUTCMonth() === Number(match[2]) - 1 && at.getUTCDate() === Number(match[3]);
};
const compact = (day: string) => day.replace(/-/gu, "");
const expand = (text: string): string | null => {
  const match = COMPACT.exec(text);
  const day = match ? `${match[1]}-${match[2]}-${match[3]}` : null;
  return day && validDay(day) ? day : null;
};

/**
 * The cut as the address of /casos carries it (`?corte=`): its parts joined by dots, each a word and, where it has
 * one, its value ("reais.etapa-documents.antes-20261124"). Null for no cut.
 */
export function cutParam(cut: CaseCut | null): string | null {
  if (!cut) return null;
  const parts: string[] = [];
  if (cut.real) parts.push("reais");
  if (cut.step) parts.push(`etapa-${cut.step}`);
  if (cut.before) parts.push(`antes-${compact(cut.before)}`);
  if (cut.holder) parts.push(`com-${cut.holder}`);
  if (cut.moved_since) parts.push(`movido-${compact(cut.moved_since)}`);
  if (cut.quiet_before) parts.push(`parado-${compact(cut.quiet_before)}`);
  if (cut.never_read) parts.push("nunca-lido");
  if (cut.closed) parts.push(`fechados-${compact(cut.closed.from)}-${compact(cut.closed.to)}`);
  if (cut.won) parts.push(`funil-${compact(cut.won.from)}-${compact(cut.won.to)}`);
  if (cut.channels && cut.channels.length > 0) parts.push(`canal-${cut.channels.join("-")}`);
  return parts.length > 0 ? parts.join(".") : null;
}

/** Two days of an address ("20261101-20261130"), the first not after the last; null for anything else. */
const spanOf = (text: string): CutSpan | null => {
  const [from, to, extra] = text.split("-");
  const first = from ? expand(from) : null;
  const last = to ? expand(to) : null;
  return first && last && extra === undefined && first <= last ? { from: first, to: last } : null;
};

/** Channels of an address ("referral-agency"), each once; null for anything else. */
const channelsOf = (text: string): CutChannel[] | null => {
  const keys = text.split("-");
  const known = keys.every((key) => (CUT_CHANNELS as readonly string[]).includes(key));
  return known && new Set(keys).size === keys.length ? (keys as CutChannel[]) : null;
};

/** The cut an address carries, or null when it carries none or one that is not a cut (never a part of one). */
export function cutOf(text: string | null | undefined): CaseCut | null {
  if (!text || text.length > 120) return null;
  const cut: CaseCut = {};
  for (const part of text.split(".")) {
    const dash = part.indexOf("-");
    const word = dash === -1 ? part : part.slice(0, dash);
    const value = dash === -1 ? "" : part.slice(dash + 1);
    if (word === "reais" && value === "") cut.real = true;
    else if (word === "nunca" && value === "lido") cut.never_read = true;
    else if (word === "etapa" && (STOCK_STEPS as readonly string[]).includes(value)) cut.step = value as StockStep;
    else if (word === "com" && (HOLDERS as readonly string[]).includes(value)) cut.holder = value as CutHolder;
    else if (word === "antes" && expand(value)) cut.before = expand(value)!;
    else if (word === "movido" && expand(value)) cut.moved_since = expand(value)!;
    else if (word === "parado" && expand(value)) cut.quiet_before = expand(value)!;
    else if (word === "fechados" && spanOf(value)) cut.closed = spanOf(value)!;
    else if (word === "funil" && spanOf(value)) cut.won = spanOf(value)!;
    else if (word === "canal" && channelsOf(value)) cut.channels = channelsOf(value)!;
    else return null;
  }
  return Object.keys(cut).length > 0 ? cut : null;
}

/** A day of Brasília `count` days from another. */
export function dayPlus(day: string, count: number): string {
  return new Date(Date.parse(`${day}T12:00:00Z`) + count * 86_400_000).toISOString().slice(0, 10);
}

const BRASILIA = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today in Brasília ("YYYY-MM-DD"). */
export function brasiliaToday(now: Date = new Date()): string {
  return BRASILIA.format(now);
}

/** The numbers of the court and of with whom the cases are, each named by its key with the cut it counts. */
export const COURT_NUMBERS = [
  "mov_hoje",
  "mov_7",
  "mov_30",
  "parado_30",
  "parado_45",
  "parado_90",
  "nunca_lido",
] as const;
export type CourtNumber = (typeof COURT_NUMBERS)[number];

/** The cuts the control counts itself (the rest are the list's own views, counted by its own counts). */
export function controlCuts(today: string, real: boolean): Record<CourtNumber | "com_onejur", CaseCut> {
  const base: CaseCut = real ? { real: true } : {};
  return {
    mov_hoje: { ...base, moved_since: today },
    mov_7: { ...base, moved_since: dayPlus(today, -6) },
    mov_30: { ...base, moved_since: dayPlus(today, -29) },
    parado_30: { ...base, quiet_before: dayPlus(today, -30) },
    parado_45: { ...base, quiet_before: dayPlus(today, -45) },
    parado_90: { ...base, quiet_before: dayPlus(today, -90) },
    nunca_lido: { ...base, never_read: true },
    com_onejur: { ...base, holder: "platform" },
  };
}

/** The address of /casos that lists what a number counts: the list's view, the area, the cut. */
export function casesHref(view: string | null, area: string | null, cut: CaseCut | null): string {
  const query = new URLSearchParams();
  if (view && view !== "abertos") query.set("ver", view);
  if (area) query.set("area", area);
  const corte = cutParam(cut);
  if (corte) query.set("corte", corte);
  const text = query.toString();
  return text ? `/casos?${text}` : "/casos";
}

/** One line of the board's read: how many cases of a column reached it on a day. */
export interface BoardAge {
  col: string;
  since_on: string | null;
  n: number;
}

/** The columns of the board: the steps before the court, then the court, in the order of a case's way. */
export const BOARD_COLUMNS = [...STOCK_STEPS.slice(0, 5), "court", ...STOCK_STEPS.slice(5), "updating"] as const;
export type BoardColumnKey = (typeof BOARD_COLUMNS)[number];
/** Drawn even with no case: the way before the court and the court. */
const ALWAYS: readonly string[] = [...STOCK_STEPS.slice(0, 5), "court"];

/** No median of fewer than this many cases. */
export const BOARD_MIN_SAMPLE = 5;

export interface StockColumn {
  key: BoardColumnKey;
  cases: number;
  /** The median of the days the cases are there; null with fewer than five. */
  medianDays: number | null;
  oldestDays: number | null;
  /** The cases past the limit of the step (estoque-v1), and the day before which they reached it. */
  stagnant: number;
  stagnantBefore: string | null;
  limit: number | null;
}

/** The limits of the setting, each a whole number of days; the rule's own proposal where it says none. */
export function limitsOf(raw: unknown): Record<string, number> {
  const out: Record<string, number> = { ...STAGNANT_DAYS };
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return out;
  for (const [step, value] of Object.entries(raw as Record<string, unknown>)) {
    if ((STOCK_STEPS as readonly string[]).includes(step) && typeof value === "number" && value >= 0 && value <= 3650)
      out[step] = Math.floor(value);
  }
  return out;
}

/** Each column of the board with its count, the age of its cases and those that stagnated, by estoque-v1. */
export function stockColumns(ages: readonly BoardAge[], today: string, limits: Record<string, number>): StockColumn[] {
  return BOARD_COLUMNS.flatMap((key): StockColumn[] => {
    const lines = ages.filter((age) => age.col === key && age.n > 0);
    const cases = lines.reduce((sum, age) => sum + age.n, 0);
    if (cases === 0 && !ALWAYS.includes(key)) return [];
    const days: number[] = [];
    for (const age of lines) {
      const d = age.since_on ? daysSince(age.since_on, today) : null;
      if (d !== null) for (let i = 0; i < age.n; i += 1) days.push(d);
    }
    days.sort((a, b) => a - b);
    const middle = Math.floor(days.length / 2);
    const medianDays =
      days.length < BOARD_MIN_SAMPLE
        ? null
        : days.length % 2 === 1
          ? days[middle]!
          : Math.round((days[middle - 1]! + days[middle]!) / 2);
    const before = stagnantBefore(key, today, limits);
    const stagnant = before
      ? lines.reduce(
          (sum, age) => sum + (age.since_on && isStagnant(key, daysSince(age.since_on, today), limits) ? age.n : 0),
          0,
        )
      : 0;
    return [
      {
        key,
        cases,
        medianDays,
        oldestDays: days.length > 0 ? days[days.length - 1]! : null,
        stagnant,
        stagnantBefore: before,
        limit: typeof limits[key] === "number" ? limits[key]! : null,
      },
    ];
  });
}

/** How long a case of the board is at its step, and whether it stagnated there (estoque-v1). */
export function caseAge(
  col: string,
  since: string | null,
  today: string,
  limits: Record<string, number>,
): { days: number | null; stagnant: boolean } {
  const days = stepDays(since, today);
  return { days, stagnant: isStagnant(col, days, limits) };
}

/** The cut of a column of the board, and of its stagnant cases; null where /casos lists them by its own view. */
export function columnCut(key: string, real: boolean, before: string | null = null): CaseCut | null {
  if (!(STOCK_STEPS as readonly string[]).includes(key)) return real ? { real: true } : null;
  return { ...(real ? { real: true as const } : {}), step: key as StockStep, ...(before ? { before } : {}) };
}

/** The words a label is said with, from the domain's catalog. */
export type CutSay = (key: string, values?: Readonly<Record<string, string | number>>) => string;

const said = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`;

/** What a cut keeps, in words, for the chip of the list it narrows ("Na etapa Documentos · Sem os casos de teste"). */
export function cutLabel(cut: CaseCut, say: CutSay): string {
  const parts: string[] = [];
  if (cut.step && cut.before)
    parts.push(say("ctl.cut.step_before", { step: say(`ctl.col.${cut.step}`), day: said(cut.before) }));
  else if (cut.step) parts.push(say("ctl.cut.step", { step: say(`ctl.col.${cut.step}`) }));
  else if (cut.before) parts.push(say("ctl.cut.before", { day: said(cut.before) }));
  if (cut.holder) parts.push(say(`ctl.holder.${cut.holder}`));
  if (cut.moved_since) parts.push(say("ctl.cut.moved", { day: said(cut.moved_since) }));
  if (cut.quiet_before) parts.push(say("ctl.cut.quiet", { day: said(cut.quiet_before) }));
  if (cut.never_read) parts.push(say("ctl.cut.never"));
  if (cut.closed) parts.push(say("ctl.cut.closed", { from: said(cut.closed.from), to: said(cut.closed.to) }));
  if (cut.won) parts.push(say("ctl.cut.won", { from: said(cut.won.from), to: said(cut.won.to) }));
  // A channel and the agency it takes in say the first's name: Resultados names the line by it.
  if (cut.channels?.[0]) parts.push(say("ctl.cut.channel", { name: say(`ctl.channel.${cut.channels[0]}`) }));
  if (cut.real) parts.push(say("ctl.cut.real"));
  return parts.join(" · ");
}
