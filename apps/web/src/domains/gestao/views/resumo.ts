/**
 * The weekly summary (parity TR-080; ONE's `lib/firm/weekly-digest.ts`), the pure half: whether a moment is the Monday
 * morning of Brasília it goes (from 7 to noon) and which week it tells, the facts of a week read from the database's
 * answer, whether there is anything to say (an empty week sends nothing), and the week said in its words, the same in
 * the e-mail and in the person's settings. Only numbers: never a client, a lawsuit's number or a person.
 */

export interface WeekFacts {
  /** The Monday of the week told, and its Sunday. */
  week: string;
  weekEnd: string;
  testsCounted: boolean;
  cases: {
    opened: number;
    openedBefore: number;
    closings: number;
    closingsBefore: number;
    filed: number;
    filedBefore: number;
    ended: number;
    endedBefore: number;
    going: number;
  };
  outcomes: {
    won: number;
    partial: number;
    lost: number;
    settlements: number;
    final: number;
    received: number;
    receivedCents: number;
  };
  ahead: { deadlines: number; hearings: number };
  waiting: { attention: number; overdue: number; approvals: number };
  /** What OneJur did in the month the week ends in (ops.work_months), and the minutes a person would have taken. */
  onejur: { month: string; acts: number; minutes: number };
}

const DAY = /^\d{4}-\d{2}-\d{2}$/u;

const count = (value: unknown): number => {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
};

const part = (raw: Record<string, unknown>, key: string): Record<string, unknown> => {
  const value = raw[key];
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
};

/** The facts of a week as private.gestao_week_facts answers them; null for an answer that is not one. */
export function readWeekFacts(raw: unknown): WeekFacts | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const facts = raw as Record<string, unknown>;
  if (typeof facts.week !== "string" || !DAY.test(facts.week)) return null;
  const cases = part(facts, "cases");
  const outcomes = part(facts, "outcomes");
  const ahead = part(facts, "ahead");
  const waiting = part(facts, "waiting");
  const onejur = part(facts, "onejur");
  return {
    week: facts.week,
    weekEnd: typeof facts.week_end === "string" && DAY.test(facts.week_end) ? facts.week_end : facts.week,
    testsCounted: facts.tests_counted === true,
    cases: {
      opened: count(cases.opened),
      openedBefore: count(cases.opened_before),
      closings: count(cases.closings),
      closingsBefore: count(cases.closings_before),
      filed: count(cases.filed),
      filedBefore: count(cases.filed_before),
      ended: count(cases.ended),
      endedBefore: count(cases.ended_before),
      going: count(cases.going),
    },
    outcomes: {
      won: count(outcomes.won),
      partial: count(outcomes.partial),
      lost: count(outcomes.lost),
      settlements: count(outcomes.settlements),
      final: count(outcomes.final),
      received: count(outcomes.received),
      receivedCents: count(outcomes.received_cents),
    },
    ahead: { deadlines: count(ahead.deadlines), hearings: count(ahead.hearings) },
    waiting: {
      attention: count(waiting.attention),
      overdue: count(waiting.overdue),
      approvals: count(waiting.approvals),
    },
    onejur: {
      month: typeof onejur.month === "string" && DAY.test(onejur.month) ? onejur.month : facts.week,
      acts: count(onejur.acts),
      minutes: count(onejur.minutes),
    },
  };
}

/**
 * Whether a week has nothing to say (TR-080: an empty week sends nothing): no case opened, closed, filed or ended, no
 * outcome in its courts, and nothing in the week ahead. What only waits, or what OneJur did, alone sends nothing.
 */
export function digestEmpty(facts: WeekFacts): boolean {
  const { cases, outcomes, ahead } = facts;
  return (
    cases.opened + cases.closings + cases.filed + cases.ended === 0 &&
    outcomes.won + outcomes.partial + outcomes.lost + outcomes.settlements + outcomes.final + outcomes.received === 0 &&
    ahead.deadlines + ahead.hearings === 0
  );
}

const BRASILIA = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

const plusDays = (dayOf: string, n: number): string =>
  new Date(Date.parse(`${dayOf}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/**
 * Where a moment stands for the weekly summary: on a Monday of Brasília, before seven, in its window (seven to noon)
 * or after it; any other day, off. The week told is the one before that Monday, by its Monday.
 */
export function weeklyPhase(now: Date): { week: string; phase: "before" | "window" | "after" | "off" } {
  const parts = Object.fromEntries(BRASILIA.formatToParts(now).map((item) => [item.type, item.value]));
  const today = `${parts.year}-${parts.month}-${parts.day}`;
  const hour = Number(parts.hour);
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  const monday = plusDays(today, -((weekday + 6) % 7));
  const week = plusDays(monday, -7);
  if (weekday !== 1) return { week, phase: "off" };
  return { week, phase: hour < 7 ? "before" : hour < 12 ? "window" : "after" };
}

const MONTHS = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

/** "7 a 13 de dezembro", or "30 de novembro a 6 de dezembro" across two months. */
export function weekLabel(week: string, weekEnd: string): string {
  const dayOf = (d: string) => Number.parseInt(d.slice(8, 10), 10);
  const monthOf = (d: string) => MONTHS[Number.parseInt(d.slice(5, 7), 10) - 1] ?? "";
  return monthOf(week) === monthOf(weekEnd)
    ? `${dayOf(week)} a ${dayOf(weekEnd)} de ${monthOf(weekEnd)}`
    : `${dayOf(week)} de ${monthOf(week)} a ${dayOf(weekEnd)} de ${monthOf(weekEnd)}`;
}

/** The month a summary names OneJur's work by ("dezembro"). */
export const monthName = (month: string): string => MONTHS[Number.parseInt(month.slice(5, 7), 10) - 1] ?? "";

const MONEY = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** The words a summary is written with, from the domain's catalog: each a template with its {names}. */
export type DigestSay = (key: string, values?: Readonly<Record<string, string | number>>) => string;

export interface DigestText {
  subject: string;
  preview: string;
  heading: string;
  paragraphs: string[];
  notes: string[];
}

/** The week said in the summary's words, the same in the e-mail and in the person's settings. */
export function digestText(facts: WeekFacts, firm: string, say: DigestSay): DigestText {
  const label = weekLabel(facts.week, facts.weekEnd);
  const { cases, outcomes, ahead, waiting, onejur } = facts;
  const paragraphs = [
    say("digest.cases", {
      opened: cases.opened,
      openedBefore: cases.openedBefore,
      closings: cases.closings,
      closingsBefore: cases.closingsBefore,
      filed: cases.filed,
      filedBefore: cases.filedBefore,
      ended: cases.ended,
      endedBefore: cases.endedBefore,
    }),
    say("digest.going", { count: cases.going }),
  ];
  if (outcomes.won + outcomes.partial + outcomes.lost > 0)
    paragraphs.push(say("digest.judgments", { won: outcomes.won, partial: outcomes.partial, lost: outcomes.lost }));
  if (outcomes.settlements > 0) paragraphs.push(say("digest.settlements", { count: outcomes.settlements }));
  if (outcomes.final > 0) paragraphs.push(say("digest.final", { count: outcomes.final }));
  if (outcomes.received > 0)
    paragraphs.push(
      say("digest.received", { count: outcomes.received, value: MONEY.format(outcomes.receivedCents / 100) }),
    );
  paragraphs.push(
    ahead.deadlines + ahead.hearings > 0
      ? say("digest.ahead", { deadlines: ahead.deadlines, hearings: ahead.hearings })
      : say("digest.ahead_none"),
  );
  if (waiting.attention + waiting.overdue + waiting.approvals > 0)
    paragraphs.push(
      say("digest.waiting", { attention: waiting.attention, overdue: waiting.overdue, approvals: waiting.approvals }),
    );
  if (onejur.acts > 0)
    paragraphs.push(
      say("digest.onejur", {
        month: monthName(onejur.month),
        acts: onejur.acts,
        hours: Math.max(1, Math.round(onejur.minutes / 60)),
      }),
    );
  const notes = [say("digest.note_numbers")];
  if (facts.testsCounted) notes.unshift(say("digest.note_tests"));
  return {
    subject: say("digest.subject", { week: label }),
    preview: say("digest.preview", { firm }),
    heading: say("digest.heading", { week: label }),
    paragraphs,
    notes,
  };
}
