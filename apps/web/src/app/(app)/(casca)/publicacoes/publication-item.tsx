// One publication as the list and the case's card show it (parity TB-031, TB-032), read top to bottom as it is worked:
// the day it was made available and where it stands; its facts under their names (the court, the lawsuit, the kind,
// the case); the court's words, their start and end, read as words (never the marks of the gazette's page); what
// OneJur read, with "may err" behind its "i"; the deadline it opened, done, with the way to it; and the acts a click
// away for who triages: the six answers, OneJur's own triage confirmed or corrected, the acknowledgement, and the
// hearing it asks registered in place.
import Link from "next/link";
import { formatCnj } from "@onejur/rules/cnj";
import { agendaIslandWords, OwingActs, todayInBrasilia } from "../../../../domains/agenda/index.ts";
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
import { InfoHint } from "../../../../ui/info-hint.tsx";
import { renderedNow } from "../../../../ui/time.ts";
import { say } from "../../../../ui/words.ts";
import { saveHearingAction, settleAction } from "../agenda/actions.ts";
import { Facts } from "../prazos/facts.tsx";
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
    triagedAlone: t("publication.triaged_alone", { category: "{category}" }),
    right: t("publication.right"),
    rightSaved: t("publication.right_saved", { category: "{category}" }),
    correct: t("publication.correct"),
    triaging: t("acts.triaging"),
    ack: t("publication.ack"),
    acked: t("publication.acked"),
    acking: t("acts.acking"),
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
  const hearingWhy = noHearing && p.hearing_read?.code ? word(`hearing_refused.${p.hearing_read.code}`) : null;
  // OneJur's own triage, confirmed or corrected in place by who triages; said in the chip to who does not.
  const alone = p.triaged_by === "platform" && p.category !== null && p.active && read;
  const kind = p.document_type ?? p.kind;
  return (
    <li className="border-grey-100 flex flex-col gap-3 border-b py-4 last:border-b-0">
      <span className="flex flex-wrap items-center gap-2">
        <span className="text-text-primary text-sm font-bold">
          {t("publication.available_on", { day: courtDay(p.available_on) })}
        </span>
        {category ? (
          <Chip tone={p.triaged_by === "platform" ? "info" : "success"}>
            {category}
            {p.triaged_by === "platform" && !canTriage ? ` · ${t("publication.triaged_platform")}` : ""}
          </Chip>
        ) : null}
        {p.urgent ? <Chip tone="warning">{t("publication.urgent")}</Chip> : null}
        {p.origin === "history" ? <Chip>{t("publication.history")}</Chip> : null}
        {!p.active ? <Chip tone="error">{t("publication.cancelled")}</Chip> : null}
        {p.ack_mine ? <Chip tone="warning">{t("publication.ack_mine")}</Chip> : null}
      </span>
      <Facts
        facts={[
          [t("publication.fact.court"), [p.court, p.unit].filter(Boolean).join(", ")],
          [t("publication.fact.lawsuit"), p.cnj ? (formatCnj(p.cnj) ?? p.cnj) : null],
          [t("publication.fact.kind"), kind],
          [
            t("publication.fact.case"),
            !showCase ? null : p.case_id ? (
              <Link className="text-primary font-semibold" href={`/casos/${p.case_id}`}>
                {t("publication.case", { number: p.case_number ?? "" })}
              </Link>
            ) : (
              t("publication.no_case")
            ),
          ],
        ]}
      />
      <div className="bg-grey-50 flex flex-col gap-1 rounded-lg p-3">
        <span className="text-text-muted text-xs font-semibold uppercase">{t("publication.court_words")}</span>
        <p className="text-text-primary m-0 text-sm break-words whitespace-pre-line">{p.head}</p>
        {p.tail ? (
          <>
            <p className="text-text-muted m-0 text-xs">{t("publication.read_more")}</p>
            <p className="text-text-primary m-0 text-sm break-words whitespace-pre-line">{p.tail}</p>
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
        <div className="flex flex-col gap-1">
          <span className="flex items-center gap-2">
            <span className="text-text-primary text-sm font-semibold">{t("publication.what_read")}</span>
            <InfoHint
              text={t("publication.may_err")}
              openLabel={say("info.open_section")}
              closeLabel={say("info.close")}
            />
          </span>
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
        </div>
      ) : null}
      {p.deadlines.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {p.deadlines.map((d) => (
            <li key={d.id} className="text-text-primary flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <span className="flex items-center gap-2">
                <span aria-hidden className="bg-success size-2 shrink-0 rounded-full" />
                {d.day
                  ? t("publication.deadline_opened", { title: d.title, day: courtDay(d.day) })
                  : t("publication.deadline_counting", { title: d.title })}
              </span>
              {p.case_id ? (
                <Link className="text-primary font-semibold" href={`/casos/${p.case_id}#prazos`}>
                  {t("publication.see_deadline")}
                </Link>
              ) : null}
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
            working: t("acts.saying"),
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
          triage={p.category === null && read}
          triaged={alone ? p.category : null}
          ack={p.ack_owed}
          noDeadline={noDeadline}
          words={words}
        />
      ) : null}
      {noHearing && p.lawsuit_id ? (
        // The hearing a publication asks is registered on the publication itself, from what OneJur read of it, or the
        // publication said to ask none (TR-043): the same form as the Agenda's list.
        <div className="flex flex-col gap-2">
          {hearingWhy ? <p className="text-text-primary m-0 text-sm">{hearingWhy}</p> : null}
          <OwingActs
            publication={p.id}
            lawsuit={p.lawsuit_id}
            read={p.hearing_read?.accepted ?? null}
            today={todayInBrasilia(new Date(renderedNow()))}
            writes={canTriage}
            words={agendaIslandWords()}
            actions={{ saveHearing: saveHearingAction, settle: settleAction }}
          />
        </div>
      ) : null}
      {noDeadline && p.case_id ? (
        // A deadline is counted on the case's card, where its lawsuit is (TR-043).
        <Link className="text-primary text-sm font-semibold" href={`/casos/${p.case_id}#prazos`}>
          {t("publication.count_deadline")}
        </Link>
      ) : null}
    </li>
  );
}
