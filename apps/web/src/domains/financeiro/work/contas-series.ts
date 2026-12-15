// OneJur's series of the bills it sees every month (fin.series; FI-030): once a day, for every firm with its books open,
// the rule serie-v1 reads the movements of the last whole months, finds what repeated and the next bill each active
// series owes; the database writes them once, OneJur's, with the rule's version.
import {
  findSeries,
  nextSeriesDue,
  SERIE_RULE,
  seriesKnobs,
  takenKey,
  wholeMonths,
  type SeriesDirection,
  type SeriesMove,
} from "@onejur/rules/serie";
import type { Handler } from "../../../infra/worker/types.ts";

interface SeriesTarget {
  today: string;
  knobs: unknown;
  moves: {
    direction: SeriesDirection;
    counterparty: string | null;
    memo: string | null;
    category_id: string | null;
    cents: number | string;
    occurred_on: string;
  }[];
  open_bills: { direction: SeriesDirection; counterparty: string | null }[];
  keys: string[];
  series: { id: string; day: number; last_due_on: string | null }[];
}

export interface SeriesDecision {
  made: {
    direction: SeriesDirection;
    match_key: string;
    counterparty: string | null;
    category_id: string | null;
    cents: number;
    day: number;
    first_due: string | null;
  }[];
  bills: { series_id: string; due_on: string }[];
}

/** What the rule decides of a firm's series today. */
export function seriesDecision(target: SeriesTarget): SeriesDecision {
  const today = String(target.today).slice(0, 10);
  const knobs = seriesKnobs(target.knobs);
  const taken = new Set<string>(target.keys);
  for (const bill of target.open_bills) {
    const key = takenKey(bill.direction, bill.counterparty);
    if (key) taken.add(key);
  }
  const moves: SeriesMove[] = target.moves.map((move) => ({
    direction: move.direction,
    counterparty: move.counterparty,
    memo: move.memo,
    categoryId: move.category_id,
    cents: Number(move.cents),
    occurredOn: String(move.occurred_on).slice(0, 10),
  }));
  const made = findSeries(moves, wholeMonths(today, knobs.months), taken, knobs).map((found) => ({
    direction: found.direction,
    match_key: found.matchKey,
    counterparty: found.counterparty,
    category_id: found.categoryId,
    cents: found.cents,
    day: found.day,
    first_due: nextSeriesDue({ day: found.day, lastDueOn: null }, today, knobs),
  }));
  const bills = target.series.flatMap((series) => {
    const due = nextSeriesDue(
      { day: series.day, lastDueOn: series.last_due_on ? String(series.last_due_on).slice(0, 10) : null },
      today,
      knobs,
    );
    return due ? [{ series_id: series.id, due_on: due }] : [];
  });
  return { made, bills };
}

export const series: Handler = async ({ sql, log }) => {
  const [row] = await sql<{ f: string[] }[]>`select worker.fin_series_firms() as f`;
  const decided: { org: string; decision: SeriesDecision }[] = [];
  for (const org of row?.f ?? []) {
    const [read] = await sql<{ t: SeriesTarget | null }[]>`select worker.fin_series_target(${org}::uuid) as t`;
    if (!read?.t) continue;
    const decision = seriesDecision(read.t);
    if (decision.made.length > 0 || decision.bills.length > 0) decided.push({ org, decision });
  }
  return async (tx) => {
    let made = 0;
    let bills = 0;
    for (const { org, decision } of decided) {
      const [done] = await tx<{ r: { series: number; bills: number } }[]>`
        select worker.fin_series_write(${org}::uuid, ${tx.json(decision.made as never)}::jsonb,
                                       ${tx.json(decision.bills as never)}::jsonb, ${SERIE_RULE}) as r`;
      made += done?.r.series ?? 0;
      bills += done?.r.bills ?? 0;
    }
    log("series_written", { firms: decided.length, series: made, bills });
  };
};
