// What the case has of the court (parity TB-032, TB-046): the deadlines of its lawsuits, open ones by their day, with a
// new one written for a lawsuit in court; and the publications the DJEN brought of them, newest first, with what
// OneJur read and the acts. A case with no lawsuit in court yet says what will come. Its own read: when it fails,
// only this card says so.
import { ClockIcon, NewspaperIcon } from "@phosphor-icons/react/ssr";
import {
  readCaseCourt,
  tribunaisRefusal as refusal,
  tribunaisWords as t,
} from "../../../../../domains/tribunais/index.ts";
import type { Claims } from "../../../../../infra/db.ts";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { DeadlineItem, deadlineActsWords } from "../../prazos/deadline-item.tsx";
import { PublicationItem, publicationActsWords } from "../../publicacoes/publication-item.tsx";
import { DeadlineForm, type DeadlineFormWords } from "./deadline-form.tsx";

const FORM_ERRORS = [
  "not_allowed",
  "not_in_visit",
  "deadline_days",
  "deadline_title",
  "start_day",
  "act_unknown",
  "lawsuit_not_found",
];

function formWords(): DeadlineFormWords {
  return {
    open: t("court.new_deadline"),
    lawsuit: t("court.lawsuit"),
    act: t("court.act"),
    actOther: t("court.act_other"),
    title: t("court.title_field"),
    days: t("court.days"),
    counting: t("court.counting"),
    business: t("counting.business"),
    calendar: t("counting.calendar"),
    startOn: t("court.start_on"),
    startHint: t("court.start_hint"),
    save: t("court.save"),
    saving: t("court.saving"),
    saved: t("court.saved"),
    back: t("acts.back"),
    failed: t("error.failed"),
    errors: Object.fromEntries(FORM_ERRORS.map((code) => [code, refusal(code)])),
  };
}

function cnjOf(cnj: string): string {
  return `${cnj.slice(0, 7)}-${cnj.slice(7, 9)}.${cnj.slice(9, 13)}.${cnj.slice(13, 14)}.${cnj.slice(14, 16)}.${cnj.slice(16)}`;
}

export async function CourtCard({ claims, caseId }: { claims: Claims; caseId: string }) {
  // A read that failed is undefined; null is a reader who does not work the firm's publications and deadlines (the
  // attendance), who reads nothing of them here.
  const court = await readCaseCourt(claims, caseId).catch(() => undefined);
  if (court === undefined) return <CardFailed what={t("court.title")} />;
  if (court === null) return null;
  const writes = court.can_triage;
  const nothing = court.publications.length === 0 && court.deadlines.length === 0;
  return (
    <Card id="prazos">
      <CardTitle icon={<ClockIcon size={22} aria-hidden />} hint={t("court.hint")}>
        {t("court.title")}
      </CardTitle>
      {nothing && court.lawsuits.length === 0 ? (
        <p className="text-text-secondary-dark m-0 text-sm">{t("court.none")}</p>
      ) : null}
      {court.lawsuits.length > 0 || court.deadlines.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h3 className="text-text-primary m-0 text-base font-bold">{t("court.deadlines")}</h3>
          {court.deadlines.length > 0 ? (
            <ul className="flex flex-col">
              {court.deadlines.map((d) => (
                <DeadlineItem
                  key={d.id}
                  d={d}
                  today={court.today}
                  canConfirm={court.can_confirm}
                  canWrite={writes}
                  showCase={false}
                  words={deadlineActsWords()}
                />
              ))}
            </ul>
          ) : null}
          {writes && court.lawsuits.length > 0 ? (
            <DeadlineForm
              caseId={caseId}
              lawsuits={court.lawsuits.map((l) => ({ id: l.id, label: `${l.court} · ${cnjOf(l.cnj)}` }))}
              acts={court.acts}
              words={formWords()}
            />
          ) : null}
        </section>
      ) : null}
      {court.publications.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h3 className="text-text-primary m-0 flex items-center gap-2 text-base font-bold">
            <NewspaperIcon size={18} aria-hidden />
            {t("court.publications")}
          </h3>
          <ul className="flex flex-col">
            {court.publications.map((p) => (
              <PublicationItem key={p.id} p={p} canTriage={writes} showCase={false} words={publicationActsWords()} />
            ))}
          </ul>
        </section>
      ) : null}
    </Card>
  );
}
