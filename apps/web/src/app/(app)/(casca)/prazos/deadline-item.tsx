// One deadline as the list and the case's card show it (parity TB-037, TB-038, TB-045, TB-046): the day it is kept to
// (the rule's before a confirmation), the distance and the internal day, who confirmed (OneJur, on the rule's day, or a
// person, with why another day), why it is to be seen again, how the rule counted (from when, what it skipped, where
// the last day moved) and what it could not know, and the acts.
import Link from "next/link";
import {
  courtDay,
  courtWeekday,
  daysBetween,
  tribunaisHas as has,
  tribunaisRefusal as refusal,
  tribunaisWords as t,
  type DeadlineRow,
  type TribunaisKey,
} from "../../../../domains/tribunais/index.ts";
import { Chip } from "../../../../ui/chip.tsx";
import type { Tone } from "../../../../ui/tone.ts";
import { DeadlineActs, type DeadlineActsWords } from "./deadline-acts.tsx";

const ERRORS = [
  "not_allowed",
  "not_in_visit",
  "deadline_not_found",
  "deadline_not_confirmable",
  "confirm_reason",
  "deadline_day",
  "cancel_reason",
  "portal_day",
  "deadline_closed",
  "deadline_not_open",
  "deadline_not_done",
  "deadline_not_cancellable",
];

export function deadlineActsWords(): DeadlineActsWords {
  return {
    confirm: t("deadline.confirm"),
    confirmDay: t("deadline.confirm_day"),
    confirmReason: t("deadline.confirm_reason"),
    confirmReasonHint: t("deadline.confirm_reason_hint"),
    confirmed: t("deadline.confirmed", { day: "{day}" }),
    done: t("deadline.done"),
    doneSaved: t("deadline.done_saved"),
    reopen: t("deadline.reopen"),
    reopened: t("deadline.reopened"),
    cancel: t("deadline.cancel"),
    cancelReason: t("deadline.cancel_reason"),
    cancelled: t("deadline.cancelled"),
    recount: t("deadline.recount"),
    recounting: t("deadline.recounting"),
    portal: t("deadline.portal"),
    portalHint: t("deadline.portal_hint"),
    working: t("acts.working"),
    back: t("acts.back"),
    failed: t("error.failed"),
    errors: Object.fromEntries(ERRORS.map((code) => [code, refusal(code)])),
  };
}

const word = (key: string, values?: Record<string, string | number>): string | null =>
  has(key) ? t(key as TribunaisKey, values) : null;

function distance(today: string, day: string): string {
  const n = daysBetween(today, day);
  if (n === 0) return t("deadline.today");
  if (n === 1) return t("deadline.tomorrow");
  return n > 0 ? t("deadline.in_days", { days: n }) : t("deadline.ago", { days: -n });
}

function tone(d: DeadlineRow, today: string): Tone {
  if (d.status === "review") return "warning";
  if (d.status === "to_confirm" || d.status === "counting") return "info";
  if (d.status === "done") return "success";
  if (d.day && daysBetween(today, d.day) < 0) return "error";
  if (d.day && daysBetween(today, d.day) <= 3) return "warning";
  return "primary";
}

export function DeadlineItem({
  d,
  today,
  canConfirm,
  canWrite,
  showCase = true,
  words,
}: {
  d: DeadlineRow;
  today: string;
  canConfirm: boolean;
  canWrite: boolean;
  showCase?: boolean;
  words: DeadlineActsWords;
}) {
  const assumptions = d.assumptions
    .map((a) =>
      word(`assumption.${a.code}`, {
        years: (a.years ?? []).join(", "),
        day: a.day ? courtDay(a.day) : "",
        label: a.label ?? "",
      }),
    )
    .filter((line): line is string => line !== null);
  const skipped = d.skipped.map((s) => {
    const label = s.label || word(`skip.${s.reason}`) || "";
    return s.from === s.to
      ? t("deadline.skipped_one", { from: courtDay(s.from), label })
      : t("deadline.skipped", { from: courtDay(s.from), to: courtDay(s.to), label });
  });
  const review = d.review_reason ? word(`review.${d.review_reason}`) : null;
  return (
    <li className="border-grey-100 flex flex-col gap-3 border-b py-4 last:border-b-0">
      <span className="flex flex-wrap items-center gap-2">
        <Chip tone={tone(d, today)}>{d.day ? courtWeekday(d.day) : t("deadline.counting")}</Chip>
        {d.day && d.status !== "done" ? (
          <span className="text-text-primary text-sm font-semibold">{distance(today, d.day)}</span>
        ) : null}
        <span className="text-text-primary text-sm font-bold">{d.title}</span>
        {showCase ? (
          <Link className="text-primary text-sm font-semibold" href={`/casos/${d.case_id}`}>
            {t("deadline.case", { number: d.case_number ?? "" })}
          </Link>
        ) : null}
        {d.court ? <span className="text-text-secondary-dark text-sm">{d.court}</span> : null}
      </span>
      <span className="text-text-secondary-dark flex flex-wrap gap-x-3 gap-y-1 text-sm">
        <span>{t("publication.deadline_days", { days: d.days, counting: t(`counting.${d.counting}`) })}</span>
        {d.internal_on && d.status === "open" ? (
          <span>{t("deadline.internal", { day: courtDay(d.internal_on) })}</span>
        ) : null}
        {d.status === "to_confirm" && d.due_on ? (
          <span>{t("deadline.rule_day", { day: courtDay(d.due_on) })}</span>
        ) : null}
        {d.status === "open" && d.confirmed_alone ? <span>{t("deadline.confirmed_alone")}</span> : null}
        {d.status === "open" && !d.confirmed_alone && d.confirmed_by ? (
          <span>{t("deadline.confirmed_by", { name: d.confirmed_by })}</span>
        ) : null}
        {d.confirm_reason ? <span>{t("deadline.confirmed_other", { reason: d.confirm_reason })}</span> : null}
        {d.status === "done" && d.done_at ? <span>{t("deadline.done_on", { day: courtDay(d.done_at) })}</span> : null}
      </span>
      {review ? <p className="text-text-primary m-0 text-sm font-semibold">{review}</p> : null}
      {d.rule ? (
        <details className="text-sm">
          <summary className="text-primary cursor-pointer font-semibold">{t("deadline.how")}</summary>
          <div className="text-text-secondary-dark mt-2 flex flex-col gap-1">
            {d.published_on ? (
              <p className="m-0">{t("deadline.published_on", { day: courtDay(d.published_on) })}</p>
            ) : null}
            <p className="m-0">{t("deadline.started", { day: courtDay(d.start_on) })}</p>
            {skipped.map((line) => (
              <p key={line} className="m-0">
                {line}
              </p>
            ))}
            {d.moved ? (
              <p className="m-0">
                {t("deadline.moved", { from: courtDay(d.moved.from), to: courtDay(d.moved.to), label: d.moved.label })}
              </p>
            ) : null}
            {assumptions.map((line) => (
              <p key={line} className="text-text-primary m-0">
                {line}
              </p>
            ))}
            <p className="text-text-muted m-0 text-xs">{t("deadline.may_err")}</p>
          </div>
        </details>
      ) : null}
      {canWrite && d.status !== "cancelled" && d.status !== "counting" ? (
        <DeadlineActs
          deadline={d.id}
          status={d.status}
          ruleDay={d.due_on}
          publication={d.trigger === "publication"}
          canConfirm={canConfirm}
          words={words}
        />
      ) : null}
    </li>
  );
}
