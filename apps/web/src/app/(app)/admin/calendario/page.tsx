// Calendário forense, the operator's console of a court's forensic calendar (parity TB-108, TB-A05): the calendars
// owed by courts with lawsuits in course (OwedCard, shown only while one is owed), a state court and
// a year chosen in the address (tribunal, ano; TJGO and this year by default), the days of that year with their kind
// and what the court's act calls them, each taken out with a confirmation, a form to add a day, and the year's check
// against the court's own act, marked again with its https address. Configuration is data: a deadline counted over a
// day that changed is counted again at once (private.calendar_day_recount).
import { CalendarBlankIcon, CheckCircleIcon, WarningIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  courtDay,
  courtWeekday,
  readCalendarDays,
  tribunaisRefusal,
  tribunaisWords as t,
  type CalendarDayKind,
  type CalendarDayRow,
  type TribunaisKey,
} from "../../../../domains/tribunais/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { ConfirmButton, type ActsWords } from "../../../../ui/acts-menu.tsx";
import { ButtonLink, buttonClass } from "../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { SelectField } from "../../../../ui/select-field.tsx";
import type { Tone } from "../../../../ui/tone.ts";
import { removeDayAction } from "./actions.ts";
import { DayForm, YearForm, type CalendarWords } from "./calendar-forms.tsx";
import { calendarHref, OwedCard } from "./owed-card.tsx";

export const metadata = { title: t("console.calendar_title") };

const YEAR = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric" });
const COURT = /^TJ[A-Z]{2,3}$/u;
const KINDS: readonly CalendarDayKind[] = ["closed", "partial", "suspended"];
const KIND_WORD: Record<CalendarDayKind, TribunaisKey> = {
  closed: "console.kind_closed",
  partial: "console.kind_partial",
  suspended: "console.kind_suspended",
};
const KIND_TONE: Record<CalendarDayKind, Tone> = { closed: "neutral", partial: "info", suspended: "warning" };
const CODES = ["not_operator", "day_invalid", "day_not_found", "year_invalid", "invalid", "no_session", "in_visit"];

type Search = { tribunal?: string; ano?: string };

function refusals(): Record<string, string> {
  return Object.fromEntries(CODES.map((code) => [code, tribunaisRefusal(code)]));
}

function actsWords(): ActsWords {
  return {
    back: t("console.back"),
    confirm: t("console.confirm"),
    save: t("console.save"),
    working: t("console.working"),
    failed: t("error.failed"),
    errors: refusals(),
  };
}

function formWords(save: string, saved: string): CalendarWords {
  return { save, saving: t("console.saving"), saved, failed: t("error.failed"), errors: refusals() };
}

function Picker({
  court,
  year,
  courts,
}: {
  court: string;
  year: number;
  courts: { court: string; uf: string; years: { year: number }[] }[];
}) {
  const options = courts.length
    ? courts.map((one) => ({ value: one.court, label: `${one.court} · ${one.uf}` }))
    : [{ value: court, label: court }];
  const years = courts.find((one) => one.court === court)?.years.map((one) => one.year) ?? [];
  return (
    <Card>
      <form action="/admin/calendario" method="get" className="flex flex-wrap items-end gap-3">
        <SelectField
          id="calendario-tribunal"
          name="tribunal"
          label={t("console.pick_court")}
          options={options}
          defaultValue={court}
          className="min-w-48"
        />
        <label className="flex w-32 flex-col gap-1.5">
          <span className="text-text-primary text-sm font-semibold">{t("console.pick_year")}</span>
          <input
            name="ano"
            type="number"
            min={2020}
            max={2100}
            required
            defaultValue={year}
            className="bg-background-paper text-text-primary border-grey-200 h-11 rounded-md border px-3 text-base"
          />
        </label>
        <button type="submit" className={buttonClass("primary", "md")}>
          {t("console.pick_go")}
        </button>
      </form>
      {years.length ? (
        <nav aria-label={t("console.pick_year")} className="flex flex-wrap gap-2">
          {years.map((one) => (
            <ButtonLink
              key={one}
              href={calendarHref(court, one)}
              variant={one === year ? "primary" : "outline"}
              size="sm"
              aria-current={one === year ? "page" : undefined}
            >
              {String(one)}
            </ButtonLink>
          ))}
        </nav>
      ) : null}
    </Card>
  );
}

function DayRow({ day, court }: { day: CalendarDayRow; court: string }) {
  return (
    <li className="border-grey-100 flex flex-wrap items-center justify-between gap-3 border-t py-3 first:border-t-0 first:pt-0 last:pb-0">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-text-primary font-semibold">{courtWeekday(day.day)}</span>
          <Chip tone={KIND_TONE[day.kind]}>{t(KIND_WORD[day.kind])}</Chip>
        </div>
        <span className="text-text-secondary-dark text-sm">{day.label}</span>
        {day.comarcas.length ? (
          <span className="text-text-muted text-xs">{t("console.comarcas", { list: day.comarcas.join(", ") })}</span>
        ) : null}
      </div>
      <ConfirmButton
        variant="text"
        act={{
          key: `remove-${day.id}`,
          label: t("console.remove"),
          title: t("console.remove_title", { day: courtDay(day.day), court }),
          line: t("console.remove_line"),
          confirm: t("console.remove"),
          run: removeDayAction.bind(null, day.id),
        }}
        words={actsWords()}
      />
    </li>
  );
}

export default async function CalendarConsolePage({ searchParams }: { searchParams: Promise<Search> }) {
  const query = await searchParams;
  const thisYear = Number(YEAR.format(new Date()));
  const court = query.tribunal && COURT.test(query.tribunal) ? query.tribunal : "TJGO";
  const asked = Number.parseInt(query.ano ?? "", 10);
  const year = asked >= 2020 && asked <= 2100 ? asked : thisYear;
  const claims = await currentClaims();
  const read = claims ? await readCalendarDays(claims, court, year).catch(() => null) : null;
  const header = (
    <PageHeader
      title={t("console.calendar_title")}
      hint={t("console.calendar_hint")}
      aside={
        <ButtonLink href="/admin/tribunais" variant="text" size="sm">
          {t("console.back_courts")}
        </ButtonLink>
      }
    />
  );
  if (!read?.calendar) {
    return (
      <>
        {header}
        <CardFailed title={t("console.calendar_title")} what={t("console.calendar_what")} />
      </>
    );
  }
  const { calendar, courts, owed } = read;
  const checked = calendar.year?.checked_on ? calendar.year : null;
  return (
    <>
      {header}
      <OwedCard owed={owed} />
      <Picker court={court} year={year} courts={courts} />
      <Card>
        <CardTitle icon={<CalendarBlankIcon size={22} aria-hidden />}>
          {t("console.days_title", { court, year })}
        </CardTitle>
        {calendar.days.length === 0 ? (
          <EmptyState icon={<CalendarBlankIcon size={32} aria-hidden />} title={t("console.days_none")} />
        ) : (
          <ul className="flex flex-col">
            {calendar.days.map((day) => (
              <DayRow key={day.id} day={day} court={court} />
            ))}
          </ul>
        )}
      </Card>
      <Card>
        <CardTitle>{t("console.add_title")}</CardTitle>
        <DayForm
          key={`${court}-${year}`}
          court={court}
          year={year}
          kinds={KINDS.map((kind) => ({ value: kind, label: t(KIND_WORD[kind]) }))}
          labels={{
            day: t("console.add_day"),
            kind: t("console.add_kind"),
            label: t("console.add_label"),
            labelHint: t("console.add_label_hint"),
          }}
          words={formWords(t("console.add_save"), t("console.add_saved"))}
        />
      </Card>
      <Card>
        <CardTitle>{t("console.check_title")}</CardTitle>
        {checked?.checked_on ? (
          <Notice tone="success" icon={<CheckCircleIcon size={18} />}>
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {t("console.checked_on", { day: courtDay(checked.checked_on) })}
              {checked.source_url ? (
                <Link
                  href={checked.source_url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary hover:text-primary-strong text-sm font-semibold"
                >
                  {t("console.check_source_link")}
                </Link>
              ) : null}
            </span>
          </Notice>
        ) : (
          <Notice tone="warning" icon={<WarningIcon size={18} />}>
            {t("console.unchecked", { year })}
          </Notice>
        )}
        {checked?.note ? <p className="text-text-secondary-dark text-sm">{checked.note}</p> : null}
        <YearForm
          key={`${court}-${year}`}
          court={court}
          year={year}
          sourceUrl={calendar.year?.source_url ?? ""}
          note={calendar.year?.note ?? ""}
          labels={{
            source: t("console.check_source"),
            sourceHint: t("console.check_source_hint"),
            note: t("console.check_note"),
          }}
          words={formWords(t("console.check_save"), t("console.check_saved"))}
        />
      </Card>
    </>
  );
}
