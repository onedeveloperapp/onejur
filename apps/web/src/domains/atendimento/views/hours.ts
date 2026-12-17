// Where a lawyer's next meeting hours go on the Horários tab (the review of 2026-12-17, atendimento-26): "Somar um
// horário" starts where the day's last span ends, with the length of one meeting, and never across another span; a day
// with no room left passes to the next one from nine o'clock. A span shorter than one meeting is said while it is typed.
// Pure, so a test reads each.

export interface Span {
  /** 0 is Sunday, as the database keeps it. */
  dia: number;
  de: string;
  ate: string;
}

const DAY_START = 9 * 60;
const DAY_END = 24 * 60 - 1;

const minutesOf = (time: string): number => {
  const [h, m] = time.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};
const timeOf = (minutes: number): string =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/** Whether a span is shorter than one meeting: no meeting fits in it. */
export function shortSpan(span: Pick<Span, "de" | "ate">, minutes: number): boolean {
  return minutesOf(span.ate) - minutesOf(span.de) < minutes;
}

/**
 * The span "Somar um horário" adds: on the day of the last span of the list (Monday when there is none), from the end
 * of that day's latest span (or nine o'clock), one meeting long; a day with no room passes to the next. Null when no
 * day of the week has room.
 */
export function nextSpan(spans: readonly Span[], minutes: number): Span | null {
  const first = spans.at(-1)?.dia ?? 1;
  for (let step = 0; step < 7; step += 1) {
    const dia = (first + step) % 7;
    const ends = spans.filter((span) => span.dia === dia).map((span) => minutesOf(span.ate));
    const from = Math.max(DAY_START, ...ends);
    if (from + minutes <= DAY_END) return { dia, de: timeOf(from), ate: timeOf(from + minutes) };
  }
  return null;
}
