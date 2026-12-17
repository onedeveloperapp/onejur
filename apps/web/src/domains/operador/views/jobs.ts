// The queue as the operator's console reads it (parity OP-053) and the words of its times: what admin.jobs_console and
// admin.retention answer, the name of a kind of work, a cadence, how long a run took and how long a class is kept.
import { t, type OperadorKey } from "./words.ts";
import messages from "../messages.pt-BR.json" with { type: "json" };
import { LOCALE } from "@onejur/content";

export type JobOutcome = "done" | "retry" | "dead" | "lease_expired" | "merged";

export interface JobsConsole {
  worker_late: boolean;
  processes: { process: string; host: string | null; commit: string | null; at: string }[];
  lanes: { lane: string; enabled: boolean; concurrency: number; running: number; due: number }[];
  dead: { kind: string; code: string; count: number; firms: string[]; first_at: string; last_at: string }[];
  late: { kind: string; state: "queued" | "running"; count: number; since: string; stopped: boolean }[];
  retrying: { kind: string; code: string; count: number; next_at: string }[];
  schedules: {
    kind: string;
    every: number;
    next_run: string;
    last_run: string | null;
    enabled: boolean;
    outcome: JobOutcome | null;
    code: string | null;
    ended_at: string | null;
  }[];
  nets: { net: string; kind: string; times: number; last_at: string }[];
  day: { kind: string; done: number; failed: number; ms: number | null; last_at: string }[];
  failures: {
    id: number;
    kind: string;
    firm: string | null;
    outcome: JobOutcome;
    code: string | null;
    attempt: number;
    at: string;
  }[];
}

/** A class of data OneJur keeps (parity OP-042): its term, or neither months nor days while none is set. */
export interface RetentionClass {
  class: string;
  name: string;
  months: number | null;
  days: number | null;
  action: "drop_month" | "delete" | "clear";
  basis: string;
  last_at: Date | null;
  erased: number;
}

/** What a kind of work does, in words; its own name when the console has none yet. */
export function jobName(kind: string): string {
  const key = `job.${kind}`;
  return key in messages ? t(key as OperadorKey) : kind;
}

const DAY = 86_400;

/** How often a schedule runs, from its cadence in seconds. */
export function cadence(seconds: number): string {
  if (seconds === DAY) return t("jobs.every_day");
  if (seconds % DAY === 0) return t("jobs.every_days", { count: seconds / DAY });
  if (seconds === 3600) return t("jobs.every_hour");
  if (seconds % 3600 === 0) return t("jobs.every_hours", { count: seconds / 3600 });
  const minutes = Math.max(1, Math.round(seconds / 60));
  return minutes === 1 ? t("jobs.every_minute") : t("jobs.every_minutes", { count: minutes });
}

/** How long a run took; nothing when its start is not known. */
export function lasted(ms: number | null): string | null {
  if (ms === null || ms < 0) return null;
  if (ms < 1000) return t("jobs.took_ms", { count: ms });
  return t("jobs.took_s", { count: (ms / 1000).toLocaleString(LOCALE, { maximumFractionDigits: 1 }) });
}

/** The firms a failure touched: up to three by name, the rest counted. */
export function firmsLine(firms: readonly string[]): string | null {
  if (firms.length === 0) return null;
  const names = firms.slice(0, 3).join(", ");
  return firms.length > 3 ? t("jobs.firms_more", { names, count: firms.length - 3 }) : names;
}

/** How long a class of data is kept. */
export function keptFor(one: Pick<RetentionClass, "months" | "days">): string {
  if (one.months) return one.months === 1 ? t("keep.months_one") : t("keep.months", { count: one.months });
  if (one.days) return one.days === 1 ? t("keep.days_one") : t("keep.days", { count: one.days });
  return t("keep.none");
}
