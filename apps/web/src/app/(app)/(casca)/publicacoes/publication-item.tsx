// One publication as the list and the case's card show it (parity TB-031, TB-032): the day, the court, the number
// and the case; the court's words, their start and end; what OneJur read, said as OneJur's, which may err; the deadlines
// it opened; and the acts a click away for who triages.
import Link from "next/link";
import {
  courtDay,
  tribunaisHas as has,
  tribunaisRefusal as refusal,
  tribunaisWords as t,
  type PublicationCategory,
  type PublicationRow,
  type TribunaisKey,
} from "../../../../domains/tribunais/index.ts";
import { Chip } from "../../../../ui/chip.tsx";
import { JudgmentQuestion, PublicationActs, type ActsWords } from "./publication-acts.tsx";

const CATEGORIES: readonly PublicationCategory[] = ["prazo", "audiencia", "decisao", "pagamento", "ciencia", "outro"];
const ERRORS = ["not_allowed", "not_in_visit", "publication_not_found", "publication_not_triaged", "settle_reason"];

export function publicationActsWords(): ActsWords {
  return {
    answer: t("publication.answer"),
    categories: Object.fromEntries(
      CATEGORIES.map((c) => [c, t(`category.${c}` as TribunaisKey)]),
    ) as ActsWords["categories"],
    hints: Object.fromEntries(
      CATEGORIES.map((c) => [c, t(`category_hint.${c}` as TribunaisKey)]),
    ) as ActsWords["hints"],
    answered: t("publication.answered", { category: "{category}" }),
    ack: t("publication.ack"),
    acked: t("publication.acked"),
    noDeadline: t("publication.no_deadline"),
    noDeadlineReason: t("publication.no_deadline_reason"),
    noDeadlineSaved: t("publication.no_deadline_saved"),
    settled: t("publication.settled"),
    settledReason: t("publication.settled_reason"),
    settledSaved: t("publication.settled_saved"),
    working: t("acts.working"),
    cancel: t("acts.back"),
    failed: t("error.failed"),
    errors: Object.fromEntries(ERRORS.map((code) => [code, refusal(code)])),
  };
}

const word = (key: string): string | null => (has(key) ? t(key as TribunaisKey) : null);

function formatCnj(cnj: string | null): string | null {
  if (!cnj || cnj.length !== 20) return cnj;
  return `${cnj.slice(0, 7)}-${cnj.slice(7, 9)}.${cnj.slice(9, 13)}.${cnj.slice(13, 14)}.${cnj.slice(14, 16)}.${cnj.slice(16)}`;
}

export function PublicationItem({
  p,
  canTriage,
  showCase = true,
  words,
}: {
  p: PublicationRow;
  canTriage: boolean;
  showCase?: boolean;
  words: ActsWords;
}) {
  const category = p.category ? t(`category.${p.category}` as TribunaisKey) : null;
  const accepted = p.deadline_read?.accepted ?? null;
  const notTaken =
    p.deadline_read && !accepted && p.deadline_read.code ? word(`refused.${p.deadline_read.code}`) : null;
  const action = p.action ? word(`action.${p.action}`) : null;
  const read = p.read_status !== "waiting" && p.read_status !== "reading";
  const open = canTriage && p.lawsuit_id !== null && p.active && !p.deadline_settled && read;
  const noDeadline = open && p.category === "prazo" && p.deadlines.length === 0;
  const noHearing = open && p.category === "audiencia" && !p.has_hearing;
  return (
    <li className="border-grey-100 flex flex-col gap-3 border-b py-4 last:border-b-0">
      <span className="flex flex-wrap items-center gap-2">
        <span className="text-text-primary text-sm font-bold">{courtDay(p.available_on)}</span>
        <span className="text-text-secondary-dark text-sm">
          {[p.court, formatCnj(p.cnj), p.document_type ?? p.kind].filter(Boolean).join(" · ")}
        </span>
        {!showCase ? null : p.case_id ? (
          <Link className="text-primary text-sm font-semibold" href={`/casos/${p.case_id}`}>
            {t("publication.case", { number: p.case_number ?? "" })}
          </Link>
        ) : (
          <span className="text-text-muted text-xs">{t("publication.no_case")}</span>
        )}
        {category ? (
          <Chip tone={p.triaged_by === "platform" ? "info" : "success"}>
            {category}
            {p.triaged_by === "platform" ? ` · ${t("publication.triaged_platform")}` : ""}
          </Chip>
        ) : null}
        {p.urgent ? <Chip tone="warning">{t("publication.urgent")}</Chip> : null}
        {p.origin === "history" ? <Chip>{t("publication.history")}</Chip> : null}
        {!p.active ? <Chip tone="error">{t("publication.cancelled")}</Chip> : null}
        {p.ack_mine ? <Chip tone="warning">{t("publication.ack_mine")}</Chip> : null}
      </span>
      <div className="flex flex-col gap-1">
        <span className="text-text-muted text-xs font-semibold uppercase">{t("publication.court_words")}</span>
        <p className="text-text-primary m-0 text-sm whitespace-pre-line">{p.head}</p>
        {p.tail ? (
          <>
            <p className="text-text-muted m-0 text-xs">{t("publication.read_more", { count: p.length })}</p>
            <p className="text-text-primary m-0 text-sm whitespace-pre-line">{p.tail}</p>
          </>
        ) : null}
        {!p.active && p.cancel_reason ? (
          <p className="text-text-secondary-dark m-0 text-sm">{p.cancel_reason}</p>
        ) : null}
      </div>
      {p.read_status === "waiting" || p.read_status === "reading" ? (
        <p className="text-text-secondary-dark m-0 text-sm">{t("publication.reading")}</p>
      ) : null}
      {p.read_status === "failed" && !p.category ? (
        <p className="text-text-secondary-dark m-0 text-sm">{t("publication.reading_failed")}</p>
      ) : null}
      {p.summary || p.suggested || accepted || notTaken || action ? (
        <div className="bg-grey-50 flex flex-col gap-1 rounded-lg p-3">
          <span className="text-text-primary text-sm font-semibold">{t("publication.what_read")}</span>
          {p.summary ? <p className="text-text-primary m-0 text-sm">{p.summary}</p> : null}
          {p.suggested ? (
            <p className="text-text-secondary-dark m-0 text-sm">
              {t("publication.suggested", { category: t(`category.${p.suggested}` as TribunaisKey).toLowerCase() })}
            </p>
          ) : null}
          {action ? (
            <p className="text-text-secondary-dark m-0 text-sm">{t("publication.action", { action })}</p>
          ) : null}
          {accepted ? (
            <p className="text-text-secondary-dark m-0 text-sm">
              {t("publication.deadline_from")}:{" "}
              {t("publication.deadline_days", {
                days: accepted.days,
                counting: t(`counting.${accepted.counting === "calendar" ? "calendar" : "business"}`),
              })}
            </p>
          ) : null}
          {notTaken ? (
            <p className="text-text-secondary-dark m-0 text-sm">
              {t("publication.deadline_not_taken", { why: notTaken })}
            </p>
          ) : null}
          <p className="text-text-muted m-0 text-xs">{t("publication.may_err")}</p>
        </div>
      ) : null}
      {p.deadlines.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {p.deadlines.map((d) => (
            <li key={d.id} className="text-text-primary text-sm">
              <Link className="text-primary font-semibold" href="/prazos">
                {d.title}
              </Link>
              {d.day ? ` · ${t("deadline.day", { day: courtDay(d.day) })}` : ` · ${t("deadline.counting")}`}
            </li>
          ))}
        </ul>
      ) : null}
      {p.acked_mine && !p.ack_owed ? (
        <p className="text-text-primary m-0 text-sm" role="status">
          {t("publication.acked")}
        </p>
      ) : null}
      {canTriage && p.judgment_asked ? (
        <JudgmentQuestion
          publication={p.id}
          words={{
            question: t("judgment.question"),
            yes: {
              procedente: t("judgment.yes.procedente"),
              parcial: t("judgment.yes.parcial"),
              improcedente: t("judgment.yes.improcedente"),
            },
            no: t("judgment.no"),
            said: t("judgment.said"),
            working: t("acts.working"),
            failed: t("error.failed"),
            errors: {
              judgment_result: t("error.judgment_result"),
              publication_not_found: t("error.publication_not_found"),
            },
          }}
        />
      ) : null}
      {canTriage ? (
        <PublicationActs
          publication={p.id}
          suggested={p.suggested}
          triage={p.category === null && p.read_status !== "waiting" && p.read_status !== "reading"}
          ack={p.ack_owed}
          noDeadline={noDeadline}
          noHearing={noHearing}
          words={words}
        />
      ) : null}
      {(noDeadline || noHearing) && p.case_id ? (
        // The hearing is registered where the publication that owes it is listed (the Agenda's list), which links the two
        // and closes the line; a deadline on the case's card (TR-043).
        <Link
          className="text-primary text-sm font-semibold"
          href={noHearing ? "/agenda" : `/casos/${p.case_id}#prazos`}
        >
          {noHearing ? t("publication.register_hearing") : t("publication.count_deadline")}
        </Link>
      ) : null}
    </li>
  );
}
