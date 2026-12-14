// The limit to register for oral argument at a session of judgment (parity TB-057; sustentacao-v2 of
// @onejur/rules/sessions): the court's rule for the session's body and kind, over the court's calendar, read by the
// database; the limit counted here and kept. A court with no rule, or a rule counted from the pauta with no day of it,
// is said, never guessed.
import type { CalendarDay, CalendarYear, DeadlineCounting } from "@onejur/rules/deadlines";
import { oralArgumentLimit, type OralLimit } from "@onejur/rules/sessions";
import type { TransactionSql } from "postgres";
import type { Handler } from "../../../infra/worker/types.ts";

interface SessionTarget {
  session_on: string;
  session_hour: string | null;
  pauta_on: string | null;
  comarca: string | null;
  kind: string | null;
  system: string | null;
  rule: {
    until_kind: OralLimit;
    until_hour: string | null;
    until_hours: number | null;
    until_anchor: "session" | "day" | null;
    until_days: number | null;
    until_counting: DeadlineCounting | null;
    basis: string;
  } | null;
  years: CalendarYear[];
  calendar_days: CalendarDay[];
}

export function limitOf(t: SessionTarget) {
  if (!t.rule) return { limit: null, failure: "no_rule" };
  const outcome = oralArgumentLimit({
    startsOn: String(t.session_on).slice(0, 10),
    startsAt: t.session_hour,
    rule: {
      until: t.rule.until_kind,
      hour: t.rule.until_hour ? t.rule.until_hour.slice(0, 5) : null,
      hours: t.rule.until_hours,
      anchor: t.rule.until_anchor,
      days: t.rule.until_days,
      counting: t.rule.until_counting,
      basis: t.rule.basis,
    },
    calendar: { years: t.years, days: t.calendar_days.map((day) => ({ ...day, day: String(day.day).slice(0, 10) })) },
    place: { proceedingKind: t.kind, system: t.system, comarca: t.comarca },
    publishedOn: t.pauta_on ? String(t.pauta_on).slice(0, 10) : null,
  });
  return outcome.ok ? { limit: outcome.limit, failure: null } : { limit: null, failure: outcome.code };
}

export const sessionLimitHandler: Handler = async (ctx) => {
  const id = ctx.job.key;
  const [row] = await ctx.sql<{ t: SessionTarget | null }[]>`select worker.session_limit_target(${id}::uuid) as t`;
  const target = row?.t;
  if (!target) return;
  const { limit, failure } = limitOf(target);
  return async (tx: TransactionSql) => {
    const [saved] = await tx<{ s: string }[]>`
      select worker.session_limit_saved(${id}::uuid, ${limit === null ? null : tx.json(limit as never)}::jsonb,
        ${failure}) as s`;
    ctx.log("session_limit", { session: id, outcome: saved?.s, failure });
  };
};
