/**
 * The series OneJur makes of a bill it sees every month (serie-v1; docs/PLANO.md 4.8, F10; parity FI-030): a movement
 * of the books (an income or an expense, never a transfer, a client's money or the payment of a bill) seen once in
 * each of the last whole months the setting asks (three), of the same counterparty (or, with none, the same words of the
 * bank's memo without its numbers), the same way of the money and values within the setting's spread of each other
 * (20%), with no bill still open of that counterparty and way, becomes a series of OneJur's. A series writes its next
 * bill on the day it is usually paid (never after the 28th), within the setting's days ahead (31), once the one before
 * is no longer open. Pure: the database gives the movements, the open bills and the series it keeps, and stores what
 * this decided with the rule's version.
 */

export const SERIE_RULE = "serie-v1";

export type SeriesDirection = "pay" | "receive";

export interface SeriesKnobs {
  months: number;
  spreadPercent: number;
  aheadDays: number;
}

export const SERIES_KNOBS: SeriesKnobs = { months: 3, spreadPercent: 20, aheadDays: 31 };

/** The knobs as the setting keeps them, each within its bounds; anything unreadable is the default. */
export function seriesKnobs(raw: unknown): SeriesKnobs {
  const value = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const int = (key: string, fallback: number, least: number, most: number) => {
    const number = Number(value[key]);
    return Number.isInteger(number) && number >= least && number <= most ? number : fallback;
  };
  return {
    months: int("series_months", SERIES_KNOBS.months, 2, 12),
    spreadPercent: int("series_spread_percent", SERIES_KNOBS.spreadPercent, 0, 100),
    aheadDays: int("series_ahead_days", SERIES_KNOBS.aheadDays, 1, 90),
  };
}

/** A movement of the books, as the database gives it. */
export interface SeriesMove {
  direction: SeriesDirection;
  counterparty: string | null;
  memo: string | null;
  categoryId: string | null;
  /** Always positive. */
  cents: number;
  occurredOn: string;
}

/**
 * What tells two movements apart as one bill: the counterparty's words, else the memo's without its numbers, with no
 * accent, case or sign, joined by dashes, at most 200 letters; null when nothing of three letters is left.
 */
export function seriesKey(counterparty: string | null, memo: string | null): string | null {
  const words = (value: string | null) =>
    String(value ?? "")
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/gu, " ")
      .trim();
  const who = words(counterparty);
  const source = who || words(String(memo ?? "").replace(/[0-9]+/gu, " "));
  const key = source.split(" ").filter(Boolean).join("-").slice(0, 200).replace(/-+$/u, "");
  return key.length >= 3 ? key : null;
}

/** A series to make. */
export interface SeriesFound {
  direction: SeriesDirection;
  matchKey: string;
  counterparty: string | null;
  categoryId: string | null;
  cents: number;
  day: number;
}

const monthOf = (day: string) => day.slice(0, 7);

/**
 * The series the movements of the last whole months make: one movement in each month, no more, values within the
 * spread, and no open bill nor series already kept (made or stopped) of the same way and key. `months` are the whole
 * months looked at, as YYYY-MM.
 */
export function findSeries(
  moves: readonly SeriesMove[],
  months: readonly string[],
  taken: ReadonlySet<string>,
  knobs: SeriesKnobs = SERIES_KNOBS,
): SeriesFound[] {
  const wanted = new Set(months);
  const groups = new Map<string, { direction: SeriesDirection; key: string; moves: SeriesMove[] }>();
  for (const move of moves) {
    if (!wanted.has(monthOf(move.occurredOn)) || !(move.cents > 0)) continue;
    const key = seriesKey(move.counterparty, move.memo);
    if (!key) continue;
    const id = `${move.direction}|${key}`;
    const group = groups.get(id) ?? { direction: move.direction, key, moves: [] };
    group.moves.push(move);
    groups.set(id, group);
  }
  const found: SeriesFound[] = [];
  for (const [id, group] of groups) {
    if (taken.has(id)) continue;
    const seen = new Set(group.moves.map((move) => monthOf(move.occurredOn)));
    if (group.moves.length !== months.length || seen.size !== months.length) continue;
    const values = group.moves.map((move) => move.cents).sort((a, b) => a - b);
    const least = values[0] ?? 0;
    const most = values[values.length - 1] ?? 0;
    if (most * 100 > least * (100 + knobs.spreadPercent)) continue;
    const latest = [...group.moves].sort((a, b) => b.occurredOn.localeCompare(a.occurredOn));
    const middle =
      values.length % 2 === 1
        ? (values[(values.length - 1) / 2] ?? 0)
        : ((values[values.length / 2 - 1] ?? 0) + (values[values.length / 2] ?? 0)) / 2;
    const days = group.moves.map((move) => Number(move.occurredOn.slice(8, 10)));
    const day = Math.min(28, Math.max(1, Math.round(days.reduce((sum, value) => sum + value, 0) / days.length)));
    found.push({
      direction: group.direction,
      matchKey: group.key,
      counterparty: latest.find((move) => move.counterparty)?.counterparty?.slice(0, 120) ?? null,
      categoryId: latest.find((move) => move.categoryId)?.categoryId ?? null,
      cents: Math.round(middle),
      day,
    });
  }
  return found.sort((a, b) => a.direction.localeCompare(b.direction) || a.matchKey.localeCompare(b.matchKey));
}

/** The key a bill or a series is taken by: its way and the key of its counterparty. */
export const takenKey = (direction: SeriesDirection, counterparty: string | null, memo: string | null = null) => {
  const key = seriesKey(counterparty, memo);
  return key ? `${direction}|${key}` : null;
};

const DAY_MS = 86_400_000;
const addDays = (day: string, days: number) =>
  new Date(Date.parse(`${day}T12:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
const nextMonth = (day: string) => {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + 1);
  return date.toISOString().slice(0, 10);
};

/**
 * The due day of a series' next bill, or null while it owes none: on the series' day of this month or, once it
 * passed, of the next; always after the last one written; only within the days ahead.
 */
export function nextSeriesDue(
  series: { day: number; lastDueOn: string | null },
  today: string,
  knobs: SeriesKnobs = SERIES_KNOBS,
): string | null {
  let due = `${today.slice(0, 8)}${String(series.day).padStart(2, "0")}`;
  if (due < today) due = nextMonth(due);
  if (series.lastDueOn && due <= series.lastDueOn) due = nextMonth(series.lastDueOn);
  return due > addDays(today, knobs.aheadDays) ? null : due;
}

/** The whole months before the month of a day, the oldest first, as YYYY-MM. */
export function wholeMonths(today: string, count: number): string[] {
  const months: string[] = [];
  const date = new Date(`${today.slice(0, 7)}-15T12:00:00Z`);
  for (let at = count; at >= 1; at -= 1) {
    const month = new Date(date);
    month.setUTCMonth(date.getUTCMonth() - at);
    months.push(month.toISOString().slice(0, 7));
  }
  return months;
}
