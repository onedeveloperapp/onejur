// The list of the firm's hearings (parity TR-043), where every count of hearings leads: its views with the count of
// each, one line per hearing (its kind and state, the day and hour in the court's zone, how and where, who goes, the
// client who will not be told, the firm's Google calendar when there is one, the case and the lawsuit) with the act
// it owes beside it (the result of a hearing past, the room of one by video, who goes when nobody was chosen, each on
// the case's hearing card where the form lives), paged in the database; and, above it, the publications triaged as a
// hearing that still owe one, with why OneJur left them to a person, each one click from its hearing or from "Já está
// resolvida", the outcome kept above the list after the row leaves.
import { CalendarCheckIcon, NewspaperIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { formatCnj } from "@onejur/rules/cnj";
import {
  agendaIslandWords,
  agendaWords as t,
  HEARING_VIEWS,
  OwingActs,
  OwingOutcomeProvider,
  type AgendaKey,
  type HearingList,
  type HearingListRow,
} from "../../../../domains/agenda/index.ts";
import { tribunaisHas, tribunaisWords, type TribunaisKey } from "../../../../domains/tribunais/index.ts";
import { buttonClass, ButtonLink } from "../../../../ui/button.tsx";
import { cn } from "../../../../ui/cn.ts";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { renderedNow } from "../../../../ui/time.ts";
import type { Tone } from "../../../../ui/tone.ts";
import { saveHearingAction, settleAction } from "./actions.ts";

const shownDay = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`;
const weekday = (day: string) =>
  new Intl.DateTimeFormat("pt-BR", { weekday: "long", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));

function stateOf(row: HearingListRow, now: number): { key: AgendaKey; tone: Tone } {
  if (row.status === "cancelled") return { key: "list.state.cancelled", tone: "neutral" };
  if (row.status === "held") return { key: "list.state.held", tone: "success" };
  return Date.parse(row.starts_at) < now
    ? { key: "list.state.no_result", tone: "warning" }
    : { key: "list.state.scheduled", tone: "primary" };
}

/** A room's address a person may open: an http(s) address only. */
const roomOf = (link: string | null): string | null => (link && /^https?:\/\/\S+$/iu.test(link) ? link : null);

function HearingLine({ row, now }: { row: HearingListRow; now: number }) {
  const state = stateOf(row, now);
  const ahead = row.status === "scheduled" && Date.parse(row.starts_at) >= now;
  const room = ahead && row.mode !== "presencial" ? roomOf(row.link) : null;
  const card = `/casos/${row.case_id}#audiencias`;
  const zone = row.zone === "America/Sao_Paulo" ? null : (row.zone.split("/").pop() ?? "").replace(/_/gu, " ");
  const facts = [
    t(`list.mode.${row.mode}`),
    row.place,
    row.attendee
      ? t(row.attendee_alone ? "list.attendee_alone" : "list.attendee", { name: row.attendee })
      : t("list.attendee_none"),
  ].filter((fact): fact is string => Boolean(fact));
  return (
    <li className="border-grey-100 flex flex-col gap-1.5 border-t py-3.5 first:border-t-0">
      <span className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-text-primary font-semibold">{t(`list.kind.${row.kind}`)}</span>
        <span className="flex flex-wrap items-center gap-2">
          {ahead && row.unnotified ? <Chip tone="error">{tribunaisWords("hearing.unnotified")}</Chip> : null}
          <Chip tone={state.tone}>{t(state.key)}</Chip>
        </span>
      </span>
      <span className="text-text-primary text-sm">
        {zone
          ? t("list.when_zone", { weekday: weekday(row.day), day: shownDay(row.day), time: row.time, zone })
          : t("list.when", { weekday: weekday(row.day), day: shownDay(row.day), time: row.time })}
      </span>
      <span className="text-text-secondary-dark text-sm">{facts.join(" · ")}</span>
      {row.status === "held" && row.result ? (
        <span className="text-text-secondary-dark text-sm">{t(`list.result.${row.result}`)}</span>
      ) : null}
      {row.status === "cancelled" && row.cancel_reason ? (
        <span className="text-text-secondary-dark text-sm">{t("list.cancelled", { reason: row.cancel_reason })}</span>
      ) : null}
      {ahead && row.unnotified ? (
        <span className="text-text-primary text-sm">{tribunaisWords("hearing.unnotified_line")}</span>
      ) : null}
      {row.calendar ? (
        <span className="text-text-muted flex items-center gap-1.5 text-xs">
          <CalendarCheckIcon size={14} aria-hidden />
          {t(`list.calendar.${row.calendar}`)}
        </span>
      ) : null}
      <span className="flex flex-wrap items-center gap-2 text-sm">
        <Link href={`/casos/${row.case_id}`} className="text-primary font-semibold">
          {row.case_number !== null ? t("list.case", { number: row.case_number }) : t("list.open_case")}
        </Link>
        {row.cnj ? (
          <span className="text-text-secondary-dark tabular-nums">{formatCnj(row.cnj) ?? row.cnj}</span>
        ) : null}
        {row.is_test ? <Chip>{t("list.test")}</Chip> : null}
      </span>
      {state.key === "list.state.no_result" || room || (ahead && !row.attendee) ? (
        <span className="flex flex-wrap items-center gap-2 pt-1">
          {state.key === "list.state.no_result" ? (
            <ButtonLink href={card} size="sm">
              {t("list.result_go")}
            </ButtonLink>
          ) : null}
          {room ? (
            <a
              href={room}
              target="_blank"
              rel="noreferrer noopener"
              className={buttonClass("primary", "sm", "no-underline")}
            >
              {t("list.room")}
            </a>
          ) : null}
          {ahead && !row.attendee ? (
            <ButtonLink href={card} size="sm" variant="outline">
              {t("list.who_go")}
            </ButtonLink>
          ) : null}
        </span>
      ) : null}
    </li>
  );
}

/** Why OneJur left an owing publication's hearing to a person, from the code of its reading. */
const refusedOf = (code: string): string | null =>
  tribunaisHas(`publication.hearing_refused.${code}`)
    ? tribunaisWords(`publication.hearing_refused.${code}` as TribunaisKey)
    : null;

export function HearingListView({ list, today }: { list: HearingList; today: string }) {
  const now = renderedNow();
  const words = agendaIslandWords();
  const total = list.counts[list.view] ?? 0;
  const first = list.page * list.size + 1;
  const last = Math.min(total, (list.page + 1) * list.size);
  const pageHref = (page: number) =>
    `/agenda?${new URLSearchParams({ ver: list.view, ...(page > 0 ? { pagina: String(page + 1) } : {}) }).toString()}`;
  return (
    <OwingOutcomeProvider>
      {list.owing.length > 0 ? (
        <Card>
          <CardTitle icon={<NewspaperIcon size={22} aria-hidden />} hint={t("owing.hint")}>
            {t(list.owing.length === 1 ? "owing.title_one" : "owing.title_many", { count: list.owing.length })}
          </CardTitle>
          <ul className="flex flex-col">
            {list.owing.map((row) => (
              <li key={row.id} className="border-grey-100 flex flex-col gap-2 border-t py-3.5 first:border-t-0">
                <span className="text-text-primary font-semibold">
                  {[row.kind, row.document_type].filter(Boolean).join(" · ")}
                </span>
                <span className="text-text-secondary-dark text-sm">
                  {t("owing.available", { day: shownDay(row.available_on), court: row.court })}
                </span>
                <span className="flex flex-wrap items-center gap-2 text-sm">
                  {row.case_id ? (
                    <Link href={`/casos/${row.case_id}`} className="text-primary font-semibold">
                      {row.case_number !== null ? t("list.case", { number: row.case_number }) : t("list.open_case")}
                    </Link>
                  ) : null}
                  {row.cnj ? (
                    <span className="text-text-secondary-dark tabular-nums">{formatCnj(row.cnj) ?? row.cnj}</span>
                  ) : null}
                  {row.is_test ? <Chip>{t("list.test")}</Chip> : null}
                </span>
                {refusedOf(row.code) ? (
                  <span className="text-text-secondary-dark text-sm">{refusedOf(row.code)}</span>
                ) : null}
                <OwingActs
                  publication={row.id}
                  lawsuit={row.lawsuit_id}
                  read={row.read}
                  today={today}
                  writes={list.writes}
                  words={words}
                  actions={{ saveHearing: saveHearingAction, settle: settleAction }}
                  caseNumber={row.case_number}
                />
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      <nav aria-label={t("list.views")} className="flex flex-wrap gap-2">
        {HEARING_VIEWS.map((view) => (
          <Link
            key={view}
            href={`/agenda?ver=${view}`}
            aria-current={view === list.view ? "page" : undefined}
            className={cn(
              "inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-sm font-semibold no-underline",
              view === list.view
                ? "border-primary bg-primary-tint text-text-primary"
                : "border-grey-100 text-text-secondary-dark hover:bg-grey-25",
            )}
          >
            {t(`list.view.${view}`)}
            <span className="text-text-muted font-normal">{list.counts[view] ?? 0}</span>
          </Link>
        ))}
      </nav>
      <Card>
        {list.rows.length === 0 ? (
          <EmptyState
            icon={<CalendarCheckIcon size={32} />}
            title={t(`list.empty.${list.view}_title`)}
            line={t(`list.empty.${list.view}_line`)}
          />
        ) : (
          <>
            <ul className="flex flex-col">
              {list.rows.map((row) => (
                <HearingLine key={row.id} row={row} now={now} />
              ))}
            </ul>
            {total > list.size ? (
              <nav aria-label={t("list.pages")} className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <span className="text-text-muted text-sm">{t("list.showing", { first, last, total })}</span>
                <span className="flex gap-2">
                  {list.page > 0 ? (
                    <Link href={pageHref(list.page - 1)} className="text-primary text-sm font-semibold">
                      {t("list.previous")}
                    </Link>
                  ) : null}
                  {last < total ? (
                    <Link href={pageHref(list.page + 1)} className="text-primary text-sm font-semibold">
                      {t("list.next")}
                    </Link>
                  ) : null}
                </span>
              </nav>
            ) : null}
          </>
        )}
      </Card>
    </OwingOutcomeProvider>
  );
}
