// The Funil (docs/PLANO.md F12; parity MK-001 to MK-013; the canvas "Funil, antes e depois" approved on 2026-12-04):
// for any person of the firm (a support visit only reads), the board of one of the firm's own areas (`?area=`, the
// first by name when none is asked, MK-008) with the month's numbers on top (`?mes=`, this one by default: the month
// holds the cases opened and the cards lost, the open stages show today; each number with its icon, and a share drawn
// in a ring), the month's meetings with the area's people opening the Agenda on them and the people referred to a
// colleague in the month opening the Atendente's list (D37, approved on 2026-12-18; MK-080, MK-081), the line of how
// OneJur moves the cards, the month drawn as a funnel and where its leads came from. A card opens its panel by the address (`?cartao=`), and who
// decides for the firm opens the area's stages (`?etapas=1`). A Funil with nothing in it says so once (MK-010); a read
// that failed is said, never drawn as empty. The page follows the firm's Funil by itself (the mark `funil`, MK-013).
import {
  CalendarCheckIcon,
  ChatCircleTextIcon,
  CurrencyCircleDollarIcon,
  FunnelIcon,
  HandshakeIcon,
  MegaphoneIcon,
  RobotIcon,
} from "@phosphor-icons/react/ssr";
import { funnelSteps, originRate } from "@onejur/rules/funil";
import Link from "next/link";
import {
  FunnelBoard,
  FunnelCardPanel,
  FunnelStagesPanel,
  MonthSelect,
} from "../../../../../domains/marketing/client.ts";
import {
  funnelAddressOf,
  funnelHref,
  marketingHas,
  marketingIslandWords,
  marketingWords as t,
  monthName,
  readFunnelBoard,
  readFunnelCard,
  reais,
  recentMonths,
  resultsDays,
  type FunnelAddress,
  type FunnelBoardRead,
  type FunnelReachRead,
} from "../../../../../domains/marketing/index.ts";
import { meetingsOfAreaAddress } from "../../../../../domains/agenda/index.ts";
import { casesHref } from "../../../../../domains/gestao/index.ts";
import { readConversationTasks } from "../../../../../domains/tarefas/index.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../../infra/session.ts";
import { boardWords } from "../../../../../ui/board-words.ts";
import { ButtonLink } from "../../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { cn } from "../../../../../ui/cn.ts";
import { EmptyState } from "../../../../../ui/empty-state.tsx";
import { FunnelChart } from "../../../../../ui/funnel-chart.tsx";
import { LiveLine } from "../../../../../ui/live-line.tsx";
import { liveWords } from "../../../../../ui/live-words.ts";
import { NumberCard } from "../../../../../ui/number-card.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { Ring } from "../../../../../ui/ring.tsx";
import { MarketingTabs } from "../marketing-tabs.tsx";
import { restartRemarketingAction, stopRemarketingAction, undoRemarketingAction } from "../remarketing/actions.ts";
import {
  answerSuggestionAction,
  loseCardAction,
  moveCardAction,
  saveStagesAction,
  setValueAction,
  undoMoveAction,
} from "./actions.ts";

export const metadata = { title: t("page.title") };

const BOARD_HEADS = ["card.", "column.", "lose.", "done.", "error.", "origin.", "line.", "when.", "amount."];
const PANEL_HEADS = [...BOARD_HEADS, "panel.", "fact.", "value.", "history.", "event.", "act."];
const STAGES_HEADS = ["stages.", "panel.close", "lose.choose", "error."];
/** What the page follows: the Funil's cards, and the meetings its top counts (D37). */
const TOPICS = ["funil", "reunioes"] as const;

/** Today's day in Brasília, yyyy-mm-dd: the months a person picks count back from it. */
const brasiliaToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

function Filters({ address, board }: { address: FunnelAddress; board: FunnelBoardRead }) {
  const shown = board.month.slice(0, 7);
  const months = recentMonths(brasiliaToday(), 12);
  const current = months[0] ?? shown;
  if (!months.includes(shown)) months.push(shown);
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <nav aria-label={t("areas.label")} className="flex flex-wrap items-center gap-2">
        {board.areas.map((area) => {
          const chosen = area.id === board.area?.id;
          return (
            <Link
              key={area.id}
              href={funnelHref(address, { area: area.id, card: null, stages: false })}
              aria-current={chosen ? "page" : undefined}
              className={cn(
                "inline-flex h-10 items-center rounded-full border px-4 text-sm font-semibold no-underline",
                chosen ? "border-primary bg-primary-tint text-text-primary" : "border-grey-100 text-text-primary",
              )}
            >
              {area.name}
            </Link>
          );
        })}
      </nav>
      <MonthSelect
        label={t("month.label")}
        value={shown}
        months={months.map((month) => ({
          value: month,
          label: monthName(month),
          href: funnelHref(address, { month: month === current ? null : month, card: null, stages: false }),
        }))}
      />
    </div>
  );
}

/** A share in percent, as the rings draw it. */
const shareOf = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

/** The month's numbers, side by side sharing their rows, so a title on two lines keeps every number at one height. */
function Numbers({ board, area, today }: { board: FunnelBoardRead; area: string; today: string }) {
  const n = board.numbers;
  const met = n.meetings.done + n.meetings.scheduled;
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <NumberCard
        sharedRows
        icon={<CurrencyCircleDollarIcon size={20} aria-hidden />}
        title={t("numbers.open")}
        value={n.open_value_cents > 0 ? reais(n.open_value_cents) : t("numbers.open_none")}
        visual={
          <Ring
            part={n.open_with_value}
            whole={n.open}
            size={44}
            label={t("numbers.open_ring", { share: shareOf(n.open_with_value, n.open) })}
          />
        }
        line={
          n.open === 0
            ? t("numbers.open_line_zero")
            : n.open === 1
              ? t("numbers.open_line_one", { part: n.open_with_value })
              : t("numbers.open_line", { part: n.open_with_value, whole: n.open })
        }
      />
      {/* The month's cases and losses are the board's own columns: the card says the leads only (MK-006). */}
      <NumberCard
        sharedRows
        icon={<ChatCircleTextIcon size={20} aria-hidden />}
        title={t("numbers.leads")}
        value={n.leads}
      />
      {/* D37 (MK-081): the meetings with the area's people, opening the Agenda on them, the list the size of the number. */}
      <NumberCard
        sharedRows
        icon={<CalendarCheckIcon size={20} aria-hidden />}
        title={t("numbers.meetings")}
        value={met}
        href={met > 0 ? meetingsOfAreaAddress(area, board.month.slice(0, 7), today) : undefined}
        visual={
          <Ring
            part={n.meetings.done}
            whole={met}
            tone="success"
            size={44}
            label={t("numbers.meetings_ring", { share: shareOf(n.meetings.done, met) })}
          />
        }
        line={
          met === 0
            ? t("numbers.meetings_none")
            : `${n.meetings.done === 1 ? t("numbers.meetings_done_one") : t("numbers.meetings_done", { count: n.meetings.done })} · ${
                n.meetings.scheduled === 1
                  ? t("numbers.meetings_scheduled_one")
                  : t("numbers.meetings_scheduled", { count: n.meetings.scheduled })
              }`
        }
      />
      <NumberCard
        sharedRows
        icon={<RobotIcon size={20} aria-hidden />}
        title={t("numbers.alone")}
        value={n.leads === 0 ? t("numbers.alone_none") : t("numbers.alone_value", { part: n.alone, whole: n.leads })}
        visual={
          <Ring
            part={n.alone}
            whole={n.leads}
            tone="info"
            size={44}
            label={t("numbers.alone_ring", { share: shareOf(n.alone, n.leads) })}
          />
        }
        line={t("numbers.alone_line")}
      />
    </div>
  );
}

/**
 * The people the attendant referred to a colleague in the month (D37, MK-080): one line under the numbers, no board of
 * its own since the firm does not serve their areas, the whole firm's, opening the Atendente's list of the month.
 */
function Referred({ board }: { board: FunnelBoardRead }) {
  if (board.referred === 0) return null;
  const month = monthName(board.month);
  return (
    <div className="border-grey-100 bg-background-paper flex flex-wrap items-center justify-between gap-3 rounded-xl border px-5 py-3.5">
      <p className="text-text-secondary-dark m-0 flex min-w-0 items-center gap-3 text-sm">
        <span className="bg-primary-tint text-primary flex size-9 shrink-0 items-center justify-center rounded-full">
          <HandshakeIcon size={20} aria-hidden />
        </span>
        <span className="min-w-0">
          <strong className="text-text-primary font-semibold">
            {board.referred === 1 ? t("referred.one", { month }) : t("referred.many", { count: board.referred, month })}
          </strong>
          {t("referred.why")}
        </span>
      </p>
      <Link
        href={`/atendimento/atendente?aba=areas&indicadas=${board.month.slice(0, 7)}#indicacoes`}
        className="text-primary text-sm font-semibold"
      >
        {t("referred.open")}
      </Link>
    </div>
  );
}

/** The month drawn as a funnel (MK-007): one lead is said in a sentence, more are drawn. */
function Reach({ reach, month }: { reach: FunnelReachRead; month: string }) {
  const steps = funnelSteps(reach);
  const name = monthName(month);
  const won = t("column.won");
  const last = [...steps].reverse().find((step) => step.value > 0);
  return (
    <Card>
      <CardTitle icon={<FunnelIcon size={22} aria-hidden />} hint={t("reach.hint")}>
        {t("reach.title")}
      </CardTitle>
      {reach.leads === 1 ? (
        <p className="text-text-primary text-sm">
          {t("reach.one", { month: name, stage: last ? (last.name ?? won) : (steps[0]?.name ?? won) })}
        </p>
      ) : (
        <FunnelChart
          label={t("reach.label", { month: name })}
          steps={steps.map((step) => ({
            key: step.key,
            label: step.name ?? won,
            value: step.value,
            share: t("reach.share", { share: step.share }),
            hint: t("reach.step", { stage: step.name ?? won, value: step.value, leads: reach.leads }),
          }))}
        />
      )}
      {reach.lost > 0 ? (
        <p className="text-text-secondary-dark text-sm">
          {reach.lost === 1 ? t("reach.lost_one") : t("reach.lost", { count: reach.lost })}
        </p>
      ) : null}
    </Card>
  );
}

/** Where the month's leads came from (MK-006): outside a module an agency counts as a referral, one line by name. */
function Origins({ board }: { board: FunnelBoardRead }) {
  const lines = new Map<string, { label: string; leads: number; qualified: number; cases: number }>();
  for (const line of board.origins) {
    const key = `origin.${line.origin}`;
    const label = marketingHas(key) ? t(key) : line.origin;
    const was = lines.get(label) ?? { label, leads: 0, qualified: 0, cases: 0 };
    lines.set(label, {
      label,
      leads: was.leads + line.leads,
      qualified: was.qualified + line.qualified,
      cases: was.cases + line.cases,
    });
  }
  const rows = [...lines.values()];
  const total = rows.reduce(
    (sum, row) => ({
      leads: sum.leads + row.leads,
      qualified: sum.qualified + row.qualified,
      cases: sum.cases + row.cases,
    }),
    { leads: 0, qualified: 0, cases: 0 },
  );
  const rate = (row: { leads: number; cases: number }) => {
    const value = originRate(row);
    return value === null ? t("origins.few") : t("origins.percent", { rate: value });
  };
  return (
    <Card>
      <CardTitle icon={<MegaphoneIcon size={22} aria-hidden />} hint={t("origins.hint")}>
        {t("origins.title")}
      </CardTitle>
      {rows.length === 0 ? (
        <p className="text-text-muted text-sm">{t("origins.empty", { month: monthName(board.month) })}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-text-muted text-left text-xs">
                <th className="py-2 pr-4 font-semibold">{t("origins.origin")}</th>
                <th className="py-2 pr-4 text-right font-semibold">{t("origins.leads")}</th>
                <th className="py-2 pr-4 text-right font-semibold">{t("origins.qualified")}</th>
                <th className="py-2 pr-4 text-right font-semibold">{t("origins.cases")}</th>
                <th className="py-2 text-right font-semibold">{t("origins.rate")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label} className="border-grey-100 border-t">
                  <td className="py-2.5 pr-4 font-semibold">{row.label}</td>
                  <td className="py-2.5 pr-4 text-right tabular-nums">{row.leads}</td>
                  <td className="py-2.5 pr-4 text-right tabular-nums">{row.qualified}</td>
                  <td className="py-2.5 pr-4 text-right tabular-nums">{row.cases}</td>
                  <td className="text-text-secondary-dark py-2.5 text-right tabular-nums">{rate(row)}</td>
                </tr>
              ))}
              {rows.length > 1 ? (
                <tr className="border-grey-200 border-t font-semibold">
                  <td className="py-2.5 pr-4">{t("origins.total")}</td>
                  <td className="py-2.5 pr-4 text-right tabular-nums">{total.leads}</td>
                  <td className="py-2.5 pr-4 text-right tabular-nums">{total.qualified}</td>
                  <td className="py-2.5 pr-4 text-right tabular-nums">{total.cases}</td>
                  <td className="py-2.5 text-right tabular-nums">{rate(total)}</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

async function CardPanel({ address }: { address: FunnelAddress }) {
  if (!address.card) return null;
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readFunnelCard(claims, address.card).catch(() => null);
  // A card that left the Funil (another firm's, or gone) opens nothing: the board stays as it is.
  if (!read?.viewer.ok || !read.card) return null;
  const conversation = read.card.card.conversation_id;
  const tasks = conversation ? await readConversationTasks(claims, conversation).catch(() => null) : null;
  return (
    <FunnelCardPanel
      read={read.card}
      tasks={
        tasks?.tasks?.items.map((task) => ({
          id: task.id,
          title: task.title,
          owner: task.by_one ? t("panel.task_one") : (task.owner ?? t("panel.task_nobody")),
          href: `/tarefas?tarefa=${task.id}`,
        })) ?? null
      }
      closeHref={funnelHref(address, { card: null })}
      words={marketingIslandWords(PANEL_HEADS)}
      now={new Date().toISOString()}
      actions={{
        lose: loseCardAction,
        undo: undoMoveAction,
        answer: answerSuggestionAction,
        value: setValueAction,
        stopRemarketing: stopRemarketingAction,
        restartRemarketing: restartRemarketingAction,
        undoRemarketing: undoRemarketingAction,
      }}
    />
  );
}

export default async function FunnelPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const address = funnelAddressOf(await searchParams);
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readFunnelBoard(claims, address.area, address.month).catch(() => null);
  if (!read?.viewer.ok || !read.board) {
    return (
      <>
        <PageHeader title={t("page.title")} hint={t("page.hint")} />
        <MarketingTabs current="funil" area={address.area} month={address.month} />
        <CardFailed what={t("page.what")} />
      </>
    );
  }
  const board = read.board;
  const area = board.area;
  const readOnly = Boolean(read.viewer.visit);
  const decides = board.may.stages && !readOnly;
  const header = (
    <PageHeader
      title={t("page.title")}
      hint={t("page.hint")}
      aside={
        <>
          <LiveLine words={liveWords()} />
          {area && decides ? (
            <ButtonLink
              href={funnelHref(address, { stages: true, card: null })}
              variant="outline"
              size="sm"
              scroll={false}
            >
              {t("page.stages")}
            </ButtonLink>
          ) : null}
        </>
      }
    />
  );

  const tabs = <MarketingTabs current="funil" area={address.area} month={address.month} />;

  if (!area) {
    // MK-008: "no area" only when the firm has none. An area a module brought has its board with the module (F13), said
    // so; either way the areas are given in the setup's step, which only who manages the account opens.
    const moduleOnly = board.unboarded > 0;
    const manages = !readOnly && (read.viewer.role === "owner" || read.viewer.role === "admin");
    return (
      <>
        {header}
        {tabs}
        <Card>
          <EmptyState
            illustration="funil"
            title={t(moduleOnly ? "empty.own_title" : "empty.areas_title")}
            line={t(moduleOnly ? "empty.own_line" : "empty.areas_line")}
            action={
              manages ? (
                <ButtonLink href="/configurar?passo=operacao" variant="outline" size="sm">
                  {t(moduleOnly ? "empty.own_action" : "empty.areas_action")}
                </ButtonLink>
              ) : undefined
            }
          />
        </Card>
        <LiveTopics topics={["funil"]} />
      </>
    );
  }

  const n = board.numbers;
  // MK-010: with no card, no lead and no origin, the Funil shows only its filters and the board's empty state.
  const nothing = board.cards.length === 0 && n.leads === 0 && n.open === 0 && board.origins.length === 0;
  const stagesPanel =
    address.stages && decides ? (
      <FunnelStagesPanel
        area={{ id: area.id, name: area.name, proposed: area.proposed }}
        stages={board.stages}
        open={board.columns}
        reasons={board.reasons}
        firmReasons={board.firm_reasons}
        closeHref={funnelHref(address, { stages: false })}
        save={saveStagesAction}
        words={marketingIslandWords(STAGES_HEADS)}
      />
    ) : null;

  if (nothing) {
    return (
      <>
        {header}
        {tabs}
        <Filters address={address} board={board} />
        <Referred board={board} />
        <Card>
          <EmptyState
            illustration="funil"
            layout="row"
            title={t("empty.board_title", { area: area.name })}
            line={t("empty.board_line")}
          />
        </Card>
        {stagesPanel}
        <LiveTopics topics={TOPICS} />
      </>
    );
  }

  const reach = read.reach;
  return (
    <>
      {header}
      {tabs}
      <Filters address={address} board={board} />
      <Numbers board={board} area={area.id} today={brasiliaToday()} />
      <Referred board={board} />
      <p className="text-text-secondary-dark text-sm">
        {board.mode === "approval" ? t("board.approval") : t("board.auto")}{" "}
        {decides ? (
          <Link className="text-primary font-semibold" href="/settings/autonomia">
            {t("board.mode")}
          </Link>
        ) : null}
      </p>
      {board.cards.length === 0 ? (
        <Card>
          <EmptyState
            illustration="funil"
            layout="row"
            title={t("empty.month_title")}
            line={t("empty.month_line", { month: monthName(board.month) })}
          />
        </Card>
      ) : (
        <FunnelBoard
          label={t("board.label", { area: area.name })}
          wonHref={casesHref("todos", area.id, { won: resultsDays({ first: board.month, last: board.month }) })}
          address={address}
          stages={board.stages}
          columns={board.columns}
          cards={board.cards}
          reasons={board.reasons}
          firmReasons={board.firm_reasons}
          mayMove={board.may.move && !readOnly}
          actions={{ move: moveCardAction, lose: loseCardAction, undo: undoMoveAction, answer: answerSuggestionAction }}
          words={marketingIslandWords(BOARD_HEADS)}
          boardWords={boardWords()}
          now={new Date().toISOString()}
        />
      )}
      {reach && reach.leads > 0 ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Reach reach={reach} month={board.month} />
          <Origins board={board} />
        </div>
      ) : null}
      <CardPanel address={address} />
      {stagesPanel}
      <LiveTopics topics={TOPICS} />
    </>
  );
}
