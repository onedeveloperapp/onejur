// The control of the cases (parity TR-054, TR-055, TR-056's card; the plan of the controladoria, phase 1, and the
// board of the plans' design, 2026-11-12): the month's numbers in the market's words beside the month before, the
// closing goals in force, the board by step (read only: OneJur moves the cases, nobody drags), with whom the cases are,
// what the court did, and the stock of each area when the firm has more than one. Every number opens /casos with the
// very cut it counts (private.gestao_cut_match), so it opens a list of its size; the test cases count only while the
// firm has no real case, and the page says so. Read when opened and on "Atualizar", and followed by its marks.
import {
  ArrowsClockwiseIcon,
  BuildingsIcon,
  GavelIcon,
  KanbanIcon,
  TargetIcon,
  UsersThreeIcon,
} from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  BOARD_COLUMNS,
  brasiliaToday,
  caseAge,
  casesHref,
  closingGoalProgress,
  columnCut,
  controlCuts,
  COURT_NUMBERS,
  gestaoDay,
  gestaoSay as say,
  gestaoWords as t,
  goalsOfView,
  limitsOf,
  readControl,
  stockColumns,
  wholeMonth,
  type CaseCut,
  type ClosingGoal,
} from "../../../../domains/gestao/index.ts";
import { ControlBoard, type ControlCard, type ControlColumnFoot } from "../../../../domains/gestao/client.ts";
import { LiveTopics } from "../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../infra/session.ts";
import { onStandIns } from "../../../../infra/stand-in.ts";
import { boardWords } from "../../../../ui/board-words.ts";
import { ButtonLink } from "../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { LiveLine } from "../../../../ui/live-line.tsx";
import { liveWords } from "../../../../ui/live-words.ts";
import { Notice } from "../../../../ui/notice.tsx";
import { NumberCard } from "../../../../ui/number-card.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { RetryButton } from "../../../../ui/retry-button.tsx";

export const metadata = { title: t("ctl.title") };

type Params = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const MONTH = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", month: "long" });
const MONTH_YEAR = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The name of the month before, in Brasília: what the month's numbers are compared with. */
function monthBefore(): string {
  const now = new Date();
  return MONTH.format(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 15)));
}

/** The address of this page with one thing changed. */
function selfHref(
  current: { area: string | null; tests: boolean; more: string | null },
  change: Record<string, string | null>,
) {
  const merged: Record<string, string | null> = {
    area: current.area,
    testes: current.tests ? "1" : null,
    mais: current.more,
    ...change,
  };
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries(merged)) if (value) next.set(key, value);
  const text = next.toString();
  return text ? `/controladoria?${text}` : "/controladoria";
}

const daysWord = (n: number) => (n === 1 ? t("ctl.days_one") : t("ctl.days", { count: n }));

function goalScope(goal: ClosingGoal): string {
  if (!goal.areaName) return t("goals.scope_all");
  return goal.caseType ? `${goal.areaName} · ${goal.caseTypeName ?? goal.caseType}` : goal.areaName;
}

function goalPeriod(goal: ClosingGoal): string {
  return wholeMonth(goal.startsOn, goal.endsOn)
    ? capital(MONTH_YEAR.format(new Date(`${goal.startsOn}T12:00:00Z`)))
    : t("goals.period", { from: gestaoDay(goal.startsOn), to: gestaoDay(goal.endsOn) });
}

function GoalsCard({ goals, today, mayManage }: { goals: ClosingGoal[]; today: string; mayManage: boolean }) {
  const now = goalsOfView(goals, "em-vigor", today);
  return (
    <Card>
      <CardTitle
        icon={<TargetIcon size={22} aria-hidden />}
        hint={t("ctl.goals_hint")}
        aside={
          <Link href="/controladoria/metas" className="text-primary text-sm">
            {t("ctl.goals_see")}
          </Link>
        }
      >
        {t("ctl.goals_title")}
      </CardTitle>
      {now.length === 0 ? (
        <EmptyState
          illustration="numeros"
          layout="row"
          title={t("ctl.goals_none")}
          action={
            mayManage ? (
              <ButtonLink href="/controladoria/metas?nova=1" variant="outline" size="sm">
                {t("goals.new")}
              </ButtonLink>
            ) : undefined
          }
        />
      ) : (
        <ul className="flex flex-col gap-4">
          {now.map((goal) => {
            const progress = closingGoalProgress(goal);
            return (
              <li key={goal.id} className="flex flex-col gap-1.5">
                <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="text-text-primary font-semibold">{goalPeriod(goal)}</span>
                  <span className="text-text-muted text-sm">{goalScope(goal)}</span>
                </span>
                <span
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={progress.target}
                  aria-valuenow={Math.min(progress.done, progress.target)}
                  aria-label={t("goals.progress", { done: progress.done, target: progress.target })}
                  className="bg-grey-50 block h-2 overflow-hidden rounded-full"
                >
                  <span className="bg-primary block h-full rounded-full" style={{ width: `${progress.percent}%` }} />
                </span>
                <span className="text-text-secondary-dark text-sm">
                  {t("goals.progress", { done: progress.done, target: progress.target })}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function CountRow({ label, value, href }: { label: string; value: number; href: string }) {
  return (
    <li>
      <Link
        href={href}
        className="hover:bg-grey-25 text-text-primary flex items-center justify-between gap-3 rounded-md px-2 py-2 no-underline"
      >
        <span className="text-sm">{label}</span>
        <span className="text-base font-bold tabular-nums">{value}</span>
      </Link>
    </li>
  );
}

export default async function ControlPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const claims = await currentClaims();
  if (!claims) return null;
  const area = UUID.test(one(params.area)) ? one(params.area) : null;
  const tests = one(params.testes) === "1";
  const more = (BOARD_COLUMNS as readonly string[]).includes(one(params.mais)) ? one(params.mais) : null;
  const current = { area, tests, more };
  const today = brasiliaToday();
  const header = (
    <PageHeader
      title={t("ctl.title")}
      hint={t("ctl.hint")}
      aside={
        <span className="flex flex-wrap items-center gap-3">
          <LiveLine words={liveWords()} />
          <RetryButton label={t("ctl.refresh")} busyLabel={t("ctl.refreshing")} />
        </span>
      }
    />
  );
  const read = await readControl(claims, { area, tests, more, cuts: controlCuts(today, false) }).catch(() => null);
  if (!read || !read.viewer.ok) {
    return (
      <>
        {header}
        <CardFailed what={t("ctl.what")} />
      </>
    );
  }
  const { board, list, counts, goals } = read.control;
  if (!board) {
    return (
      <>
        {header}
        <Card>
          <EmptyState
            icon={<KanbanIcon size={32} />}
            title={t("ctl.not_allowed_title")}
            line={t("ctl.not_allowed_line")}
            action={
              <ButtonLink href="/casos" variant="outline" size="sm">
                {t("ctl.see_cases")}
              </ButtonLink>
            }
          />
        </Card>
      </>
    );
  }
  const real = !board.testsCounted;
  const base: CaseCut | null = real ? { real: true } : null;
  const cuts = controlCuts(today, real);
  const before = monthBefore();
  const limits = limitsOf(board.limits);
  const columns = stockColumns(board.ages, today, limits);
  const open = columns.reduce((sum, column) => sum + column.cases, 0);

  const testsLine = board.testsCounted ? (
    board.hasReal ? (
      <Notice tone="info">
        {t("ctl.tests_in")}{" "}
        <Link href={selfHref(current, { testes: null })} className="text-primary font-semibold">
          {t("ctl.tests_exclude")}
        </Link>
      </Notice>
    ) : board.testCases > 0 ? (
      <Notice tone="info">{t("ctl.tests_only")}</Notice>
    ) : null
  ) : board.testCases > 0 ? (
    <p className="text-text-muted text-sm">
      {t("ctl.tests_out")}{" "}
      <Link href={selfHref(current, { testes: "1" })} className="text-primary font-semibold">
        {t("ctl.tests_include")}
      </Link>
    </p>
  ) : null;

  const areaChoices = goals?.areas ?? [];
  const areaFilter =
    areaChoices.length > 1 ? (
      <form method="get" action="/controladoria" className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          {t("ctl.area")}
          <select
            name="area"
            defaultValue={area ?? ""}
            className="border-grey-200 bg-background-paper h-11 rounded-md border px-3 text-base font-normal"
          >
            <option value="">{t("ctl.area_all")}</option>
            {areaChoices.map((choice) => (
              <option key={choice.id} value={choice.id}>
                {choice.name}
              </option>
            ))}
          </select>
        </label>
        {tests ? <input type="hidden" name="testes" value="1" /> : null}
        <button
          type="submit"
          className="border-grey-200 text-text-primary h-11 rounded-md border px-4 text-sm font-semibold"
        >
          {t("ctl.area_apply")}
        </button>
      </form>
    ) : null;

  if (open === 0 && (list?.encerrados_mes ?? 0) === 0 && (list?.ajuizados_mes ?? 0) === 0) {
    return (
      <>
        {header}
        {areaFilter}
        {testsLine}
        <Card>
          <EmptyState
            illustration="tarefas"
            layout="row"
            title={t("ctl.empty_title")}
            line={t("ctl.empty_line")}
            action={
              <ButtonLink href="/casos" variant="outline" size="sm">
                {t("ctl.see_cases")}
              </ButtonLink>
            }
          />
        </Card>
        {goals ? <GoalsCard goals={goals.goals} today={goals.today} mayManage={goals.mayManage} /> : null}
        <LiveTopics topics={["casos", "processos", "metas"]} />
      </>
    );
  }

  const cardsOf = board.cards.map((card): ControlCard => {
    const { days, stagnant } = caseAge(card.col, card.since, today, limits);
    return {
      id: card.id,
      column: card.col,
      label: t("ctl.case", { number: card.number }),
      href: `/casos/${card.id}`,
      title: t("ctl.case", { number: card.number }),
      people: card.people,
      // In the court's column the column says where it is; elsewhere the card says who has it now.
      holder: card.holder && card.holder !== "closed" && card.col !== "court" ? say(`ctl.holder.${card.holder}`) : null,
      age:
        days === null
          ? null
          : days === 0
            ? t("ctl.age_today")
            : card.col === "court"
              ? t("ctl.age_court", { days: daysWord(days) })
              : t("ctl.age", { days: daysWord(days) }),
      stagnant,
      test: card.is_test,
    };
  });
  const feet: Record<string, ControlColumnFoot> = {};
  for (const column of columns) {
    const shown = cardsOf.filter((card) => card.column === column.key).length;
    const listCut = column.key === "updating" ? undefined : column.key === "court" ? base : columnCut(column.key, real);
    feet[column.key] = {
      stagnant:
        column.stagnant > 0 && column.stagnantBefore
          ? {
              href: casesHref(null, area, columnCut(column.key, real, column.stagnantBefore)),
              label:
                column.stagnant === 1
                  ? t("ctl.stagnant_one", { days: column.limit ?? 0 })
                  : t("ctl.stagnant", { count: column.stagnant, days: column.limit ?? 0 }),
            }
          : null,
      more:
        column.cases > shown && more !== column.key
          ? {
              href: `${selfHref(current, { mais: column.key })}#quadro`,
              label: t("ctl.more", { count: column.cases - shown }),
            }
          : null,
      list:
        listCut === undefined || column.cases === 0
          ? null
          : { href: casesHref(column.key === "court" ? "tribunal" : null, area, listCut), label: t("ctl.see_list") },
    };
  }
  const boardColumns = columns.map((column) => ({
    key: column.key,
    title: say(`ctl.col.${column.key}`),
    count: column.cases,
    hint:
      column.cases === 0
        ? undefined
        : column.medianDays === null
          ? t("ctl.oldest", { days: daysWord(column.oldestDays ?? 0) })
          : t("ctl.median_oldest", { median: daysWord(column.medianDays), oldest: daysWord(column.oldestDays ?? 0) }),
  }));
  const boardSaid = {
    ...boardWords(),
    empty: t("ctl.col_empty"),
    stagnant: t("ctl.stagnant_chip"),
    test: t("ctl.test"),
  };

  const holders = [
    { key: "client", value: list?.cliente ?? 0, href: casesHref("cliente", area, base) },
    { key: "firm", value: list?.escritorio ?? 0, href: casesHref("escritorio", area, base) },
    { key: "platform", value: counts?.com_onejur ?? 0, href: casesHref(null, area, cuts.com_onejur) },
    { key: "court", value: list?.tribunal ?? 0, href: casesHref("tribunal", area, base) },
  ];

  return (
    <>
      {header}
      {areaFilter}
      {testsLine}
      <section aria-label={t("ctl.month_title")} className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <NumberCard
          className="col-span-2 sm:col-span-1"
          title={t("ctl.n.stock")}
          value={list?.abertos ?? 0}
          href={casesHref(null, area, base)}
          line={t("ctl.n.stock_before", { count: list?.abertos_antes ?? 0 })}
        />
        <NumberCard
          title={t("ctl.n.filed")}
          value={list?.ajuizados_mes ?? 0}
          href={casesHref("ajuizados_mes", area, base)}
          line={t("ctl.n.before", { count: list?.ajuizados_antes ?? 0, month: before })}
        />
        <NumberCard
          title={t("ctl.n.archived")}
          value={list?.encerrados_mes ?? 0}
          href={casesHref("encerrados_mes", area, base)}
          line={t("ctl.n.before", { count: list?.encerrados_antes ?? 0, month: before })}
        />
      </section>
      <Card id="quadro">
        <CardTitle icon={<KanbanIcon size={22} aria-hidden />} hint={t("ctl.board_hint")}>
          {t("ctl.board_title")}
        </CardTitle>
        <ControlBoard
          label={t("ctl.board_title")}
          columns={boardColumns}
          cards={cardsOf}
          feet={feet}
          words={boardSaid}
        />
      </Card>
      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
        <Card>
          <CardTitle icon={<UsersThreeIcon size={22} aria-hidden />} hint={t("ctl.holders_hint")}>
            {t("ctl.holders_title")}
          </CardTitle>
          <ul className="flex flex-col">
            {holders.map((holder) => (
              <CountRow
                key={holder.key}
                label={say(`ctl.holder.${holder.key}`)}
                value={holder.value}
                href={holder.href}
              />
            ))}
          </ul>
        </Card>
        <Card>
          <CardTitle
            icon={<GavelIcon size={22} aria-hidden />}
            hint={t("ctl.court_hint")}
            aside={onStandIns(board.standIns) ? t("ctl.court_env_short") : undefined}
          >
            {t("ctl.court_title")}
          </CardTitle>
          <ul className="flex flex-col">
            {COURT_NUMBERS.map((key) => (
              <CountRow
                key={key}
                label={say(`ctl.court.${key}`)}
                value={counts?.[key] ?? 0}
                href={casesHref(null, area, cuts[key])}
              />
            ))}
          </ul>
        </Card>
      </div>
      {/* The owner's order: the month's numbers, the board by step, who has the cases beside the court, then the goals. */}
      {goals ? <GoalsCard goals={goals.goals} today={goals.today} mayManage={goals.mayManage} /> : null}
      {area === null && board.areas.length > 1 ? (
        <Card>
          <CardTitle icon={<BuildingsIcon size={22} aria-hidden />}>{t("ctl.areas_title")}</CardTitle>
          <ul className="flex flex-col">
            {board.areas.map((item) => (
              <CountRow
                key={item.area_id}
                label={item.name}
                value={item.n}
                href={casesHref(null, item.area_id, base)}
              />
            ))}
          </ul>
        </Card>
      ) : null}
      <p className="text-text-muted flex items-center gap-2 text-xs">
        <ArrowsClockwiseIcon size={14} aria-hidden />
        {t("ctl.foot")}
      </p>
      <LiveTopics topics={["casos", "processos", "metas"]} />
    </>
  );
}
