// The firm's numbers (parity TR-051, TR-052, TR-055; docs/PLANO.md 4.3: grouped on the server): one set of every
// lawsuit the firm filed, what each court decided (read by OneJur or registered by a person), how long it took and
// whether someone checked it, grouped by area, court, comarca, unit, kind and lawyer; the period, "Só o que uma pessoa
// conferiu" and the test cases in the address; each number with its sample and its lawsuits one click away; the claims,
// the cohorts, the judgments the firm's own history expects, the spreadsheet, and the margin of each case to who reads
// the books. Never a median or a rate of fewer than five. General first: no module's dimension here.
import {
  ChartBarIcon,
  CoinsIcon,
  DownloadSimpleIcon,
  GavelIcon,
  HourglassIcon,
  ListChecksIcon,
  ScalesIcon,
  TrendUpIcon,
  XIcon,
} from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { formatCnj } from "@onejur/rules/cnj";
import {
  claimStats,
  cohorts,
  DIMENSIONS,
  gestaoDay,
  gestaoMoney,
  gestaoPercent,
  gestaoSay as say,
  gestaoWords as t,
  groupStats,
  isDimension,
  MIN_SAMPLE,
  readNumbers,
  rowsOfGroup,
  statsOf,
  winsProjection,
  withinPeriod,
  type Dimension,
  type LawsuitRow,
  type Margin,
  type Stats,
} from "../../../../domains/gestao/index.ts";
import { LiveTopics } from "../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../infra/session.ts";
import { ButtonLink, buttonClass } from "../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { cn } from "../../../../ui/cn.ts";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { LiveLine } from "../../../../ui/live-line.tsx";
import { liveWords } from "../../../../ui/live-words.ts";
import { Notice } from "../../../../ui/notice.tsx";
import { NumberCard } from "../../../../ui/number-card.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";

export const metadata = { title: t("num.title") };

type Params = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";
const DAY = /^\d{4}-\d{2}-\d{2}$/u;
/** How many lawsuits of a group the page lists; the spreadsheet has them all. */
const GROUP_LIST = 100;
const MARGINS_SHOWN = 20;

interface Current {
  dimension: Dimension;
  from: string | null;
  to: string | null;
  checked: boolean;
  tests: boolean;
  group: string | null;
  margins: boolean;
}

/** The address of the page with one thing changed, the others kept. */
function hrefOf(
  current: Current,
  change: Partial<Record<"por" | "de" | "ate" | "conferidos" | "testes" | "grupo" | "margens", string | null>>,
) {
  const merged: Record<string, string | null> = {
    por: current.dimension,
    de: current.from,
    ate: current.to,
    conferidos: current.checked ? "1" : null,
    testes: current.tests ? "1" : null,
    grupo: current.group === null ? null : `k:${current.group}`,
    margens: current.margins ? "todas" : null,
    ...change,
  };
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries(merged)) if (value !== null) next.set(key, value);
  const text = next.toString();
  return text ? `/numeros?${text}` : "/numeros";
}

const days = (n: number) => (n === 1 ? t("num.days_one") : t("num.days", { count: n }));

/** A median or a rate, or the sample it lacks: never a number of fewer than five. */
function sampled(value: string | null, sample: number): { value: string; line: string | null } {
  return value === null
    ? { value: t("num.small"), line: t("num.small_line", { count: sample, min: MIN_SAMPLE }) }
    : { value, line: null };
}

function Summary({ stats }: { stats: Stats }) {
  const success = sampled(stats.successRate === null ? null : gestaoPercent(stats.successRate), stats.judged);
  const judgment = sampled(stats.daysToJudgment === null ? null : days(stats.daysToJudgment), stats.judged);
  const settlement = sampled(
    stats.settlementRange === null ? null : gestaoMoney(stats.settlementRange.median),
    stats.settlements,
  );
  return (
    <section aria-label={t("num.summary")} className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <NumberCard
        title={t("num.card.lawsuits")}
        value={stats.lawsuits}
        line={t("num.card.lawsuits_line", { judged: stats.judged, settled: stats.settled })}
      />
      <NumberCard
        title={t("num.card.success")}
        value={success.value}
        line={success.line ?? t("num.card.success_line", { count: stats.judged })}
      />
      <NumberCard
        title={t("num.card.judgment")}
        value={judgment.value}
        line={
          judgment.line ??
          (stats.judgmentRange
            ? t("num.card.judgment_range", { low: stats.judgmentRange.low, high: stats.judgmentRange.high })
            : t("num.card.judgment_line", { count: stats.judged }))
        }
      />
      <NumberCard
        title={t("num.card.settlement")}
        value={settlement.value}
        line={
          settlement.line ??
          (stats.settlementRange
            ? t("num.card.settlement_line", {
                low: gestaoMoney(stats.settlementRange.low),
                high: gestaoMoney(stats.settlementRange.high),
                count: stats.settlements,
              })
            : null)
        }
      />
    </section>
  );
}

function cell(value: string | null, sample: number) {
  return value === null ? (
    <span className="text-text-muted" title={t("num.small_line", { count: sample, min: MIN_SAMPLE })}>
      {t("num.small_cell", { count: sample })}
    </span>
  ) : (
    value
  );
}

function GroupTable({ groups, label, current }: { groups: Stats[]; label: (key: string) => string; current: Current }) {
  return (
    <Card className="p-0">
      <div className="px-6 pt-6">
        <CardTitle icon={<ChartBarIcon size={22} aria-hidden />} hint={t("num.groups_hint")}>
          {say(`num.groups.${current.dimension}`)}
        </CardTitle>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[52rem] text-left text-sm">
          <thead className="text-text-muted border-grey-100 border-b text-xs">
            <tr>
              <th scope="col" className="px-6 py-3 font-semibold">
                {say(`num.dim.${current.dimension}`)}
              </th>
              <th scope="col" className="px-3 py-3 text-right font-semibold">
                {t("num.col.lawsuits")}
              </th>
              <th scope="col" className="px-3 py-3 text-right font-semibold">
                {t("num.col.judged")}
              </th>
              <th scope="col" className="px-3 py-3 text-right font-semibold">
                {t("num.col.success")}
              </th>
              <th scope="col" className="px-3 py-3 text-right font-semibold">
                {t("num.col.value")}
              </th>
              <th scope="col" className="px-3 py-3 text-right font-semibold">
                {t("num.col.to_judgment")}
              </th>
              <th scope="col" className="px-3 py-3 text-right font-semibold">
                {t("num.col.settlement")}
              </th>
              <th scope="col" className="px-6 py-3 text-right font-semibold">
                {t("num.col.own_time")}
              </th>
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => {
              const name = label(group.key);
              const open = current.group === group.key;
              return (
                <tr
                  key={group.key}
                  className={cn(
                    "border-grey-100 hover:bg-grey-25 border-t first:border-t-0",
                    open && "bg-primary-tint",
                  )}
                >
                  <th scope="row" className="px-6 py-3 text-left font-semibold">
                    <Link
                      href={hrefOf(current, { grupo: `k:${group.key}` })}
                      aria-label={t("num.group_open", { group: name })}
                      className="text-text-primary"
                    >
                      {name}
                    </Link>
                  </th>
                  <td className="px-3 py-3 text-right tabular-nums">{group.lawsuits}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{group.judged}</td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {cell(group.successRate === null ? null : gestaoPercent(group.successRate), group.judged)}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {cell(group.valuePerClaimant === null ? null : gestaoMoney(group.valuePerClaimant), group.judged)}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {cell(group.daysToJudgment === null ? null : days(group.daysToJudgment), group.judged)}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {cell(
                      group.settlementRange === null ? null : gestaoMoney(group.settlementRange.median),
                      group.settlements,
                    )}
                  </td>
                  <td className="px-6 py-3 text-right tabular-nums">
                    {cell(group.daysToFiling === null ? null : days(group.daysToFiling), group.lawsuits)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function resultWord(row: LawsuitRow, checkedOnly: boolean): string {
  if (row.result && (!checkedOnly || row.judgedChecked)) return say(`num.result.${row.result}`);
  if (row.settled) return t("num.result.settled");
  return t("num.result.none");
}

function GroupLawsuits({ rows, name, current }: { rows: LawsuitRow[]; name: string; current: Current }) {
  const shown = rows.slice(0, GROUP_LIST);
  return (
    <Card id="processos">
      <CardTitle
        icon={<ListChecksIcon size={22} aria-hidden />}
        aside={
          <Link href={hrefOf(current, { grupo: null })} className="text-primary inline-flex items-center gap-1 text-sm">
            <XIcon size={14} aria-hidden />
            {t("num.group_close")}
          </Link>
        }
      >
        {t("num.group_title", { group: name })}
      </CardTitle>
      {rows.length > GROUP_LIST ? (
        <p className="text-text-muted text-sm">{t("num.group_more", { shown: GROUP_LIST, count: rows.length })}</p>
      ) : null}
      <ul className="divide-grey-100 flex flex-col divide-y">
        {shown.map((row) => (
          <li key={row.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5 text-sm">
            <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
              <Link href={`/casos/${row.caseId}`} className="text-text-primary font-semibold">
                {t("num.case", { number: row.caseNumber ?? "" })}
              </Link>
              <span className="text-text-secondary-dark tabular-nums">{formatCnj(row.cnj) ?? row.cnj}</span>
              {row.isTest ? <Chip tone="neutral">{t("num.test")}</Chip> : null}
            </span>
            <span className="text-text-muted flex flex-wrap items-center gap-x-3">
              <span>{t("num.filed_on", { day: gestaoDay(row.filedOn) })}</span>
              <span className="text-text-primary">{resultWord(row, current.checked)}</span>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Claims({ rows, checked }: { rows: LawsuitRow[]; checked: boolean }) {
  const stats = claimStats(rows, checked);
  if (stats.length === 0) return null;
  return (
    <Card>
      <CardTitle icon={<ScalesIcon size={22} aria-hidden />} hint={t("num.claims_hint")}>
        {t("num.claims_title")}
      </CardTitle>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[36rem] text-left text-sm">
          <thead className="text-text-muted text-xs">
            <tr>
              <th scope="col" className="py-2 pr-3 font-semibold">
                {t("num.col.claim")}
              </th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">
                {t("num.col.decided")}
              </th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">
                {t("num.col.granted")}
              </th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">
                {t("num.col.grant_rate")}
              </th>
              <th scope="col" className="py-2 pl-3 text-right font-semibold">
                {t("num.col.claim_value")}
              </th>
            </tr>
          </thead>
          <tbody>
            {stats.map((item) => (
              <tr key={item.claim} className="border-grey-100 border-t">
                <th scope="row" className="py-2 pr-3 text-left font-semibold">
                  {say(`num.claim.${item.claim}`)}
                </th>
                <td className="px-3 py-2 text-right tabular-nums">{item.decided}</td>
                <td className="px-3 py-2 text-right tabular-nums">{item.granted}</td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {cell(item.grantRate === null ? null : gestaoPercent(item.grantRate), item.decided)}
                </td>
                <td className="py-2 pl-3 text-right tabular-nums">
                  {cell(item.valuePerClaimant === null ? null : gestaoMoney(item.valuePerClaimant), item.granted)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-text-muted text-xs">{t("num.read_by")}</p>
    </Card>
  );
}

const MONTH = new Intl.DateTimeFormat("pt-BR", { month: "short", year: "numeric", timeZone: "UTC" });
const monthWord = (month: string) => MONTH.format(new Date(`${month}-15T12:00:00Z`));

function Cohorts({ rows, checked }: { rows: LawsuitRow[]; checked: boolean }) {
  const list = cohorts(rows, checked).slice(0, 12);
  const columns = ["filed", "judged", "success", "lost", "final", "paid", "closed"] as const;
  return (
    <Card>
      <CardTitle icon={<TrendUpIcon size={22} aria-hidden />} hint={t("num.cohorts_hint")}>
        {t("num.cohorts_title")}
      </CardTitle>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="text-text-muted text-xs">
            <tr>
              <th scope="col" className="py-2 pr-3 font-semibold">
                {t("num.col.month")}
              </th>
              {columns.map((column) => (
                <th key={column} scope="col" className="px-2 py-2 text-right font-semibold">
                  {say(`num.cohort.${column}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map((cohort) => (
              <tr key={cohort.month} className="border-grey-100 border-t">
                <th scope="row" className="py-2 pr-3 text-left font-semibold whitespace-nowrap">
                  {monthWord(cohort.month)}
                </th>
                {columns.map((column) => (
                  <td key={column} className="px-2 py-2 text-right tabular-nums">
                    {cohort[column]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function Projection({ rows, checked, today }: { rows: LawsuitRow[]; checked: boolean; today: string }) {
  const projection = winsProjection(rows, checked, today);
  const any = projection.months.some((month) => month.judgments > 0);
  if (!any && projection.unprojected === 0) return null;
  return (
    <Card>
      <CardTitle icon={<HourglassIcon size={22} aria-hidden />} hint={t("num.projection_hint")}>
        {t("num.projection_title")}
      </CardTitle>
      {any ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[30rem] text-left text-sm">
            <thead className="text-text-muted text-xs">
              <tr>
                <th scope="col" className="py-2 pr-3 font-semibold">
                  {t("num.col.month")}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">
                  {t("num.col.judgments")}
                </th>
                <th scope="col" className="py-2 pl-3 text-right font-semibold">
                  {t("num.col.wins")}
                </th>
              </tr>
            </thead>
            <tbody>
              {projection.months.map((month) => (
                <tr key={month.month} className="border-grey-100 border-t">
                  <th scope="row" className="py-2 pr-3 text-left font-semibold">
                    {monthWord(month.month)}
                  </th>
                  <td className="px-3 py-2 text-right tabular-nums">{month.judgments}</td>
                  <td className="py-2 pl-3 text-right tabular-nums">{String(month.wins).replace(".", ",")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {projection.unprojected > 0 ? (
        <p className="text-text-muted text-sm">
          {t(projection.unprojected === 1 ? "num.unprojected_one" : "num.unprojected", {
            count: projection.unprojected,
            min: MIN_SAMPLE,
          })}
        </p>
      ) : null}
    </Card>
  );
}

function Margins({ margins, current }: { margins: Margin[]; current: Current }) {
  const total = margins.reduce(
    (sum, item) => ({ fees: sum.fees + item.feesCents, costs: sum.costs + item.costsCents }),
    { fees: 0, costs: 0 },
  );
  const shown = current.margins ? margins : margins.slice(0, MARGINS_SHOWN);
  return (
    <Card id="margens">
      <CardTitle icon={<CoinsIcon size={22} aria-hidden />} hint={t("num.margins_hint")}>
        {t("num.margins_title")}
      </CardTitle>
      {margins.length === 0 ? (
        <EmptyState icon={<CoinsIcon size={28} />} title={t("num.margins_empty")} />
      ) : (
        <>
          <p className="text-text-secondary-dark text-sm">
            {t("num.margins_total", {
              fees: gestaoMoney(total.fees),
              costs: gestaoMoney(total.costs),
              margin: gestaoMoney(total.fees - total.costs),
            })}
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[32rem] text-left text-sm">
              <thead className="text-text-muted text-xs">
                <tr>
                  <th scope="col" className="py-2 pr-3 font-semibold">
                    {t("num.col.case")}
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-semibold">
                    {t("num.col.fees")}
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-semibold">
                    {t("num.col.costs")}
                  </th>
                  <th scope="col" className="py-2 pl-3 text-right font-semibold">
                    {t("num.col.margin")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((item) => (
                  <tr key={item.caseId} className="border-grey-100 border-t">
                    <th scope="row" className="py-2 pr-3 text-left font-semibold">
                      <Link href={`/casos/${item.caseId}`} className="text-text-primary">
                        {t("num.case", { number: item.caseNumber ?? "" })}
                      </Link>
                    </th>
                    <td className="px-3 py-2 text-right tabular-nums">{gestaoMoney(item.feesCents)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{gestaoMoney(item.costsCents)}</td>
                    <td className="py-2 pl-3 text-right font-semibold tabular-nums">{gestaoMoney(item.marginCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!current.margins && margins.length > MARGINS_SHOWN ? (
            <Link href={`${hrefOf(current, { margens: "todas" })}#margens`} className="text-primary text-sm">
              {t("num.margins_all", { count: margins.length })}
            </Link>
          ) : null}
        </>
      )}
    </Card>
  );
}

const BRASILIA = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export default async function NumbersPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const claims = await currentClaims();
  if (!claims) return null;
  const tests = one(params.testes) === "1";
  const header = <PageHeader title={t("num.title")} hint={t("num.hint")} aside={<LiveLine words={liveWords()} />} />;
  const read = await readNumbers(claims, { tests }).catch(() => null);
  if (!read || !read.viewer.ok) {
    return (
      <>
        {header}
        <CardFailed what={t("num.what")} />
      </>
    );
  }
  if (!read.numbers) {
    return (
      <>
        {header}
        <Card>
          <EmptyState
            icon={<ChartBarIcon size={32} />}
            title={t("num.not_allowed_title")}
            line={t("num.not_allowed_line")}
            action={
              <ButtonLink href="/casos" variant="outline" size="sm">
                {t("num.see_cases")}
              </ButtonLink>
            }
          />
        </Card>
      </>
    );
  }
  const numbers = read.numbers;
  const today = BRASILIA.format(new Date());
  const all = numbers.rows;
  const areaNames = new Map(all.flatMap((row) => (row.areaId && row.area ? [[row.areaId, row.area] as const] : [])));
  const asked = one(params.por);
  const dimension: Dimension = isDimension(asked) ? asked : areaNames.size > 1 ? "area" : "court";
  const from = DAY.test(one(params.de)) ? one(params.de) : null;
  const to = DAY.test(one(params.ate)) ? one(params.ate) : null;
  const rawGroup = one(params.grupo);
  const current: Current = {
    dimension,
    from,
    to,
    checked: one(params.conferidos) === "1",
    tests,
    group: rawGroup.startsWith("k:") ? rawGroup.slice(2, 202) : null,
    margins: one(params.margens) === "todas",
  };
  const label = (key: string): string => {
    if (key === "") return t("num.not_recorded");
    if (dimension === "area") return areaNames.get(key) ?? t("num.not_recorded");
    if (dimension === "kind") return key === "juizado" || key === "comum" ? say(`num.kind.${key}`) : key;
    return key;
  };

  const testsLine = numbers.testsCounted ? (
    numbers.hasReal ? (
      <Notice tone="info">
        {t("num.tests_in")}{" "}
        <Link href={hrefOf(current, { testes: null })} className="text-primary font-semibold">
          {t("num.tests_exclude")}
        </Link>
      </Notice>
    ) : numbers.testCases > 0 ? (
      <Notice tone="info">{t("num.tests_only")}</Notice>
    ) : null
  ) : numbers.testCases > 0 ? (
    <p className="text-text-muted text-sm">
      {t("num.tests_out")}{" "}
      <Link href={hrefOf(current, { testes: "1" })} className="text-primary font-semibold">
        {t("num.tests_include")}
      </Link>
    </p>
  ) : null;

  if (all.length === 0) {
    return (
      <>
        {header}
        {testsLine}
        <Card>
          <EmptyState
            icon={<GavelIcon size={32} />}
            title={t("num.empty_title")}
            line={t("num.empty_line")}
            action={
              <ButtonLink href="/casos" variant="outline" size="sm">
                {t("num.see_cases")}
              </ButtonLink>
            }
          />
        </Card>
        {read.margins && read.margins.length > 0 ? <Margins margins={read.margins} current={current} /> : null}
        <LiveTopics topics={["casos", "processos", "financeiro"]} />
      </>
    );
  }

  const rows = withinPeriod(all, from, to);
  const stats = statsOf("", rows, current.checked);
  const groups = groupStats(rows, dimension, current.checked);
  const openGroup =
    current.group !== null && groups.some((group) => group.key === current.group) ? current.group : null;
  const year = today.slice(0, 4);
  const periods: { key: string; from: string | null; to: string | null }[] = [
    { key: "all", from: null, to: null },
    { key: "year", from: `${year}-01-01`, to: null },
    {
      key: "12m",
      from: new Date(Date.parse(`${today}T12:00:00Z`) - 365 * 86_400_000).toISOString().slice(0, 10),
      to: null,
    },
  ];
  const sheet = new URLSearchParams();
  sheet.set("por", dimension);
  if (from) sheet.set("de", from);
  if (to) sheet.set("ate", to);
  if (current.checked) sheet.set("conferidos", "1");
  if (tests) sheet.set("testes", "1");

  return (
    <>
      {header}
      <form method="get" action="/numeros" aria-label={t("num.filters")} className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          {t("num.by")}
          <select
            name="por"
            defaultValue={dimension}
            className="border-grey-200 bg-background-paper h-11 rounded-md border px-3 text-base font-normal"
          >
            {DIMENSIONS.map((key) => (
              <option key={key} value={key}>
                {say(`num.dim.${key}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          {t("num.from")}
          <input
            type="date"
            name="de"
            defaultValue={from ?? ""}
            className="border-grey-200 bg-background-paper h-11 rounded-md border px-3 text-base font-normal"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          {t("num.to")}
          <input
            type="date"
            name="ate"
            defaultValue={to ?? ""}
            className="border-grey-200 bg-background-paper h-11 rounded-md border px-3 text-base font-normal"
          />
        </label>
        <label className="flex h-11 items-center gap-2 text-sm font-semibold">
          <input type="checkbox" name="conferidos" value="1" defaultChecked={current.checked} className="size-4" />
          {t("num.checked_only")}
        </label>
        {tests ? <input type="hidden" name="testes" value="1" /> : null}
        <button type="submit" className={buttonClass("outline")}>
          {t("num.apply")}
        </button>
      </form>
      <nav aria-label={t("num.periods")} className="flex flex-wrap items-center gap-2">
        {periods.map((period) => {
          const on = period.from === from && period.to === to;
          return (
            <Link
              key={period.key}
              href={hrefOf(current, { de: period.from, ate: period.to, grupo: null })}
              aria-current={on ? "page" : undefined}
              className={cn(
                "inline-flex h-9 items-center rounded-full border px-3.5 text-sm font-semibold no-underline",
                on
                  ? "border-primary bg-primary-tint text-text-primary"
                  : "border-grey-100 text-text-secondary-dark hover:bg-grey-25",
              )}
            >
              {say(`num.period.${period.key}`)}
            </Link>
          );
        })}
        <a href={`/api/numeros/planilha?${sheet.toString()}`} className={buttonClass("text", "sm", "ml-auto")} download>
          <DownloadSimpleIcon size={18} aria-hidden />
          {t("num.sheet")}
        </a>
      </nav>
      {testsLine}
      {rows.length === 0 ? (
        <Card>
          <EmptyState icon={<GavelIcon size={28} />} title={t("num.period_empty")} />
        </Card>
      ) : (
        <>
          <Summary stats={stats} />
          {stats.unchecked > 0 ? (
            <p className="text-text-muted text-sm">
              {t(stats.unchecked === 1 ? "num.unchecked_one" : "num.unchecked", { count: stats.unchecked })}{" "}
              {t("num.read_by")}
            </p>
          ) : null}
          <GroupTable groups={groups} label={label} current={current} />
          {openGroup !== null ? (
            <GroupLawsuits rows={rowsOfGroup(rows, dimension, openGroup)} name={label(openGroup)} current={current} />
          ) : null}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Claims rows={rows} checked={current.checked} />
            <Projection rows={rows} checked={current.checked} today={today} />
          </div>
          <Cohorts rows={rows} checked={current.checked} />
        </>
      )}
      {read.margins ? <Margins margins={read.margins} current={current} /> : null}
      <LiveTopics topics={["casos", "processos", "financeiro"]} />
      <p className="text-text-muted text-xs">{t("num.sample_note", { min: MIN_SAMPLE })}</p>
    </>
  );
}
