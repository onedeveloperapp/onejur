// The words of the Agenda, from the agenda domain's catalog, said on the server and by the worker.
import { fill } from "../../../infra/catalog.ts";
import messages from "../messages.pt-BR.json" with { type: "json" };
import {
  addDays,
  type DigestLine,
  digestFor,
  isBusinessDay,
  readAgendaItems,
  type Say,
  weekdayNumber,
} from "./agenda.ts";
import type { MorningPreview } from "./agenda-morning.tsx";
import { withBrand } from "@onejur/content";
import { formatCnj } from "@onejur/rules/cnj";

export type AgendaKey = keyof typeof messages;

export function t(key: AgendaKey, values?: Readonly<Record<string, string | number>>): string {
  return fill(messages[key], values);
}

/** Whether the catalog has words for a key built from data (a refusal's code, a kind). */
export function has(key: string): key is AgendaKey {
  return key in messages;
}

/** The rules' way to the words: a key built from data that the catalog lacks is an error, never a key on screen. */
export const say: Say = (key, values) => {
  if (!has(key)) throw new Error(`catalog_key_missing:agenda.${key}`);
  return t(key, values);
};

/** The words of a refusal's code, or the general ones when the code has none. */
export function refusal(code: string): string {
  const key = `error.${code}`;
  return has(key) ? t(key) : t("error.failed");
}

const WEEKDAYS = [
  "weekday.0",
  "weekday.1",
  "weekday.2",
  "weekday.3",
  "weekday.4",
  "weekday.5",
  "weekday.6",
] as const satisfies readonly AgendaKey[];
const MONTHS = [
  "month.1",
  "month.2",
  "month.3",
  "month.4",
  "month.5",
  "month.6",
  "month.7",
  "month.8",
  "month.9",
  "month.10",
  "month.11",
  "month.12",
] as const satisfies readonly AgendaKey[];

/** "terça-feira, 10 de novembro". */
export const dayWords = (day: string): string =>
  t("day.long", {
    weekday: t(WEEKDAYS[weekdayNumber(day)]!),
    day: Number.parseInt(day.slice(8, 10), 10),
    month: t(MONTHS[Number.parseInt(day.slice(5, 7), 10) - 1]!),
  });

/** One line of the morning's e-mail, in the reader's words: what, the case's number, when; never a typed title. */
export interface MorningLine {
  text: string;
  url: string | null;
  changed: boolean;
}

export function lineWords(line: DigestLine, today: string, origin: string | null): MorningLine {
  const when =
    line.day === today
      ? null
      : line.day === addDays(today, 1)
        ? t("line.tomorrow")
        : t(WEEKDAYS[weekdayNumber(line.day)]!);
  const time = line.time ? t(line.zone ? "line.at_zone" : "line.at", { time: line.time, zone: line.zone ?? "" }) : null;
  const text = [
    line.name,
    line.caseWords,
    line.cnj ? t("line.lawsuit", { cnj: formatCnj(line.cnj) ?? line.cnj }) : null,
    [when, time].filter(Boolean).join(" ") || null,
    line.cancelled ? t("line.cancelled") : null,
    line.changed ? t("line.changed") : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return { text, url: origin && line.caseId ? `${origin}/casos/${line.caseId}` : null, changed: line.changed };
}

/** The islands' words (cal.*): the product's name in place, their own values ({count}, {day}) left for them. */
export function islandWords(): Partial<Record<AgendaKey, string>> {
  return Object.fromEntries(
    Object.entries(messages)
      .filter(([key]) => key.startsWith("cal."))
      .map(([key, text]) => [key, withBrand(text)]),
  ) as Partial<Record<AgendaKey, string>>;
}

/**
 * What a person's e-mail of this morning says (TR-044), as the worker would write it, for the Agenda's panel: the
 * same items, the same rule and the same words, whether or not this environment sends e-mail.
 */
export function morningPreview(
  raw: unknown,
  person: { userId: string; wholeFirm: boolean },
  today: string,
  now: Date,
): MorningPreview {
  const digest = digestFor(readAgendaItems(raw), person, today, now, say);
  return {
    day: dayWords(today),
    businessDay: isBusinessDay(today),
    today: digest.today.map((line) => lineWords(line, today, null).text),
    next: digest.next.map((line) => lineWords(line, today, null).text),
  };
}
