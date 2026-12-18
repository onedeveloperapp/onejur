// How the client's account and the order of its facts are read on the case (the review of 2026-12-18, as ONE drew them
// on the owner's canvas "Cartões do caso, antes e depois" of 2026-11-24): the order is the text OneJur writes and the
// client confirms, one fact a line, and this only reads what each line opens with, a day ("31/08/2026"), then the
// moment after a comma ("10:30", "depois das 18:35"), then a colon and the fact. A line that opens with neither stays
// under the day before it, in the order OneJur wrote: nothing is reordered or dropped. An account written by a client
// keeps their words, but the empty lines a pasted picture left behind are closed to one. Pure, so the card and the tests
// share it.

export interface AccountEvent {
  /** The moment as the line says it ("10:30", "depois das 18:35"); null when it says none. */
  time: string | null;
  /** The fact, without the day and the moment. */
  text: string;
}

/** The facts of one day, in the order OneJur wrote them; `day` null for what comes before any day is said. */
export interface AccountDay {
  day: string | null;
  events: AccountEvent[];
}

const DAY = /^(\d{1,2}\/\d{1,2}\/\d{4})\b\s*(.*)$/u;
/** After the day's comma: a short moment holding an hour ("10:30", "10h", "depois das 18:35"), then ": " and the fact. */
const MOMENT = /^(.{0,30}?\d{1,2}(?::\d{2}|h\d{0,2}))\s*:\s+(.+)$/u;
/** A line that opens with an hour alone, the day being the one before. */
const HOUR = /^(\d{1,2}:\d{2})\s*:\s+(.+)$/u;

const capital = (text: string): string => (text ? text.charAt(0).toLocaleUpperCase("pt-BR") + text.slice(1) : text);

function readLine(line: string): { day: string | null; time: string | null; text: string } {
  const trimmed = line.trim();
  const dated = DAY.exec(trimmed);
  if (dated) {
    const day = dated[1] ?? null;
    const rest = dated[2] ?? "";
    if (rest.startsWith(",")) {
      const moment = MOMENT.exec(rest.slice(1).trim());
      if (moment) return { day, time: (moment[1] ?? "").trim(), text: capital((moment[2] ?? "").trim()) };
    }
    if (rest.startsWith(":")) return { day, time: null, text: capital(rest.slice(1).trim()) };
    // A day the rule cannot split from its fact: the line is kept whole, under that day.
    return { day, time: null, text: capital(rest.replace(/^[,\s-]+/u, "").trim()) || trimmed };
  }
  const hour = HOUR.exec(trimmed);
  if (hour) return { day: null, time: hour[1] ?? null, text: capital((hour[2] ?? "").trim()) };
  return { day: null, time: null, text: trimmed };
}

/** The order of the facts, one fact a line, by its days: a day said again after another opens a new group. */
export function accountDays(lines: readonly string[]): AccountDay[] {
  const days: AccountDay[] = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    const read = readLine(line);
    const last = days.at(-1);
    if (read.day && read.day !== last?.day) days.push({ day: read.day, events: [] });
    else if (!last) days.push({ day: null, events: [] });
    days.at(-1)?.events.push({ time: read.time, text: read.text });
  }
  return days;
}

/** A fact's words with each amount of money apart, so the card stresses it ("R$ 6.000,00"). */
export function moneyParts(text: string): { text: string; money: boolean }[] {
  const parts: { text: string; money: boolean }[] = [];
  let at = 0;
  for (const match of text.matchAll(/R\$\s?\d{1,3}(?:\.\d{3})*(?:,\d{2})?/gu)) {
    const start = match.index ?? 0;
    if (start > at) parts.push({ text: text.slice(at, start), money: false });
    parts.push({ text: match[0], money: true });
    at = start + match[0].length;
  }
  if (at < text.length) parts.push({ text: text.slice(at), money: false });
  return parts;
}

/** A written account with the runs of empty lines (where a picture was pasted) closed to one, its words untouched. */
export function tidyAccount(text: string): string {
  return text
    .replace(/\r\n?/gu, "\n")
    .replace(/[ \t\u00a0]+$/gmu, "")
    .replace(/\n{3,}/gu, "\n\n")
    .trim();
}
