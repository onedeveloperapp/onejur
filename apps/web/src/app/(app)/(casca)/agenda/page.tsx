// The Agenda (parity TR-040 to TR-046; docs/PLANO.md F7; the canvas the owner approved on 2026-12-04). `?modo=mes`,
// `semana` or `dia` draws the calendars (the menu opens the month): the deadlines with the internal day beside the
// fatal one, the hearings and the sessions, the meetings, the publications, the tasks, the Conteúdo's pieces while the
// firm has it on, and the days with no deadline, each calendar and each person switched on and off, `?dia=`,
// `?desligar=` and `?sem=` kept in the address, and `?area=` the Funil's area whose meetings alone show (D37). With no mode it is the list of the hearings, where every count of
// hearings leads (`?ver=`, `?pagina=`), with the publications that still owe one above it. One read of the page: who
// looks and the month on screen, or a page of the list. Everyone of the firm sees everyone's (D45). The person's e-mail
// of the morning and calendar link are in a panel of the header, open from the start at `?assinar=1`.
import Link from "next/link";
import {
  agendaDayWords,
  agendaIslandWords,
  agendaModeOf,
  agendaRangeOf,
  AgendaCalendar,
  agendaWords as t,
  HEARING_VIEWS,
  MorningPanel,
  morningPreview,
  readAgenda,
  readAgendaDay,
  readCalendarsOff,
  readMeetingArea,
  readPeopleOff,
  todayInBrasilia,
  type AgendaMe,
} from "../../../../domains/agenda/index.ts";
import { LiveTopics } from "../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../infra/session.ts";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { renderedNow } from "../../../../ui/time.ts";
import { endLinkAction, morningAction, saveDeadlineAction, saveHearingAction, startLinkAction } from "./actions.ts";
import { HearingListView } from "./hearing-list.tsx";

export const metadata = { title: t("page.title") };

/** The topics the Agenda follows: what each of its calendars and its list reads. */
const TOPICS = ["prazos", "audiencias", "publicacoes", "reunioes", "tarefas", "conteudo"] as const;

function Morning({ me, now, open }: { me: AgendaMe; now: Date; open: boolean }) {
  return (
    <MorningPanel
      startOpen={open}
      on={me.me.morning_email}
      linkSince={me.me.link_at ? agendaDayWords(todayInBrasilia(new Date(me.me.link_at))) : null}
      wholeFirm={me.me.whole_firm}
      inVisit={me.me.in_visit}
      preview={morningPreview(me.morning, { userId: me.me.id, wholeFirm: me.me.whole_firm }, me.today, now)}
      words={agendaIslandWords()}
      actions={{ setMorning: morningAction, startLink: startLinkAction, endLink: endLinkAction }}
    />
  );
}

export default async function AgendaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const one = (key: string) => (typeof params[key] === "string" ? params[key] : undefined);
  const claims = await currentClaims();
  if (!claims) return null;
  const now = new Date(renderedNow());
  const today = todayInBrasilia(now);
  const mode = agendaModeOf(one("modo"));
  // The morning e-mail's link to the calendar's address opens its panel.
  const signing = one("assinar") === "1";

  if (mode === "lista") {
    const view = HEARING_VIEWS.find((v) => v === one("ver")) ?? "proximas";
    const asked = Number.parseInt(one("pagina") ?? "1", 10);
    const page = Number.isInteger(asked) && asked >= 1 && asked <= 10_000 ? asked - 1 : 0;
    const read = await readAgenda(claims, { kind: "list", view, page }).catch(() => null);
    const me = read?.viewer.ok ? read.me : null;
    return (
      <>
        <PageHeader
          title={t("page.title")}
          hint={t("page.hint")}
          aside={me ? <Morning me={me} now={now} open={signing} /> : null}
        />
        <nav
          aria-label={t("cal.modes")}
          className="border-grey-100 flex w-full rounded-md border p-0.5 sm:w-auto sm:self-end"
        >
          {(["mes", "semana", "dia"] as const).map((way) => (
            <Link
              key={way}
              href={`/agenda?modo=${way}`}
              className="text-text-secondary-dark hover:bg-grey-25 inline-flex h-8 flex-1 items-center justify-center rounded px-3 text-sm font-semibold no-underline sm:flex-none"
            >
              {t(`cal.mode_${way}`)}
            </Link>
          ))}
          <span
            aria-current="page"
            className="bg-primary-tint text-text-primary inline-flex h-8 flex-1 items-center justify-center rounded px-3 text-sm font-semibold sm:flex-none"
          >
            {t("cal.mode_lista")}
          </span>
        </nav>
        {me && read?.list ? (
          <HearingListView list={read.list} today={me.today} />
        ) : (
          <CardFailed what={t("page.failed_list")} />
        )}
        <LiveTopics topics={TOPICS} />
      </>
    );
  }

  const day = readAgendaDay(one("dia")) ?? today;
  const month = agendaRangeOf("mes", `${day.slice(0, 7)}-01`);
  const read = await readAgenda(claims, { kind: "days", from: month.from, to: month.to }).catch(() => null);
  const me = read?.viewer.ok ? read.me : null;
  return (
    <>
      <PageHeader
        title={t("page.title")}
        hint={t("page.hint")}
        aside={me ? <Morning me={me} now={now} open={signing} /> : null}
      />
      {me ? (
        <AgendaCalendar
          place={{
            mode,
            day: readAgendaDay(one("dia")),
            calendarsOff: readCalendarsOff(one("desligar")),
            peopleOff: readPeopleOff(one("sem")),
            area: readMeetingArea(one("area")),
          }}
          today={me.today}
          meId={me.me.id}
          people={me.team}
          writes={me.me.writes}
          acts={me.acts}
          words={agendaIslandWords()}
          actions={{ saveDeadline: saveDeadlineAction, saveHearing: saveHearingAction }}
          initial={read?.days ? { from: month.from, to: month.to, raw: read.days } : null}
          contentOn={me.content_on === true}
        />
      ) : (
        <CardFailed what={t("page.failed_calendar")} />
      )}
      <LiveTopics topics={TOPICS} />
    </>
  );
}
