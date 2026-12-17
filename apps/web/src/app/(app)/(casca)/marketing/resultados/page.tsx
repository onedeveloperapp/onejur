// Resultados por canal (docs/PLANO.md F12; parity MK-036 to MK-038, FI-084): for who reads the firm's books, what each
// channel brought in fees and what each case closed cost, over the last whole month, three or twelve, for the whole
// firm or one area. Four numbers first, each beside the same span before; then each channel with its leads, its cases
// closed, its fees paid and still to receive, its cost and its cost per case; then the costs of marketing of the books,
// by the channel a person confirmed. OneJur proposes the channel of each cost and a person confirms it in the panel
// (`?custos=1`): what waits for a person comes first. A referral or a client who came back never takes a cost (Estatuto
// da Advocacia, art. 34, IV). The cases closed, of the page and of each channel, open the list of /casos with the page's
// cut (every case, the area, the period by the rule of a case closed, the channel, never a test case), said in its chip,
// so the list has the size the number said (marketing-6). A read that failed is said, never drawn as empty.
import { ArrowDownIcon, ArrowUpIcon, ChartBarIcon, LockSimpleIcon, ReceiptIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { casesHref } from "../../../../../domains/gestao/index.ts";
import { CostChannelsPanel } from "../../../../../domains/marketing/client.ts";
import {
  channelCaseKeys,
  channelCost,
  channelNameKey,
  channelReach,
  compared,
  costChannelNames,
  costChoice,
  costChoiceWords,
  costPerCase,
  costsToPay,
  deltaText,
  feeBar,
  isHoped,
  marketingHas,
  marketingWords as t,
  monthName,
  readResults,
  reais,
  RESULT_SPANS,
  resultsAddressOf,
  resultsDays,
  resultsEmpty,
  resultsHref,
  type ChannelResults,
  type ChannelRow,
  type ResultChannel,
  type ResultsAddress,
  type Said,
} from "../../../../../domains/marketing/index.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../../infra/session.ts";
import { ButtonLink } from "../../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { cn } from "../../../../../ui/cn.ts";
import { EmptyState } from "../../../../../ui/empty-state.tsx";
import { LiveLine } from "../../../../../ui/live-line.tsx";
import { liveWords } from "../../../../../ui/live-words.ts";
import { Notice } from "../../../../../ui/notice.tsx";
import { NumberCard } from "../../../../../ui/number-card.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { MarketingTabs } from "../marketing-tabs.tsx";
import { confirmCostChannelsAction, setCostChannelAction } from "./actions.ts";

export const metadata = { title: t("res.title") };

const said = ({ key, values }: Said): string => (marketingHas(key) ? t(key, values) : "");
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const count = (n: number) => n.toLocaleString("pt-BR");

/** The span's name: the last whole month by its name, or "3 meses", "12 meses". */
function spanName(results: ChannelResults): string {
  const months = results.period.months;
  return months === 1 ? capital(monthName(results.period.last)) : t(months === 3 ? "res.span_3" : "res.span_12");
}

/**
 * The line under a number: the move beside the same span before ("+9%", grey unless it is the move the card hopes
 * for), then what it was. The hue goes on the arrow; the words keep the text colours.
 */
function Before({
  now,
  before,
  hope,
  unit,
  results,
}: {
  now: number;
  before: number;
  hope: "up" | "down" | null;
  unit: (n: number) => string;
  results: ChannelResults;
}) {
  const move = compared(now, before);
  const delta = deltaText(move, unit) ?? t("res.compare.same");
  const was =
    results.period.months === 1
      ? t("res.compare.month", { month: monthName(results.period.before), value: unit(before) })
      : t("res.compare.months", { count: results.period.months, value: unit(before) });
  const Arrow = move.move === "up" ? ArrowUpIcon : move.move === "down" ? ArrowDownIcon : null;
  return (
    <span className="flex flex-wrap items-center gap-x-1.5">
      {Arrow ? (
        <Arrow
          size={14}
          weight="bold"
          aria-hidden
          className={isHoped(move, hope) ? "text-success" : "text-text-muted"}
        />
      ) : null}
      <span className="text-text-primary font-semibold tabular-nums">{delta}</span>
      <span>{was}</span>
    </span>
  );
}

/**
 * The list of /casos a count of cases closed opens: every case (one closed may have ended since), of the area chosen,
 * closed in the period by the rule Resultados counts with, never a test case, and of a line's channels when a line asks.
 */
function closedHref(results: ChannelResults, channel: ResultChannel | null): string {
  return casesHref("todos", results.area?.id ?? null, {
    real: true,
    closed: resultsDays(results.period),
    ...(channel ? { channels: channelCaseKeys(channel, results.area?.module === true) } : {}),
  });
}

function Numbers({ results, address }: { results: ChannelResults; address: ResultsAddress }) {
  const { totals, costs } = results;
  const areaChosen = results.area !== null;
  const toPay = costsToPay(results);
  const perCase = costPerCase(costs.totalCents, totals.cases);
  // Money before the books' first day was never counted: its comparison is left out, never drawn as a zero.
  const money = results.period.compareMoney;
  const perCaseBefore = money ? costPerCase(costs.beforeCents, totals.casesBefore) : null;
  return (
    <div className={cn("grid grid-cols-1 gap-4 sm:grid-cols-2", areaChosen ? "xl:grid-cols-3" : "xl:grid-cols-4")}>
      <NumberCard
        title={t("res.number.received")}
        value={totals.receivedCents === 0 ? t("res.number.received_none") : reais(totals.receivedCents)}
        line={
          money ? (
            <Before
              now={totals.receivedCents}
              before={totals.receivedBeforeCents}
              hope="up"
              unit={reais}
              results={results}
            />
          ) : undefined
        }
      />
      <NumberCard
        title={t("res.number.cases")}
        value={count(totals.cases)}
        href={totals.cases > 0 ? closedHref(results, null) : undefined}
        line={
          <span className="flex flex-col gap-1">
            {totals.leads > 0 ? (
              <span>
                {totals.leads === 1
                  ? t("res.number.cases_of_one")
                  : t("res.number.cases_of", { count: count(totals.leads) })}
              </span>
            ) : null}
            <Before now={totals.cases} before={totals.casesBefore} hope="up" unit={count} results={results} />
          </span>
        }
      />
      <NumberCard
        title={t("res.number.cost")}
        value={costs.totalCents === 0 ? t("res.number.cost_none") : reais(costs.totalCents)}
        href={resultsHref(address, { costs: true })}
        line={
          <span className="flex flex-col gap-1">
            {areaChosen ? <span>{t("res.number.cost_firm_wide")}</span> : null}
            {costs.waitingCents > 0 ? (
              <span>{t("res.number.cost_waiting", { value: reais(costs.waitingCents) })}</span>
            ) : null}
            {toPay > 0 ? <span>{t("res.number.cost_to_pay", { value: reais(toPay) })}</span> : null}
            {money ? (
              <Before now={costs.totalCents} before={costs.beforeCents} hope={null} unit={reais} results={results} />
            ) : null}
          </span>
        }
      />
      {areaChosen ? null : (
        <NumberCard
          title={t("res.number.per_case")}
          value={perCase === null ? t("res.nothing") : reais(perCase)}
          line={
            perCase === null ? (
              totals.cases === 0 ? (
                t("res.number.per_case_no_case")
              ) : (
                t("res.number.per_case_no_cost")
              )
            ) : perCaseBefore !== null ? (
              <Before now={perCase} before={perCaseBefore} hope="down" unit={reais} results={results} />
            ) : undefined
          }
        />
      )}
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-text-muted text-xs font-semibold">{label}</dt>
      <dd className="text-text-primary m-0 text-sm tabular-nums">{children}</dd>
    </div>
  );
}

/** A line's count of cases closed, the one part of its reach that opens a list. */
const CLOSED_KEYS = new Set(["res.reach.cases", "res.reach.case_one"]);

function ChannelLine({
  row,
  rows,
  areaChosen,
  cases,
}: {
  row: ChannelRow;
  rows: ChannelRow[];
  areaChosen: boolean;
  /** The list of /casos its cases closed open. */
  cases: string;
}) {
  const bar = feeBar(row, rows);
  const money = channelCost(row, areaChosen, reais);
  const fees = row.receivedCents + row.openCents;
  return (
    <li className="border-grey-100 flex flex-col gap-2.5 border-t py-4 first:border-t-0 first:pt-0 last:pb-0">
      <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <span className="text-text-primary font-bold">{said({ key: channelNameKey(row.key) })}</span>
        <span className="text-text-primary-dark font-bold whitespace-nowrap tabular-nums">
          {t("res.fees", { value: reais(fees) })}
        </span>
      </span>
      <span className="text-text-muted -mt-1.5 text-sm">
        {channelReach(row).map((part, index) => (
          <Fragment key={part.key}>
            {index > 0 ? " · " : null}
            {CLOSED_KEYS.has(part.key) ? (
              <Link href={cases} className="text-primary font-semibold">
                {said(part)}
              </Link>
            ) : (
              said(part)
            )}
          </Fragment>
        ))}
      </span>
      <span
        role="img"
        aria-label={t("res.bar_label", { received: reais(row.receivedCents), open: reais(row.openCents) })}
        className="bg-grey-50 flex h-2.5 overflow-hidden rounded-full"
      >
        <span className="bg-primary h-full" style={{ width: `${bar.paid}%` }} />
        <span className="bg-primary/35 h-full" style={{ width: `${bar.open}%` }} />
      </span>
      <dl className="m-0 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Fact label={t("res.fact.received")}>
          {row.receivedCents > 0 ? reais(row.receivedCents) : t("res.nothing")}
        </Fact>
        <Fact label={t("res.fact.open")}>{row.openCents > 0 ? reais(row.openCents) : t("res.nothing")}</Fact>
        <Fact label={t("res.fact.cost")}>{said(money.cost)}</Fact>
        <Fact label={t("res.fact.per_case")}>{said(money.perCase)}</Fact>
      </dl>
    </li>
  );
}

function Channels({ results }: { results: ChannelResults }) {
  const rows = results.channels;
  return (
    <Card>
      <CardTitle
        icon={<ChartBarIcon size={22} aria-hidden />}
        hint={t("res.channels.hint")}
        aside={
          rows.length > 0 ? (
            <span className="flex items-center gap-3">
              <span className="flex items-center gap-1.5">
                <span aria-hidden className="bg-primary size-2.5 rounded-full" />
                {t("res.legend.received")}
              </span>
              <span className="flex items-center gap-1.5">
                <span aria-hidden className="bg-primary/35 size-2.5 rounded-full" />
                {t("res.legend.open")}
              </span>
            </span>
          ) : undefined
        }
      >
        {t("res.channels.title")}
      </CardTitle>
      {rows.length === 0 ? (
        <EmptyState
          illustration="numeros"
          title={t("res.empty_title")}
          line={t("res.empty_line")}
          action={
            <ButtonLink href="/marketing/funil" variant="outline" size="sm">
              {t("res.empty_action")}
            </ButtonLink>
          }
        />
      ) : (
        <>
          <ul className="m-0 flex list-none flex-col p-0">
            {rows.map((row) => (
              <ChannelLine
                key={row.key}
                row={row}
                rows={rows}
                areaChosen={results.area !== null}
                cases={closedHref(results, row.key)}
              />
            ))}
          </ul>
          <p className="text-text-muted border-grey-100 m-0 border-t pt-3 text-xs">{t("res.counted")}</p>
        </>
      )}
    </Card>
  );
}

function Costs({
  results,
  address,
  confirms,
}: {
  results: ChannelResults;
  address: ResultsAddress;
  confirms: boolean;
}) {
  const { costs } = results;
  const panel = resultsHref(address, { costs: true });
  const nothing =
    costs.totalCents === 0 && costs.waitingCents === 0 && results.waiting.length === 0 && results.done.length === 0;
  const being = results.waitingCount - results.waitingPerson;
  const parts = [
    { key: "ads", label: t("origin.ads"), cents: costs.adsCents, fill: "bg-primary" },
    { key: "organic", label: t("origin.organic"), cents: costs.organicCents, fill: "bg-info" },
    { key: "general", label: t("res.costs.general"), cents: costs.generalCents, fill: "bg-grey-400" },
    { key: "waiting", label: t("res.costs.waiting"), cents: costs.waitingCents, fill: "bg-warning" },
  ].filter((part) => part.key !== "waiting" || part.cents > 0);
  const whole = parts.reduce((sum, part) => sum + part.cents, 0);
  return (
    <Card>
      <CardTitle icon={<ReceiptIcon size={22} aria-hidden />} hint={t("res.costs.hint")}>
        {t("res.costs.title")}
      </CardTitle>
      {nothing ? (
        <EmptyState
          illustration="financeiro"
          title={t("res.costs.empty_title")}
          line={t("res.costs.empty_line")}
          action={
            <ButtonLink href="/financeiro/contas" variant="outline" size="sm">
              {t("res.costs.empty_action")}
            </ButtonLink>
          }
        />
      ) : (
        <>
          {whole > 0 ? (
            <span
              role="img"
              aria-label={t("res.costs.bar_label", {
                ads: reais(costs.adsCents),
                organic: reais(costs.organicCents),
                general: reais(costs.generalCents),
                waiting: reais(costs.waitingCents),
              })}
              className="bg-grey-50 flex h-3 overflow-hidden rounded-full"
            >
              {parts.map((part) => (
                <span
                  key={part.key}
                  className={cn("h-full", part.fill)}
                  style={{ width: `${(part.cents / whole) * 100}%` }}
                />
              ))}
            </span>
          ) : null}
          <dl className="m-0 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {parts.map((part) => (
              <div key={part.key} className="flex min-w-0 flex-col gap-0.5">
                <dt className="text-text-muted flex items-center gap-1.5 text-xs font-semibold">
                  <span aria-hidden className={cn("size-2.5 shrink-0 rounded-full", part.fill)} />
                  {part.label}
                </dt>
                <dd className="text-text-primary m-0 text-sm font-semibold tabular-nums">{reais(part.cents)}</dd>
              </div>
            ))}
          </dl>
          {!confirms && results.waitingPerson > 0 ? (
            <p className="text-text-secondary-dark m-0 flex items-center gap-2 text-sm">
              <span aria-hidden className="bg-warning size-2 shrink-0 rounded-full" />
              {results.waitingPerson === 1
                ? t("res.costs.wait_reader_one")
                : t("res.costs.wait_reader", { count: count(results.waitingPerson) })}
            </p>
          ) : null}
          {being > 0 ? (
            <p className="text-text-secondary-dark m-0 flex items-center gap-2 text-sm">
              <span aria-hidden className="bg-primary size-2 shrink-0 animate-pulse rounded-full" />
              {being === 1 ? t("res.costs.being_one") : t("res.costs.being", { count: count(being) })}
            </p>
          ) : null}
          {results.area ? <p className="text-text-muted m-0 text-sm">{t("res.costs.area")}</p> : null}
          <div className="border-grey-100 flex flex-wrap items-center justify-between gap-3 border-t pt-3">
            <span className="text-text-muted min-w-0 flex-1 basis-64 text-xs">{t("res.costs.meta")}</span>
            <ButtonLink href={panel} variant="text" size="sm" scroll={false}>
              {t("res.costs.see")}
            </ButtonLink>
          </div>
        </>
      )}
    </Card>
  );
}

/** The area and the span the page reads, as links: the defaults left out of the address. */
function Choices({ results, address }: { results: ChannelResults; address: ResultsAddress }) {
  const pill = (chosen: boolean) =>
    cn(
      "inline-flex h-9 items-center rounded-full border px-3.5 text-sm font-semibold no-underline",
      chosen
        ? "border-primary bg-primary-tint text-text-primary"
        : "border-grey-100 text-text-secondary-dark hover:bg-grey-25",
    );
  const chosenArea = results.area?.id ?? null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      {results.areas.length > 1 ? (
        <nav aria-label={t("res.areas")} className="flex flex-wrap gap-2">
          <Link
            href={resultsHref(address, { area: null, costs: false })}
            aria-current={chosenArea === null ? "page" : undefined}
            className={pill(chosenArea === null)}
          >
            {t("res.areas_all")}
          </Link>
          {results.areas.map((area) => (
            <Link
              key={area.id}
              href={resultsHref(address, { area: area.id, costs: false })}
              aria-current={chosenArea === area.id ? "page" : undefined}
              className={pill(chosenArea === area.id)}
            >
              {area.name}
            </Link>
          ))}
        </nav>
      ) : (
        <span />
      )}
      <nav aria-label={t("res.period")} className="flex flex-wrap gap-2">
        {RESULT_SPANS.map((span) => (
          <Link
            key={span}
            href={resultsHref(address, { span, costs: false })}
            aria-current={results.period.months === span ? "page" : undefined}
            className={pill(results.period.months === span)}
          >
            {span === 1 ? capital(monthName(results.period.last)) : t(span === 3 ? "res.span_3" : "res.span_12")}
          </Link>
        ))}
      </nav>
    </div>
  );
}

export default async function ResultsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const address = resultsAddressOf(await searchParams);
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readResults(claims, address.span, address.area).catch(() => null);
  const header = <PageHeader title={t("res.title")} hint={t("res.hint")} aside={<LiveLine words={liveWords()} />} />;
  const tabs = <MarketingTabs current="resultados" area={address.area} month={null} />;
  if (!read?.viewer.ok || !read.results) {
    return (
      <>
        {header}
        {tabs}
        <CardFailed what={t("res.what")} />
      </>
    );
  }
  const answer = read.results;
  if (answer.access === "none") {
    return (
      <>
        {header}
        {tabs}
        <Card>
          <EmptyState
            icon={<LockSimpleIcon size={28} />}
            title={t("res.not_reader_title")}
            line={t("res.not_reader_line")}
          />
        </Card>
      </>
    );
  }
  if (answer.access === "closed") {
    return (
      <>
        {header}
        {tabs}
        <Card>
          <EmptyState
            icon={<ReceiptIcon size={28} />}
            title={t("res.closed_title")}
            line={t("res.closed_line")}
            action={
              answer.decides ? (
                <ButtonLink href="/financeiro" variant="outline" size="sm">
                  {t("res.closed_action")}
                </ButtonLink>
              ) : undefined
            }
          />
        </Card>
        <LiveTopics topics={["financeiro"]} />
      </>
    );
  }
  const results = answer.results;
  const visit = Boolean(read.viewer.visit);
  const confirms = results.mayConfirm && !visit;
  const close = resultsHref(address, { costs: false });
  const waitingItems = results.waiting.map(costChoice);
  const more = results.waitingCount - waitingItems.length;
  const totalPaid = results.costs.totalCents;
  // MK-038: a period with nothing in it says so once; the test cases no count holds are said once at the top.
  const empty = resultsEmpty(results);
  const tests = results.totals.testCases;
  const testLine =
    tests > 0 ? (
      <p className="text-text-muted m-0 text-sm">
        {tests === 1 ? t("res.test_cases_one") : t("res.test_cases", { count: count(tests) })}
      </p>
    ) : null;
  if (empty) {
    return (
      <>
        {header}
        {tabs}
        <Choices results={results} address={address} />
        {testLine}
        <Card>
          <EmptyState
            illustration="numeros"
            title={t("res.empty_all_title")}
            line={t("res.empty_all_line")}
            action={
              <ButtonLink href="/marketing/funil" variant="outline" size="sm">
                {t("res.empty_action")}
              </ButtonLink>
            }
          />
        </Card>
        <LiveTopics topics={["financeiro", "funil"]} />
      </>
    );
  }

  return (
    <>
      {header}
      {tabs}
      <Choices results={results} address={address} />
      {testLine}
      {confirms && results.waitingPerson > 0 ? (
        <Notice tone="warning" icon={<ReceiptIcon size={20} />}>
          <span className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <span className="min-w-0 flex-1 basis-64">
              {results.waitingPerson === 1
                ? t("res.costs.wait_one")
                : t("res.costs.wait_many", { count: count(results.waitingPerson) })}
            </span>
            <ButtonLink href={resultsHref(address, { costs: true })} size="sm" scroll={false}>
              {results.waitingPerson === 1
                ? t("res.costs.check_one")
                : t("res.costs.check_many", { count: count(results.waitingPerson) })}
            </ButtonLink>
          </span>
        </Notice>
      ) : null}
      <Numbers results={results} address={address} />
      <Channels results={results} />
      <Costs results={results} address={address} confirms={confirms} />
      {address.costs ? (
        <CostChannelsPanel
          head={t("cost.panel.head", { span: spanName(results), value: reais(totalPaid) })}
          note={visit ? t("cost.panel.visit") : results.mayConfirm ? null : t("cost.panel.reader")}
          waiting={waitingItems}
          more={more <= 0 ? null : more === 1 ? t("cost.panel.more_one") : t("cost.panel.more", { count: count(more) })}
          done={results.done.map(costChoice)}
          names={costChannelNames()}
          may={confirms}
          closeHref={close}
          set={setCostChannelAction}
          confirm={confirmCostChannelsAction}
          words={costChoiceWords()}
        />
      ) : null}
      <LiveTopics topics={["financeiro", "funil"]} />
    </>
  );
}
