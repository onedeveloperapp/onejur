// The open deadlines a firm brings from the system it used before (parity TB-044; the canvas "Prazos em aberto do
// sistema anterior", the owner on 2026-12-05): what each line of its spreadsheet comes to, decided over what the firm
// already has. Pure: the database gives the lawsuits the firm has, their open deadlines and the acts
// (api.deadline_import_context); this decides each line, the preview shows it before anything is written, and the
// command keeps what it decided with the rule's version. Two lines of one lawsuit are the same deadline only when they
// name the same act or say the same words; a line a business day near another deadline of its lawsuit says which one
// it may repeat, and is never dropped. A lawsuit the firm does not have is left out and said in general words: no
// module opens it from here.
import { cnjOf, isImpreciseNumber } from "@onejur/import/portfolio";
import { DEADLINE_FIRST_DAY, DEADLINE_LAST_DAY } from "@onejur/rules/deadlines";
import { z } from "zod";

/** The version of this rule, kept with each spreadsheet it decided. */
export const DEADLINE_IMPORT_RULE = "trazidos-v1";

/** The most lines one spreadsheet brings at once: what the database takes in one call. */
export const MOST_DEADLINE_LINES = 1000;

/** The most characters of what to do a deadline keeps (the deadline's own limit). */
const TITLE_MOST = 160;

const DAY = /^\d{4}-\d{2}-\d{2}$/u;
const day = z.string().regex(DAY);

/** A line of the spreadsheet as the browser read it (`deadlineLines` of @onejur/import/mapping). */
export const deadlineLineInput = z.object({
  line: z.number().int().min(1).max(2_000_000),
  cnj: z.string().max(60),
  title: z.string().max(600),
  due_on: day.nullable(),
  starts_on: day.nullable(),
  starts_unread: z.boolean().optional().default(false),
  responsible: z.string().max(200).nullable(),
});

export const deadlineLinesInput = z.array(deadlineLineInput).min(1).max(MOST_DEADLINE_LINES);

export type DeadlineLineIn = z.infer<typeof deadlineLineInput>;

/** An act a deadline's words may name, with its term. */
export interface ImportAct {
  slug: string;
  name: string;
  days: number;
  counting: "business" | "calendar";
}

/** An open deadline of a lawsuit of the firm, with the day it waits by. */
export interface OpenDeadline {
  id: string;
  title: string;
  act: string | null;
  day: string | null;
  /** Brought from the previous system too. */
  brought: boolean;
}

export interface KnownLawsuit {
  id: string;
  cnj: string;
  open: OpenDeadline[];
}

/** What the database gives the rule: today in Brasília, the acts, and the firm's lawsuits of the spreadsheet. */
export interface DeadlineContext {
  today: string;
  acts: ImportAct[];
  lawsuits: KnownLawsuit[];
}

export const DEADLINE_OUTCOMES = ["queued", "already", "past", "refused"] as const;
export type DeadlineOutcome = (typeof DEADLINE_OUTCOMES)[number];

export const DEADLINE_REFUSALS = [
  "missing_cnj",
  "imprecise_cnj",
  "invalid_cnj",
  "invalid_title",
  "invalid_due_on",
  "invalid_starts_on",
  "not_in_firm",
] as const;
export type DeadlineRefusal = (typeof DEADLINE_REFUSALS)[number];

/** What a line comes to, as the database keeps it and the screen says it. */
export interface DecidedLine {
  line: number;
  outcome: DeadlineOutcome;
  code: DeadlineRefusal | null;
  /** The lawsuit's twenty digits, once read. */
  cnj: string | null;
  /** The cell as written, when it is no lawsuit's number. */
  cnj_text: string | null;
  title: string | null;
  due_on: string | null;
  starts_on: string | null;
  responsible: string | null;
  lawsuit: string | null;
  /** The act the words name, which tells two deadlines apart. */
  act: string | null;
  /** How OneJur counts it from its start, by the act's term; none when it waits on the previous system's day. */
  count: { days: number; counting: "business" | "calendar" } | null;
  /** Already in the queue: the deadline that holds it, or the earlier line of the spreadsheet that is the same. */
  holds: string | null;
  same_line: number | null;
  /** Queued: a deadline of its lawsuit a business day near it, told in other words, that it may repeat. */
  repeats: string | null;
  twin: { title: string; day: string } | null;
}

export type DeadlineCounts = Record<DeadlineOutcome, number>;

/** A text as two texts are compared: no marks, no case, letters and digits only. */
export function wordsKey(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, " ")
    .trim();
}

/** An act's name as words name it: without what its parenthesis adds ("Manifestação (sem prazo fixado)"). */
const actWords = (name: string): string => wordsKey(name.replace(/\s*\(.*\)\s*$/u, ""));

/** An act whose name says it has no term of its own: the court's order says the days. */
const hasNoTerm = (act: ImportAct): boolean => /\(\s*sem prazo/iu.test(act.name);

/**
 * The act a deadline's words name: one whose name (without its parenthesis) the words hold whole, the longest when
 * several do ("Contrarrazões ao recurso inominado" over "Recurso inominado").
 */
export function actNamed(text: string, acts: readonly ImportAct[]): string | null {
  const said = ` ${wordsKey(text)} `;
  let best: { slug: string; length: number } | null = null;
  for (const act of acts) {
    const words = actWords(act.name);
    if (!words || !said.includes(` ${words} `)) continue;
    if (!best || words.length > best.length || (words.length === best.length && act.slug < best.slug)) {
      best = { slug: act.slug, length: words.length };
    }
  }
  return best?.slug ?? null;
}

const dayNumber = (value: string): number => Date.parse(`${value}T12:00:00Z`) / 86_400_000;

/**
 * How many business days (Monday to Friday) lie after the earlier of two days up to the later one: 0 for the same
 * day, 1 from a Friday to the Monday after. The court's own days off are the count's, never this.
 */
export function businessDaysApart(a: string, b: string): number {
  const [from, to] = a <= b ? [a, b] : [b, a];
  const first = dayNumber(from);
  const last = Math.min(dayNumber(to), first + 4000);
  let count = 0;
  for (let n = first + 1; n <= last; n += 1) {
    const weekday = new Date(n * 86_400_000).getUTCDay();
    if (weekday !== 0 && weekday !== 6) count += 1;
  }
  return count;
}

/** What to do as a deadline keeps it: spaces made one, cut at a word past the deadline's limit. */
function titleOf(raw: string): string {
  const text = raw.replace(/\s+/gu, " ").trim();
  if (text.length <= TITLE_MOST) return text;
  const cut = text.slice(0, TITLE_MOST);
  const space = cut.lastIndexOf(" ");
  return (space > TITLE_MOST / 2 ? cut.slice(0, space) : cut).trim();
}

const validDay = (value: string | null): value is string =>
  value !== null && DAY.test(value) && value >= DEADLINE_FIRST_DAY && value <= DEADLINE_LAST_DAY;

interface Candidate {
  id: string | null;
  line: number | null;
  title: string;
  act: string | null;
  day: string | null;
  brought: boolean;
}

/** The nearest of the candidates a business day near a day, the first on a tie. */
function nearest(candidates: readonly Candidate[], due: string, keep: (c: Candidate) => boolean): Candidate | null {
  let best: { candidate: Candidate; distance: number } | null = null;
  for (const candidate of candidates) {
    if (!candidate.day || !keep(candidate) || businessDaysApart(candidate.day, due) > 1) continue;
    const distance = Math.abs(dayNumber(candidate.day) - dayNumber(due));
    if (!best || distance < best.distance) best = { candidate, distance };
  }
  return best?.candidate ?? null;
}

/**
 * Each line of the spreadsheet, in its order, as it comes to over what the firm has: left out with why (no number, a
 * number Excel cut or that is none, nothing to do, no day, a start after the day, a lawsuit the firm does not have);
 * past in the previous system; already in the queue (a deadline of the lawsuit, or an earlier line, a business day
 * near it that names the same act or says the same words); or to the queue, counted from its start where its words
 * name an act of a known term, saying the deadline of its lawsuit near it that it may repeat. A deadline the previous
 * system also gave is one it told apart: never said to repeat another brought.
 */
export function decideDeadlineLines(lines: readonly DeadlineLineIn[], context: DeadlineContext): DecidedLine[] {
  const acts = context.acts;
  const actOf = new Map(acts.map((act) => [act.slug, act]));
  const lawsuits = new Map(
    context.lawsuits.map((lawsuit) => [
      lawsuit.cnj,
      {
        id: lawsuit.id,
        open: lawsuit.open.map((d): Candidate => ({
          id: d.id,
          line: null,
          title: d.title,
          act: d.act ?? actNamed(d.title, acts),
          day: d.day,
          brought: d.brought,
        })),
      },
    ]),
  );
  return lines.slice(0, MOST_DEADLINE_LINES).map((input): DecidedLine => {
    const written = input.cnj.trim();
    const title = titleOf(input.title);
    const base: DecidedLine = {
      line: input.line,
      outcome: "refused",
      code: null,
      cnj: null,
      cnj_text: written ? written.slice(0, 40) : null,
      title: title || null,
      due_on: validDay(input.due_on) ? input.due_on : null,
      starts_on: validDay(input.starts_on) ? input.starts_on : null,
      responsible: input.responsible?.trim().slice(0, 120) || null,
      lawsuit: null,
      act: null,
      count: null,
      holds: null,
      same_line: null,
      repeats: null,
      twin: null,
    };
    const refuse = (code: DeadlineRefusal): DecidedLine => ({ ...base, outcome: "refused", code });
    if (!written) return refuse("missing_cnj");
    if (isImpreciseNumber(written)) return refuse("imprecise_cnj");
    const cnj = cnjOf(written);
    if (!cnj) return refuse("invalid_cnj");
    const read = { ...base, cnj, cnj_text: null };
    if (title.length < 2) return { ...read, outcome: "refused", code: "invalid_title" };
    const due = read.due_on;
    if (!due) return { ...read, outcome: "refused", code: "invalid_due_on" };
    if (input.starts_unread || (input.starts_on !== null && (!read.starts_on || read.starts_on > due))) {
      return { ...read, outcome: "refused", code: "invalid_starts_on" };
    }
    if (due < context.today) return { ...read, outcome: "past" };
    const lawsuit = lawsuits.get(cnj);
    if (!lawsuit) return { ...read, outcome: "refused", code: "not_in_firm" };

    const named = actNamed(title, acts);
    const words = wordsKey(title);
    const held = nearest(lawsuit.open, due, (c) => wordsKey(c.title) === words || (named !== null && c.act === named));
    if (held) {
      return {
        ...read,
        outcome: "already",
        lawsuit: lawsuit.id,
        act: named,
        holds: held.id,
        same_line: held.id ? null : held.line,
      };
    }
    const twin = nearest(lawsuit.open, due, (c) => !c.brought && c.id !== null);
    const term = named ? actOf.get(named) : undefined;
    const count = term && !hasNoTerm(term) && read.starts_on ? { days: term.days, counting: term.counting } : null;
    lawsuit.open.push({ id: null, line: input.line, title, act: named, day: due, brought: true });
    return {
      ...read,
      outcome: "queued",
      lawsuit: lawsuit.id,
      act: named,
      count,
      repeats: twin?.id ?? null,
      twin: twin?.day ? { title: twin.title, day: twin.day } : null,
    };
  });
}

/** How many lines came to each outcome. */
export function deadlineCounts(lines: readonly { outcome: DeadlineOutcome }[]): DeadlineCounts {
  const counts: DeadlineCounts = { queued: 0, already: 0, past: 0, refused: 0 };
  for (const line of lines) counts[line.outcome] += 1;
  return counts;
}

/** The lawsuits' numbers a spreadsheet names, once each: what the database is asked about. */
export function numbersOf(lines: readonly DeadlineLineIn[]): string[] {
  const numbers = new Set<string>();
  for (const line of lines.slice(0, MOST_DEADLINE_LINES)) {
    const cnj = isImpreciseNumber(line.cnj) ? null : cnjOf(line.cnj);
    if (cnj) numbers.add(cnj);
  }
  return [...numbers];
}

/**
 * The day a deadline brought keeps from the previous system beside OneJur's own count: how many business days apart
 * they are and which comes first, or nothing when OneJur did not count it or both say the same day.
 */
export function previousDayDifference(
  previous: string | null,
  counted: string | null,
): { days: number; earlier: "previous" | "counted" } | null {
  if (!previous || !counted || previous === counted) return null;
  return {
    days: Math.max(businessDaysApart(previous, counted), 1),
    earlier: previous < counted ? "previous" : "counted",
  };
}
