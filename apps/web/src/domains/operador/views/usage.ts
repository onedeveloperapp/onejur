// What happened in the platform, as the operator's card reads it (parity OP-035): the daily summary summed by event,
// what a test did counted apart, the most frequent first.

/** One line of the daily summary: an event of a day, by who did it, a test or not. */
export interface UsageDay {
  /** How many days ago, by the day of Brasília. */
  ago: number;
  kind: string;
  description: string;
  actor: "onejur" | "pessoa";
  is_test: boolean;
  count: number;
}

export interface UsageTotal {
  kind: string;
  description: string;
  total: number;
  /** In the last seven days, today included. */
  week: number;
  /** Done by OneJur, the others by a person. */
  byOneJur: number;
  /** What a test did, in no other number. */
  tests: number;
}

export function usageTotals(days: readonly UsageDay[]): UsageTotal[] {
  const totals = new Map<string, UsageTotal>();
  for (const day of days) {
    const one = totals.get(day.kind) ?? {
      kind: day.kind,
      description: day.description,
      total: 0,
      week: 0,
      byOneJur: 0,
      tests: 0,
    };
    if (day.is_test) {
      one.tests += day.count;
    } else {
      one.total += day.count;
      if (day.ago < 7) one.week += day.count;
      if (day.actor === "onejur") one.byOneJur += day.count;
    }
    totals.set(day.kind, one);
  }
  return [...totals.values()].sort((a, b) => b.total - a.total || a.kind.localeCompare(b.kind));
}
