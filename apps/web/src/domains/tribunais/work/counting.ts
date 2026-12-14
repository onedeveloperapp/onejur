// A deadline counted by the rule (parity TB-036 to TB-042; prazo-v3 of @onejur/rules/deadlines): the term, where its
// lawsuit runs and the court's calendar, read by the database; the count and the firm's internal day computed here and
// kept, settled as the firm lets. The rule never moves a confirmed day: the database sends it to be seen again.
import {
  computeDeadline,
  internalDeadline,
  type CalendarDay,
  type CalendarYear,
  type Justice,
} from "@onejur/rules/deadlines";
import type { TransactionSql } from "postgres";
import type { Handler } from "../../../infra/worker/types.ts";

interface CountTarget {
  days: number;
  counting: "business" | "calendar";
  trigger: "publication" | "day";
  start_on: string;
  portal_on: string | null;
  justice: Justice | null;
  comarca: string | null;
  kind: string | null;
  system: string | null;
  internal_days: number;
  years: CalendarYear[];
  calendar_days: CalendarDay[];
}

export function countOf(t: CountTarget) {
  const outcome = computeDeadline({
    trigger: t.trigger,
    on: String(t.start_on).slice(0, 10),
    days: t.days,
    counting: t.counting,
    place: { proceedingKind: t.kind, system: t.system, comarca: t.comarca },
    calendar: { years: t.years, days: t.calendar_days.map((day) => ({ ...day, day: String(day.day).slice(0, 10) })) },
    portalOn: t.portal_on ? String(t.portal_on).slice(0, 10) : null,
    ...(t.justice ? { justice: t.justice } : {}),
  });
  if (!outcome.ok) return { result: null, internal: null, failure: outcome.code };
  return { result: outcome.result, internal: internalDeadline(outcome.result, t.internal_days), failure: null };
}

export const countHandler: Handler = async (ctx) => {
  const id = ctx.job.key;
  const [row] = await ctx.sql<{ t: CountTarget | null }[]>`select worker.deadline_count_target(${id}::uuid) as t`;
  const target = row?.t;
  if (!target) return;
  const { result, internal, failure } = countOf(target);
  return async (tx: TransactionSql) => {
    const [saved] = await tx<{ s: string }[]>`
      select worker.deadline_counted(${id}::uuid, ${result === null ? null : tx.json(result as never)}::jsonb,
        ${internal}::date, ${failure}) as s`;
    ctx.log("deadline_counted", { deadline: id, outcome: saved?.s, failure });
  };
};
