// The Hoje (parity TR-001 to TR-011; the canvas of the Hoje, 2026-12-04): who opens it sees only what they do or decide
// (grouped as the header counts it), what OneJur did, the firm's numbers of the period beside the span before, the week's
// deadlines and publications for who works them, the week's Conteúdo while the firm has it on (F12), and the firm's
// cases (the empty Hoje says OneJur waits for the first case: it opens them from the conversation, never as the firm's
// step). Each part reads and fails on its own, with "Tentar de novo" in its place; the Hoje never falls whole. It
// follows the firm while open.
import {
  ArrowDownIcon,
  ArrowUpIcon,
  BriefcaseIcon,
  ChatsCircleIcon,
  ClockIcon,
  FileArrowUpIcon,
  MoonIcon,
  RobotIcon,
} from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { cache, Suspense, type ReactNode } from "react";
import { readSetupFacts } from "../../../../domains/identidade/index.ts";
import { casesWords } from "../../../../domains/casos/index.ts";
import { financeiroWords, OverdueCard, readOverdueValues } from "../../../../domains/financeiro/index.ts";
import { brasiliaDay, ContentWeekCard, marketingWords, readContentWeek } from "../../../../domains/marketing/index.ts";
import { readFrame } from "../../../../domains/plataforma/index.ts";
import {
  durationSaid,
  greetingOf,
  moveOf,
  periodOf,
  PERIODS,
  readHomeCases,
  readHomeNumbers,
  readHomeWeek,
  readNightSummary,
  readWorkTimeline,
  trabalhoHas,
  trabalhoWords as t,
  type HomeSpan,
  type PeriodKey,
  type TrabalhoKey,
} from "../../../../domains/trabalho/index.ts";
import { LiveTopics } from "../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../infra/session.ts";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { LiveLine } from "../../../../ui/live-line.tsx";
import { liveWords } from "../../../../ui/live-words.ts";
import { NumberCard } from "../../../../ui/number-card.tsx";
import { Skeleton } from "../../../../ui/skeleton.tsx";
import { ago, say } from "../../../../ui/words.ts";
import { WaitingBody, WaitingSkeleton } from "../espera/waiting-body.tsx";
import { NightAsk } from "./night-ask.tsx";
import { READY_KINDS, ReadyCard } from "./ready-card.tsx";
import { TasksToday } from "./tasks-today.tsx";

export const metadata = { title: say("frame.menu.inicio") };

const DAY = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "America/Sao_Paulo",
});
const SHORT = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "UTC" });
const k = (key: string) => (trabalhoHas(key) ? t(key as TrabalhoKey) : key);
const casesOf = cache(async () => {
  const claims = await currentClaims();
  return claims ? readHomeCases(claims).catch(() => null) : null;
});

function PartSkeleton() {
  return (
    <Card aria-busy="true">
      <span className="sr-only">{say("loading")}</span>
      <Skeleton className="h-[18px] w-48" />
      <Skeleton className="h-11 rounded-md" />
    </Card>
  );
}

async function Head() {
  const claims = await currentClaims();
  if (!claims) return null;
  const [frame, cases] = await Promise.all([readFrame(claims).catch(() => null), casesOf()]);
  const now = new Date();
  const first = (frame?.frame.personName ?? "").trim().split(/\s+/u)[0] ?? "";
  return (
    <div className="flex flex-col gap-1">
      <p className="text-text-secondary-dark text-sm">
        {[DAY.format(now), frame?.frame.firmName].filter(Boolean).join(" · ")}
      </p>
      <p className="text-text-primary-dark text-xl font-bold">
        {first ? t(`home.greeting.${greetingOf(now)}`, { name: first }) : t(`home.greeting_plain.${greetingOf(now)}`)}
      </p>
      {cases && cases.modules.length > 0 ? (
        <p className="flex flex-wrap gap-3 text-sm">
          {cases.modules.map((module) => (
            <Link key={module.key} className="text-primary font-semibold" href={`/casos?modulo=${module.key}`}>
              {module.name}
            </Link>
          ))}
        </p>
      ) : null}
    </div>
  );
}

async function Decide() {
  const claims = await currentClaims();
  if (!claims) return null;
  // A setup that cannot be read leaves the card out; the list beside it then says every line, these included.
  const read = await readSetupFacts(claims).catch(() => null);
  const facts = read?.viewer.ok && read.facts?.manages ? read.facts : null;
  const lawyer = read?.viewer.firm_function === "socio" || read?.viewer.firm_function === "advogado";
  return (
    <>
      {facts ? <ReadyCard facts={facts} lawyer={lawyer} /> : null}
      <Card>
        <Suspense fallback={<WaitingSkeleton />}>
          <WaitingBody notices={false} leaveOut={facts ? READY_KINDS : []} />
        </Suspense>
      </Card>
    </>
  );
}

/** The night's summary (TR-002): the numbers are the system's, the text may err; a person asks it again. */
async function Night() {
  const claims = await currentClaims();
  if (!claims) return null;
  const summary = await readNightSummary(claims).catch(() => undefined);
  if (summary === undefined) return <CardFailed title={t("night.title")} what={t("night.what")} />;
  const writing = summary?.state === "asked";
  const words = {
    ask: t("night.ask"),
    again: t("night.again"),
    writing: t("night.writing"),
    failed: t("error.failed"),
    errors: { no_firm: t("error.no_firm"), not_in_visit: t("error.not_in_visit") },
  };
  return (
    <Card>
      <CardTitle icon={<MoonIcon size={22} aria-hidden />}>{t("night.title")}</CardTitle>
      {summary?.state === "written" && summary.paragraphs ? (
        <>
          {summary.paragraphs.map((paragraph, index) => (
            <p key={index} className="text-text-primary text-sm">
              {paragraph}
            </p>
          ))}
          <span className="text-text-muted text-xs">{t("night.may_err")}</span>
        </>
      ) : summary?.state === "failed" ? (
        <p className="text-text-primary text-sm">
          {summary.failure && trabalhoHas(`night.failure.${summary.failure}`)
            ? t(`night.failure.${summary.failure}` as TrabalhoKey)
            : t("night.failure.not_written")}
        </p>
      ) : summary === null ? (
        <p className="text-text-secondary-dark text-sm">{t("night.lead")}</p>
      ) : null}
      <NightAsk writing={writing} again={summary !== null && !writing} words={words} />
    </Card>
  );
}

/** "Valores em atraso" (FI-079): only to who reads the books, read and failed on its own, never a smaller number. */
async function Overdue() {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readOverdueValues(claims).catch(() => undefined);
  if (read === undefined) {
    return <CardFailed title={financeiroWords("rel.overdue.title")} what={financeiroWords("rel.overdue.what")} />;
  }
  return read.overdue ? <OverdueCard overdue={read.overdue} /> : null;
}

function Move({ now, before }: { now: number | null; before: number | null }) {
  const move = moveOf(now, before);
  if (!move) return null;
  if (move.way === "same") return <>{t("home.move.same")}</>;
  return (
    <span className="inline-flex items-center gap-1">
      {move.way === "up" ? <ArrowUpIcon size={14} aria-hidden /> : <ArrowDownIcon size={14} aria-hidden />}
      {t(`home.move.${move.way}`, { by: move.by })}
    </span>
  );
}

function waitValue(seconds: number | null): string {
  const said = durationSaid(seconds);
  if (!said) return t("home.none_measured");
  return said.unit === "under" ? t("home.wait.under") : t(`home.wait.${said.unit}`, { value: said.value });
}

async function Numbers({ period }: { period: { key: PeriodKey; from: Date; to: Date } }) {
  const claims = await currentClaims();
  if (!claims) return null;
  const numbers = await readHomeNumbers(claims, period.from, period.to).catch(() => undefined);
  if (numbers === undefined || numbers === null)
    return <CardFailed title={t("home.numbers")} what={t("home.numbers_what")} />;
  const card = (title: string, value: string | number, field: keyof HomeSpan, line?: ReactNode) => (
    <NumberCard
      title={title}
      value={value}
      line={line ?? <Move now={numbers.now[field]} before={numbers.before[field]} />}
    />
  );
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {card(t("home.answered"), numbers.now.answered, "answered")}
      {card(
        t("home.onejur_reply"),
        numbers.now.alone_seconds === null ? t("home.none_measured") : waitValue(numbers.now.alone_seconds),
        "alone_seconds",
        t("home.median"),
      )}
      {card(
        t("home.team_reply"),
        numbers.now.team_seconds === null ? t("home.none_measured") : waitValue(numbers.now.team_seconds),
        "team_seconds",
        t("home.median"),
      )}
      <NumberCard
        title={t("home.team_waiting")}
        value={numbers.team_waiting}
        line={t("home.team_waiting_line")}
        href="/atendimento"
      />
      {card(t("home.meetings"), numbers.now.meetings, "meetings")}
      {card(t("home.leads"), numbers.now.leads, "leads")}
    </div>
  );
}

async function OneJurDid({ period }: { period: { from: Date } }) {
  const claims = await currentClaims();
  if (!claims) return null;
  const timeline = await readWorkTimeline(claims, period.from).catch(() => null);
  if (!timeline) return <CardFailed title={t("home.did")} what={t("home.did_what")} />;
  return (
    <Card>
      <CardTitle
        icon={<RobotIcon size={22} aria-hidden />}
        aside={t("home.did_month", { count: timeline.month_total })}
      >
        {t("home.did")}
      </CardTitle>
      {timeline.lines.length > 0 ? (
        <ul className="flex flex-col gap-1.5">
          {timeline.lines.map((line) => (
            <li key={`${line.kind}${line.last_at}`} className="flex items-baseline justify-between gap-3 text-sm">
              <span className="text-text-primary">
                {k(`work.kind.${line.kind}`)}
                {line.count > 1 ? <span className="text-text-muted"> · {line.count}</span> : null}
              </span>
              <span className="text-text-muted shrink-0 text-xs">{ago(line.last_at)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-text-secondary-dark text-sm">{t("home.did_none")}</p>
      )}
      <Link className="text-primary self-start text-sm font-semibold" href="/trabalho-do-onejur">
        {t("home.did_open")}
      </Link>
    </Card>
  );
}

async function Week() {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readHomeWeek(claims).catch(() => null);
  if (!read) return <CardFailed title={t("home.week_deadlines")} what={t("home.week_what")} />;
  const week = read.week;
  // A card whose source the person does not work is not drawn, not even as zero.
  if (week === null) return null;
  return (
    <>
      <Card>
        <CardTitle icon={<ClockIcon size={22} aria-hidden />} aside={String(week.deadlines.count)}>
          {t("home.week_deadlines")}
        </CardTitle>
        {week.deadlines.first.length > 0 ? (
          <ul className="flex flex-col gap-1.5 text-sm">
            {week.deadlines.first.map((deadline) => (
              <li key={deadline.id} className="flex items-baseline justify-between gap-3">
                <Link className="text-text-primary min-w-0 truncate" href={`/casos/${deadline.case_id}#prazos`}>
                  {[deadline.title, deadline.case_number ? t("home.case", { number: deadline.case_number }) : null]
                    .filter(Boolean)
                    .join(" · ")}
                </Link>
                <span className="text-text-muted shrink-0 text-xs">
                  {SHORT.format(new Date(`${deadline.urgent_on}T12:00:00Z`))}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-text-secondary-dark text-sm">{t("home.week_deadlines_none")}</p>
        )}
        <Link className="text-primary self-start text-sm font-semibold" href="/prazos">
          {t("home.week_deadlines_open")}
        </Link>
      </Card>
      <NumberCard
        title={t("home.week_publications")}
        value={week.publications.triaged}
        line={
          week.publications.acks > 0 ? t("home.week_acks", { count: week.publications.acks }) : t("home.week_acks_none")
        }
        href="/publicacoes"
      />
    </>
  );
}

/** "Conteúdo da semana" (MK-048): only while the firm has its Conteúdo on, read and failed on its own. */
async function ContentWeek() {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readContentWeek(claims).catch(() => undefined);
  if (read === undefined) {
    return <CardFailed title={marketingWords("cnw.title")} what={marketingWords("cnw.what")} />;
  }
  if (!read?.on) return null;
  return <ContentWeekCard week={read} today={brasiliaDay(new Date())} />;
}

async function Cases() {
  const cases = await casesOf();
  if (!cases) return <CardFailed title={t("home.cases")} what={t("home.cases_what")} />;
  if (!cases.any) {
    return (
      <Card>
        <EmptyState
          icon={<ChatsCircleIcon size={32} aria-hidden />}
          title={t("home.first_case_title")}
          line={t(cases.whatsapp ? "home.first_case_line" : "home.first_case_no_channel")}
        />
        {cases.portfolio_brought ? null : (
          <Link className="text-primary self-start text-sm font-semibold" href="/casos/importar">
            {t("home.portfolio_bring")}
          </Link>
        )}
      </Card>
    );
  }
  const stages = Object.entries(cases.stock);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card>
        <CardTitle icon={<BriefcaseIcon size={22} aria-hidden />}>{t("home.cases")}</CardTitle>
        {stages.length > 0 ? (
          <ul className="flex flex-col gap-1 text-sm">
            {stages.map(([stage, count]) => (
              <li key={stage} className="flex justify-between gap-3">
                <span className="text-text-primary">{casesWords(`stage.${stage}` as never)}</span>
                <span className="text-text-primary font-semibold tabular-nums">{count}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-text-secondary-dark text-sm">{t("home.cases_none_open")}</p>
        )}
        <span className="text-text-muted text-xs">{t("home.latest")}</span>
        <ul className="flex flex-col gap-1 text-sm">
          {cases.latest.map((item) => (
            <li key={item.id}>
              <Link className="text-text-primary" href={`/casos/${item.id}`}>
                {[t("home.case", { number: item.number }), item.client].filter(Boolean).join(" · ")}
              </Link>
            </li>
          ))}
        </ul>
      </Card>
      {cases.portfolio_brought ? null : (
        <Card>
          <CardTitle icon={<FileArrowUpIcon size={22} aria-hidden />}>{t("home.portfolio_title")}</CardTitle>
          <p className="text-text-secondary-dark text-sm">{t("home.portfolio_line")}</p>
          <Link className="text-primary self-start text-sm font-semibold" href="/casos/importar">
            {t("home.portfolio_bring")}
          </Link>
        </Card>
      )}
    </div>
  );
}

function PeriodLinks({ current }: { current: PeriodKey }) {
  return (
    <nav aria-label={t("home.period")} className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-text-muted">{t("home.period")}</span>
      {PERIODS.map((key) =>
        key === current ? (
          <span
            key={key}
            aria-current="true"
            className="bg-primary-tint text-text-primary rounded-full px-3 py-1 font-semibold"
          >
            {t(`home.period.${key}`)}
          </span>
        ) : (
          <Link key={key} className="text-primary rounded-full px-3 py-1 font-semibold" href={`/inicio?periodo=${key}`}>
            {t(`home.period.${key}`)}
          </Link>
        ),
      )}
    </nav>
  );
}

export default async function Home({ searchParams }: { searchParams: Promise<{ periodo?: string }> }) {
  const period = periodOf((await searchParams).periodo, new Date());
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Suspense fallback={<Skeleton className="h-14 w-72" />}>
          <Head />
        </Suspense>
        <LiveLine words={liveWords()} />
      </div>
      <h1 className="sr-only">{say("frame.menu.inicio")}</h1>
      <Suspense fallback={<PartSkeleton />}>
        <Decide />
      </Suspense>
      <Suspense fallback={<PartSkeleton />}>
        <Night />
      </Suspense>
      <Suspense fallback={<PartSkeleton />}>
        <TasksToday />
      </Suspense>
      <Suspense fallback={<PartSkeleton />}>
        <Overdue />
      </Suspense>
      <PeriodLinks current={period.key} />
      <Suspense fallback={<PartSkeleton />}>
        <Numbers period={period} />
      </Suspense>
      <Suspense fallback={<PartSkeleton />}>
        <OneJurDid period={period} />
      </Suspense>
      {/* The week's cards side by side as many as fit, a card alone on its row taking the whole of it. */}
      <div className="flex flex-wrap gap-4 *:min-w-0 *:flex-[1_1_18rem]">
        <Suspense fallback={<PartSkeleton />}>
          <Week />
        </Suspense>
        <Suspense fallback={<PartSkeleton />}>
          <ContentWeek />
        </Suspense>
      </div>
      <Suspense fallback={<PartSkeleton />}>
        <Cases />
      </Suspense>
      <LiveTopics
        topics={[
          "atencao",
          "configuracao",
          "equipe",
          "ledger",
          "prazos",
          "publicacoes",
          "casos",
          "conversas",
          "resumo",
          "financeiro",
          "tarefas",
          "conteudo",
        ]}
      />
    </>
  );
}
