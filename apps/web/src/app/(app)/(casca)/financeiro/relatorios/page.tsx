// The management report of a month (FI-067 to FI-075), the month in the address (?mes=2026-11), to who reads the
// books: where the month's closing stands (its list, closed by a person or by OneJur on the 25th, reopened with why),
// the income statement by competence beside the month before and the same month a year before, the cash flow by the
// day of the cash with the client's money in its own block, the next 13 weeks and the success expected, the budget
// against what came, the cost centers and the partners, the invoices of the fees received, and the accountant's
// package. Computed on reading on purpose. Every part says it is managerial: never the accounting nor the Livro Caixa,
// and OneJur calculates no tax.
import {
  CalendarCheckIcon,
  CaretLeftIcon,
  CaretRightIcon,
  ChartBarIcon,
  EnvelopeSimpleIcon,
  ReceiptIcon,
  TrendUpIcon,
  UsersThreeIcon,
} from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  BudgetEditor,
  InvoiceRecord,
  MonthClose,
  MonthReopen,
  PackageDownload,
  PackageSend,
} from "../../../../../domains/financeiro/client.relatorios.ts";
import {
  brDay,
  budgetStanding,
  configuresBooks,
  DRE_ORDER,
  financeiroRefusals,
  financeiroWords as t,
  flowOwn,
  flowTotal,
  lineTotal,
  money,
  monthOfAddress,
  monthSaid,
  monthStep,
  operatesBooks,
  packageWords,
  personMayClose,
  readReportsPage,
  result,
  type Accountant,
  type BudgetCategory,
  type Forecast,
  type InvoiceRow,
  type MonthLines,
  type PackageSend as Send,
  type Report,
} from "../../../../../domains/financeiro/index.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../../infra/session.ts";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { cn } from "../../../../../ui/cn.ts";
import { EmptyState } from "../../../../../ui/empty-state.tsx";
import { LiveLine } from "../../../../../ui/live-line.tsx";
import { liveWords } from "../../../../../ui/live-words.ts";
import { Notice } from "../../../../../ui/notice.tsx";
import { NumberCard } from "../../../../../ui/number-card.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { BooksGate, booksGate } from "../books-gate.tsx";
import {
  closeMonthAction,
  finishInvoiceReadingAction,
  recordInvoiceAction,
  requestInvoiceReadingAction,
  startInvoiceReadingAction,
  reopenMonthAction,
  saveBudgetAction,
  sendPackageAction,
} from "./actions.ts";

export const metadata = { title: t("rel.title") };

type Params = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";
const todayInBrasilia = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const MOMENT = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "America/Sao_Paulo",
});
const momentOf = (iso: string) => MOMENT.format(new Date(iso));
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function actWords() {
  return { working: t("rel.working"), done: t("rel.done"), failed: t("error.failed"), errors: financeiroRefusals() };
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const asked = one((await searchParams).mes);
  const header = <PageHeader title={t("rel.title")} hint={t("rel.hint")} aside={<LiveLine words={liveWords()} />} />;
  const claims = await currentClaims();
  if (!claims) return null;
  const month = monthOfAddress(asked, todayInBrasilia(), null);
  const read = await readReportsPage(claims, month).catch(() => null);
  if (!read || !read.viewer.ok) {
    return (
      <>
        {header}
        <CardFailed what={t("rel.what")} />
      </>
    );
  }
  const level = read.viewer.books;
  const gate = booksGate(read.viewer);
  if (gate) {
    return (
      <>
        <PageHeader title={t("rel.title")} />
        <BooksGate state={gate} viewer={read.viewer} />
        <LiveTopics topics={["financeiro"]} />
      </>
    );
  }
  const report = read.report;
  if (!report) {
    return (
      <>
        {header}
        <CardFailed what={t("rel.what")} />
      </>
    );
  }
  return (
    <>
      {header}
      <MonthNav report={report} />
      <Notice tone="info">{t("rel.managerial_line")}</Notice>
      <Closing report={report} configures={configuresBooks(level)} />
      {/* The result has three columns of amounts: it shares the row only where its table fits whole. */}
      {/* Every grid of cards gives its columns minmax(0, 1fr): a wide table never widens the page on a phone. */}
      <div className="grid grid-cols-1 gap-4 2xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Statement report={report} />
        <Flow lines={report.current} />
      </div>
      <Weeks forecast={read.forecast} />
      <BudgetCard report={report} categories={read.categories} configures={configuresBooks(level)} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Centers lines={report.current} />
        <Partners lines={report.current} />
      </div>
      <Invoices invoices={read.invoices} operates={operatesBooks(level)} />
      <AccountantPackage
        month={report.month}
        accountant={read.accountant}
        sends={read.sends}
        operates={operatesBooks(level)}
        configures={configuresBooks(level)}
      />
      <LiveTopics topics={["financeiro"]} />
    </>
  );
}

function MonthNav({ report }: { report: Report }) {
  const current = `${report.today.slice(0, 7)}-01`;
  const first = `${report.openedOn.slice(0, 7)}-01`;
  const step = (to: number) => `/financeiro/relatorios?mes=${monthStep(report.month, to)}`;
  const linkClass =
    "border-grey-200 bg-background-paper text-text-primary hover:border-grey-300 inline-flex size-10 items-center justify-center rounded-md border no-underline";
  return (
    <nav aria-label={t("rel.months")} className="flex items-center gap-3">
      {report.month > first ? (
        <Link href={step(-1)} className={linkClass} aria-label={t("rel.month_before")}>
          <CaretLeftIcon size={18} aria-hidden />
        </Link>
      ) : (
        <span className={cn(linkClass, "opacity-40")} aria-hidden>
          <CaretLeftIcon size={18} />
        </span>
      )}
      <span className="text-text-primary-dark text-lg font-bold">{capital(monthSaid(report.month))}</span>
      {report.month < current ? (
        <Link href={step(1)} className={linkClass} aria-label={t("rel.month_after")}>
          <CaretRightIcon size={18} aria-hidden />
        </Link>
      ) : (
        <span className={cn(linkClass, "opacity-40")} aria-hidden>
          <CaretRightIcon size={18} />
        </span>
      )}
    </nav>
  );
}

// ---------- The closing (FI-072) ----------

function CheckLine({ count, done, owed, href }: { count: number; done: string; owed: string; href: string }) {
  return (
    <li className="flex items-baseline justify-between gap-3 text-sm">
      <span className="text-text-primary flex items-center gap-2">
        <span aria-hidden className={cn("size-2.5 shrink-0 rounded-full", count === 0 ? "bg-success" : "bg-warning")} />
        {count === 0 ? done : owed}
      </span>
      {count > 0 ? (
        <Link href={href} className="text-primary shrink-0 font-semibold">
          {t("rel.close.go")}
        </Link>
      ) : null}
    </li>
  );
}

function Closing({ report, configures }: { report: Report; configures: boolean }) {
  const closing = report.closing;
  const closed = closing !== null && closing.reopenedAt === null;
  const refusal = personMayClose({
    month: report.month,
    today: report.today,
    openedOn: report.openedOn,
    closed,
    check: report.check,
  });
  const check = report.check;
  const said = monthSaid(report.month);
  return (
    <Card>
      <CardTitle
        icon={<CalendarCheckIcon size={22} aria-hidden />}
        hint={t("rel.close.hint")}
        aside={
          <Chip tone={closed ? "success" : refusal === "month_open" ? "neutral" : "warning"}>
            {closed
              ? t("rel.close.state_closed")
              : refusal === "month_open"
                ? t("rel.close.state_going")
                : t("rel.close.state_open")}
          </Chip>
        }
      >
        {t("rel.close.title")}
      </CardTitle>
      {closed && closing ? (
        <>
          <p className="text-text-primary text-sm">
            {closing.byOne
              ? t("rel.close.by_one", { day: momentOf(closing.closedAt) })
              : t("rel.close.by_person", {
                  name: closing.closedBy ?? t("rel.someone"),
                  day: momentOf(closing.closedAt),
                })}
          </p>
          {closing.changedAfter > 0 ? (
            <p className="text-text-secondary-dark text-sm">
              {closing.changedAfter === 1
                ? t("rel.close.after_one")
                : t("rel.close.after_many", { count: closing.changedAfter })}
            </p>
          ) : null}
          <p className="text-text-secondary-dark text-sm">{t("rel.close.closed_line")}</p>
          {configures ? (
            <MonthReopen
              month={report.month}
              reopen={reopenMonthAction}
              words={{
                ...actWords(),
                done: t("rel.close.reopened_done"),
                open: t("rel.close.reopen"),
                title: t("rel.close.reopen_title", { month: said }),
                line: t("rel.close.reopen_line"),
                reason: t("rel.close.reason"),
                confirm: t("rel.close.reopen"),
                back: t("open.back"),
              }}
            />
          ) : null}
        </>
      ) : (
        <>
          {closing?.reopenedAt ? (
            <p className="text-text-primary text-sm">
              {t("rel.close.reopened", {
                name: closing.reopenedBy ?? t("rel.someone"),
                day: momentOf(closing.reopenedAt),
                reason: closing.reopenReason ?? "",
              })}
            </p>
          ) : null}
          <ul className="flex flex-col gap-2">
            <CheckLine
              count={check.lines}
              done={t("rel.close.lines_none")}
              owed={check.lines === 1 ? t("rel.close.lines_one") : t("rel.close.lines_many", { count: check.lines })}
              href="/financeiro/conciliacao"
            />
            <CheckLine
              count={check.accounts}
              done={t("rel.close.accounts_none")}
              owed={
                check.accounts === 1
                  ? t("rel.close.accounts_one")
                  : t("rel.close.accounts_many", { count: check.accounts })
              }
              href="/financeiro/conciliacao"
            />
            <CheckLine
              count={check.apart}
              done={t("rel.close.apart_none")}
              owed={check.apart === 1 ? t("rel.close.apart_one") : t("rel.close.apart_many", { count: check.apart })}
              href="/financeiro/lancamentos?ver=separar"
            />
          </ul>
          <p className="text-text-secondary-dark text-sm">
            {refusal === "month_open"
              ? t("rel.close.going_line")
              : closing?.reopenedAt
                ? t("rel.close.reopened_line")
                : t("rel.close.one_line")}
          </p>
          {configures && refusal === null ? (
            <MonthClose
              month={report.month}
              close={closeMonthAction}
              words={{
                ...actWords(),
                done: t("rel.close.closed_done"),
                open: t("rel.close.close"),
                title: t("rel.close.close_title", { month: said }),
                lines: [t("rel.close.close_line_1"), t("rel.close.close_line_2"), t("rel.close.close_line_3")],
                confirm: t("rel.close.close"),
                back: t("open.back"),
              }}
            />
          ) : null}
        </>
      )}
    </Card>
  );
}

// ---------- The income statement (FI-067) ----------

function Amount({ cents, strong, className }: { cents: number; strong?: boolean; className?: string }) {
  return (
    <td className={cn("px-3 py-2 text-right whitespace-nowrap tabular-nums", strong ? "font-bold" : "", className)}>
      {money(cents)}
    </td>
  );
}

/** The months compared, only where the month compared starts on or after the books' first day. */
function comparedMonths(report: Report): { key: "month_before" | "year_before"; lines: MonthLines }[] {
  const before = [
    { key: "month_before" as const, first: monthStep(report.month, -1), lines: report.previous },
    { key: "year_before" as const, first: monthStep(report.month, -12), lines: report.lastYear },
  ];
  return before
    .filter((month) => month.first >= report.openedOn.slice(0, 10))
    .map(({ key, lines }) => ({ key, lines }));
}

function Statement({ report }: { report: Report }) {
  // A month before the books existed is never a column of zeros: it is left out, and the card says when the books
  // began. On a phone the month alone is a column, its comparisons written under each line's name.
  const compared = comparedMonths(report);
  const row = (label: string, of: (lines: MonthLines) => number, strong = false) => (
    <tr key={label} className="border-grey-100 border-t">
      <th scope="row" className={cn("text-text-primary px-3 py-2 text-left", strong ? "font-bold" : "font-semibold")}>
        <span className="block">{label}</span>
        {compared.length > 0 ? (
          <span className="text-text-muted block text-xs font-normal sm:hidden">
            {compared.map(({ key, lines }) => `${t(`rel.col.${key}`)}: ${money(of(lines))}`).join(" · ")}
          </span>
        ) : null}
      </th>
      <Amount cents={of(report.current)} strong={strong} />
      {compared.map(({ key, lines }) => (
        <Amount key={key} cents={of(lines)} strong={strong} className="hidden sm:table-cell" />
      ))}
    </tr>
  );
  return (
    <Card>
      <CardTitle icon={<ChartBarIcon size={22} aria-hidden />} hint={t("rel.dre.hint")}>
        {t("rel.dre.title")}
      </CardTitle>
      {!report.current.taxes ? (
        <p className="bg-warning-tint text-text-primary rounded-md px-3 py-2 text-sm">{t("rel.dre.no_taxes")}</p>
      ) : null}
      {compared.length < 2 ? (
        <p className="text-text-muted text-xs">{t("rel.dre.since", { day: brDay(report.openedOn.slice(0, 10)) })}</p>
      ) : null}
      <div className="overflow-x-auto">
        <table className="w-full text-sm sm:min-w-[30rem]">
          <thead className="text-text-muted text-xs">
            <tr>
              <th scope="col" className="px-3 py-2 text-left font-semibold">
                {t("rel.col.line")}
              </th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">
                {t("rel.col.this_month")}
              </th>
              {compared.map(({ key }) => (
                <th key={key} scope="col" className="hidden px-3 py-2 text-right font-semibold sm:table-cell">
                  {t(`rel.col.${key}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DRE_ORDER.map((line) => [
              row(t(`rel.dre.${line}`), (lines) => lineTotal(lines, line)),
              ...report.current.dre
                .filter((item) => item.line === line)
                .map((item) => (
                  <tr key={`${line}:${item.category}`}>
                    <td className="text-text-secondary-dark py-1 pr-3 pl-7 text-xs">{item.category}</td>
                    <td className="text-text-secondary-dark px-3 py-1 text-right text-xs tabular-nums">
                      {money(item.cents)}
                    </td>
                    {compared.length > 0 ? <td colSpan={compared.length} className="hidden sm:table-cell" /> : null}
                  </tr>
                )),
            ])}
            {row(t("rel.dre.losses"), (lines) => -lines.losses)}
            {row(t("rel.dre.result"), result, true)}
            {row(t("rel.dre.distribution"), (lines) => -lines.distribution)}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

// ---------- The cash flow (FI-068) ----------

function Flow({ lines }: { lines: MonthLines }) {
  const own = ["operacional", "investimento", "financiamento"] as const;
  return (
    <Card>
      <CardTitle icon={<TrendUpIcon size={22} aria-hidden />} hint={t("rel.flow.hint")}>
        {t("rel.flow.title")}
      </CardTitle>
      <table className="w-full text-sm">
        <tbody>
          {own.map((line) => (
            <tr key={line} className="border-grey-100 border-t first:border-t-0">
              <th scope="row" className="text-text-primary px-3 py-2 text-left font-semibold">
                {t(`rel.flow.${line}`)}
              </th>
              <Amount cents={flowTotal(lines, line)} />
            </tr>
          ))}
          <tr className="border-grey-200 border-t">
            <th scope="row" className="text-text-primary px-3 py-2 text-left font-bold">
              {t("rel.flow.own")}
            </th>
            <Amount cents={flowOwn(lines)} strong />
          </tr>
        </tbody>
      </table>
      <div className="bg-grey-50 flex items-baseline justify-between gap-3 rounded-md px-3 py-2 text-sm">
        <span className="text-text-primary font-semibold">{t("rel.flow.clientes")}</span>
        <span className="text-text-primary tabular-nums">{money(flowTotal(lines, "clientes"))}</span>
      </div>
      <p className="text-text-muted text-xs">{t("rel.flow.clients_line")}</p>
    </Card>
  );
}

// ---------- The 13 weeks (FI-069) ----------

function Weeks({ forecast }: { forecast: Forecast | null }) {
  if (!forecast) return <CardFailed title={t("rel.weeks.title")} what={t("rel.weeks.what")} />;
  const expected = forecast.expected;
  return (
    <Card>
      <CardTitle icon={<TrendUpIcon size={22} aria-hidden />} hint={t("rel.weeks.hint")}>
        {t("rel.weeks.title")}
      </CardTitle>
      <div className="grid gap-3 sm:grid-cols-2">
        <NumberCard title={t("rel.weeks.balance")} value={money(forecast.balance)} line={t("rel.weeks.balance_line")} />
        <NumberCard
          title={t("rel.weeks.expected")}
          value={money(expected.cents)}
          line={
            expected.lawsuits === 0
              ? t("rel.weeks.expected_none")
              : t("rel.weeks.expected_line", { cases: expected.cases, final: money(expected.finalCents) })
          }
        />
      </div>
      {/* On a phone a week is its day and what is left; what comes in and goes out is written under the day. */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm sm:min-w-[28rem]">
          <thead className="text-text-muted text-xs">
            <tr>
              <th scope="col" className="px-3 py-2 text-left font-semibold">
                {t("rel.weeks.week")}
              </th>
              <th scope="col" className="hidden px-3 py-2 text-right font-semibold sm:table-cell">
                {t("rel.weeks.in")}
              </th>
              <th scope="col" className="hidden px-3 py-2 text-right font-semibold sm:table-cell">
                {t("rel.weeks.out")}
              </th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">
                {t("rel.weeks.left")}
              </th>
            </tr>
          </thead>
          <tbody>
            {forecast.weeks.map((week) => (
              <tr key={week.startsOn} className="border-grey-100 border-t">
                <td className="text-text-primary px-3 py-2">
                  <span className="block">{t("rel.weeks.from", { day: brDay(week.startsOn) })}</span>
                  <span className="text-text-muted block text-xs sm:hidden">
                    {`${t("rel.weeks.in")}: ${money(week.inCents)} · ${t("rel.weeks.out")}: ${money(-week.outCents)}`}
                  </span>
                </td>
                <Amount cents={week.inCents} className="hidden sm:table-cell" />
                <Amount cents={-week.outCents} className="hidden sm:table-cell" />
                <td
                  className={cn(
                    "px-3 py-2 text-right whitespace-nowrap tabular-nums",
                    week.balance < 0 ? "text-text-primary font-bold" : "text-text-primary",
                  )}
                >
                  <span className="inline-flex items-center gap-1.5">
                    {week.balance < 0 ? <span aria-hidden className="bg-error size-2 rounded-full" /> : null}
                    {money(week.balance)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-text-muted text-xs">{t("rel.weeks.line")}</p>
    </Card>
  );
}

// ---------- The budget (FI-070) ----------

function BudgetCard({
  report,
  categories,
  configures,
}: {
  report: Report;
  categories: BudgetCategory[];
  configures: boolean;
}) {
  const budget = report.budget;
  const planned = new Map(budget.rows.map((row) => [row.categoryId, row.planned]));
  const editor = configures ? (
    <BudgetEditor
      month={report.month}
      categories={categories.map((category) => ({ ...category, planned: planned.get(category.id) ?? 0 }))}
      save={saveBudgetAction}
      words={{
        ...actWords(),
        done: t("rel.budget.saved"),
        open: budget.rows.length > 0 ? t("rel.budget.change") : t("rel.budget.write"),
        title: t("rel.budget.title_edit", { month: monthSaid(report.month) }),
        line: t("rel.budget.edit_line"),
        months: t("rel.budget.months"),
        monthsOptions: Array.from({ length: 12 }, (_, index) => ({
          value: String(index + 1),
          label: index === 0 ? t("rel.budget.months_one") : t("rel.budget.months_many", { count: index + 1 }),
        })),
        income: t("rel.budget.income"),
        expense: t("rel.budget.expense"),
        invalid: t("error.cents"),
        confirm: t("rel.budget.save"),
        back: t("open.back"),
      }}
    />
  ) : null;
  return (
    <Card>
      <CardTitle icon={<ReceiptIcon size={22} aria-hidden />} hint={t("rel.budget.hint")}>
        {t("rel.budget.title")}
      </CardTitle>
      {budget.rows.length === 0 ? (
        <EmptyState
          icon={<ReceiptIcon size={28} aria-hidden />}
          title={t("rel.budget.empty_title")}
          line={configures ? t("rel.budget.empty_line") : t("rel.budget.empty_other")}
          action={editor}
        />
      ) : (
        <>
          <ul className="flex flex-col gap-2">
            {budget.rows.map((row) => {
              const standing = budgetStanding(row);
              return (
                <li key={row.categoryId} className="flex flex-col gap-1 text-sm">
                  <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className="text-text-primary flex min-w-0 items-center gap-2 font-semibold">
                      {standing.attention ? (
                        <span aria-hidden className="bg-warning size-2.5 shrink-0 rounded-full" />
                      ) : null}
                      {row.category}
                    </span>
                    <span className="text-text-primary tabular-nums">
                      {t("rel.budget.of", { actual: money(row.actual), planned: money(row.planned) })}
                    </span>
                  </span>
                  <span aria-hidden className="bg-grey-50 h-1.5 overflow-hidden rounded-full">
                    <span
                      className={cn("block h-full rounded-full", standing.attention ? "bg-warning" : "bg-primary")}
                      style={{ width: `${Math.min(100, standing.share)}%` }}
                    />
                  </span>
                  {standing.attention ? (
                    <span className="text-text-secondary-dark text-xs">
                      {row.kind === "income"
                        ? t("rel.budget.under", { value: money(-standing.difference) })
                        : t("rel.budget.over", { value: money(standing.difference) })}
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
          <p className="text-text-secondary-dark text-sm">
            {t("rel.budget.outside", { income: money(budget.outsideIncome), expense: money(budget.outsideExpense) })}
          </p>
          {editor}
        </>
      )}
    </Card>
  );
}

// ---------- The cost centers and the partners (FI-071) ----------

function Centers({ lines }: { lines: MonthLines }) {
  return (
    <Card>
      <CardTitle icon={<ChartBarIcon size={22} aria-hidden />} hint={t("rel.centers.hint")}>
        {t("rel.centers.title")}
      </CardTitle>
      {lines.centers.length === 0 ? (
        <p className="text-text-secondary-dark text-sm">{t("rel.centers.none")}</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="text-text-muted text-xs">
            <tr>
              <th scope="col" className="px-3 py-2 text-left font-semibold">
                {t("rel.col.center")}
              </th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">
                {t("rel.centers.income")}
              </th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">
                {t("rel.centers.expense")}
              </th>
            </tr>
          </thead>
          <tbody>
            {lines.centers.map((center) => (
              <tr key={center.center ?? ""} className="border-grey-100 border-t">
                <td className="text-text-primary px-3 py-2">{center.center ?? t("rel.no_center")}</td>
                <Amount cents={center.income} />
                <Amount cents={-center.expense} />
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

function Partners({ lines }: { lines: MonthLines }) {
  return (
    <Card>
      <CardTitle icon={<UsersThreeIcon size={22} aria-hidden />} hint={t("rel.partners.hint")}>
        {t("rel.partners.title")}
      </CardTitle>
      {lines.partners.length === 0 ? (
        <p className="text-text-secondary-dark text-sm">{t("rel.partners.none")}</p>
      ) : (
        <ul className="flex flex-col gap-1.5 text-sm">
          {lines.partners.map((row) => (
            <li key={`${row.partner}:${row.category}`} className="flex items-baseline justify-between gap-3">
              <span className="text-text-primary">
                {row.partner} <span className="text-text-muted">· {row.category}</span>
              </span>
              <span className="text-text-primary tabular-nums">{money(row.cents)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// ---------- The invoices (FI-073) ----------

function Invoices({ invoices, operates }: { invoices: InvoiceRow[] | null; operates: boolean }) {
  if (!invoices) return <CardFailed title={t("rel.invoices.title")} what={t("rel.invoices.what")} />;
  const recorded = invoices.filter((row) => row.invoice !== null).length;
  return (
    <Card>
      <CardTitle
        icon={<ReceiptIcon size={22} aria-hidden />}
        hint={t("rel.invoices.hint")}
        aside={invoices.length > 0 ? t("rel.invoices.count", { recorded, total: invoices.length }) : undefined}
      >
        {t("rel.invoices.title")}
      </CardTitle>
      {invoices.length === 0 ? (
        <p className="text-text-secondary-dark text-sm">{t("rel.invoices.none")}</p>
      ) : (
        <ul className="flex flex-col">
          {invoices.map((row) => (
            <li
              key={row.entryId}
              className="border-grey-100 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t py-2 first:border-t-0"
            >
              <span className="flex min-w-0 flex-col">
                <span className="text-text-primary text-sm font-semibold">
                  {[row.counterparty ?? row.category ?? t("rel.someone"), money(row.cents)].join(" · ")}
                </span>
                <span className="text-text-muted text-xs">
                  {[
                    t("rel.invoices.received", { day: brDay(row.occurredOn) }),
                    row.caseNumber ? t("rel.overdue.case", { number: row.caseNumber }) : null,
                    row.invoice
                      ? t("rel.invoices.recorded", { number: row.invoice.number, day: brDay(row.invoice.issuedOn) })
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <span className="flex items-center gap-2">
                <Chip tone={row.invoice ? "success" : "warning"}>
                  {row.invoice ? t("rel.invoices.state_recorded") : t("rel.invoices.state_missing")}
                </Chip>
                {operates ? (
                  <InvoiceRecord
                    entry={row.entryId}
                    suggested={{
                      cents: row.invoice?.cents ?? row.cents,
                      taker: row.invoice?.taker ?? row.counterparty,
                      number: row.invoice?.number ?? null,
                      issuedOn: row.invoice?.issuedOn ?? null,
                      code: row.invoice?.code ?? null,
                    }}
                    record={recordInvoiceAction}
                    reading={{
                      start: startInvoiceReadingAction,
                      finish: finishInvoiceReadingAction,
                      request: requestInvoiceReadingAction.bind(null, row.entryId),
                    }}
                    words={{
                      ...actWords(),
                      done: t("rel.invoices.saved"),
                      open: t("rel.invoices.record"),
                      again: t("rel.invoices.change"),
                      title: t("rel.invoices.record"),
                      line: t("rel.invoices.record_line"),
                      number: t("rel.invoices.number"),
                      issuedOn: t("rel.invoices.issued_on"),
                      value: t("rel.invoices.value"),
                      taker: t("rel.invoices.taker"),
                      code: t("rel.invoices.code"),
                      invalid: t("error.cents"),
                      confirm: t("rel.invoices.save"),
                      back: t("open.back"),
                      readMark: t("rel.invoices.read_mark"),
                      read: {
                        choose: t("rel.invoices.read_choose"),
                        lead: t("rel.invoices.read_lead"),
                        sending: t("rel.invoices.read_sending"),
                        reading: t("rel.invoices.read_reading"),
                        slow: t("rel.invoices.read_slow"),
                        failed: t("error.failed"),
                        errors: financeiroRefusals(),
                      },
                      readDone: t("rel.invoices.read_done"),
                      notInvoice: t("rel.invoices.read_not_invoice"),
                      otherValue: t("rel.invoices.read_other_value"),
                    }}
                  />
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// ---------- The accountant's package (FI-074, FI-075) ----------

function sendSaid(send: Send): string {
  const values = { email: send.email, day: momentOf(send.at) };
  if (send.state === "sent") {
    return send.reason === "simulated" ? t("rel.package.sent_simulated", values) : t("rel.package.sent", values);
  }
  if (send.state === "failed" || send.state === "skipped" || send.state === "unconfirmed") {
    return t("rel.package.not_sent", values);
  }
  return t("rel.package.sending", values);
}

function AccountantPackage({
  month,
  accountant,
  sends,
  operates,
  configures,
}: {
  month: string;
  accountant: Accountant | null;
  sends: Send[];
  operates: boolean;
  configures: boolean;
}) {
  const said = monthSaid(month);
  return (
    <Card>
      <CardTitle icon={<EnvelopeSimpleIcon size={22} aria-hidden />} hint={t("rel.package.hint")}>
        {t("rel.package.title")}
      </CardTitle>
      <p className="text-text-secondary-dark text-sm">{t("rel.package.line")}</p>
      <div className="flex flex-wrap items-start gap-4">
        <PackageDownload
          address={`/financeiro/relatorios/pacote?mes=${month.slice(0, 7)}`}
          month={month}
          monthSaid={said}
          words={{
            download: t("rel.package.download"),
            working: t("rel.package.writing"),
            done: t("rel.package.downloaded"),
            failed: t("error.failed"),
            file: t("rel.package.file"),
            sheets: packageWords(),
          }}
        />
        {accountant && operates ? (
          <PackageSend
            month={month}
            send={sendPackageAction}
            words={{
              ...actWords(),
              done: t("rel.package.send_done", { email: accountant.email }),
              open: t("rel.package.send"),
              title: t("rel.package.send_title", { month: said }),
              lines: [
                t("rel.package.send_to", { name: accountant.name, email: accountant.email }),
                t("rel.package.send_carries"),
                t("rel.package.send_reply"),
              ],
              confirm: t("rel.package.send_confirm"),
              back: t("open.back"),
              doneTitle: t("rel.package.sent_title", { month: said, name: accountant.name }),
              understood: t("rel.package.understood"),
            }}
          />
        ) : null}
      </div>
      {!accountant ? (
        <p className="text-text-secondary-dark text-sm">
          {configures ? (
            <>
              {t("rel.package.no_accountant")}{" "}
              <Link href="/financeiro/configuracao" className="text-primary font-semibold">
                {t("rel.package.to_settings")}
              </Link>
            </>
          ) : (
            t("rel.package.no_accountant_other")
          )}
        </p>
      ) : null}
      {sends.length > 0 ? (
        <ul className="flex flex-col gap-1 text-sm">
          {sends.map((send) => (
            <li key={send.at} className="text-text-secondary-dark flex items-center gap-2">
              <span
                aria-hidden
                className={cn(
                  "size-2 shrink-0 rounded-full",
                  send.state === "sent"
                    ? "bg-success"
                    : send.state === "reserved" || send.state === "sending"
                      ? "bg-warning"
                      : "bg-error",
                )}
              />
              {sendSaid(send)}
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  );
}
