// The month's payroll (parity TR-065, TR-066), only for who decides for the firm and who reads the books: the month
// (`?mes=`, the one before by default); who enters in the books sends the accountant's report, OneJur reads each
// person's name, CPF, gross, charges, benefits and net and puts them in the month, matched to the Time; a value read
// stays "Lido" until somebody writes over it, a name the Time does not have is asked in its own line, a value not read
// is typed; the month closes only when every line is resolved, on the fifth working day of the month after proposed,
// and its bills to pay are written by the books; a closed month does not change. With the books not open the page
// says so, with "Abrir o financeiro" to who configures them.
import { CurrencyCircleDollarIcon, FileTextIcon, ListChecksIcon, UsersThreeIcon } from "@phosphor-icons/react/ssr";
import {
  fifthWorkingDay,
  monthLabel,
  monthOf,
  monthParam,
  payrollStanding,
  payrollTotals,
  previousMonth,
  recentMonths,
  PAYROLL_VALUES,
  type PayrollLineState,
} from "@onejur/rules/folha";
import Link from "next/link";
import {
  bondWord,
  cpfMiddle,
  dayWord,
  instantDay,
  payrollMoney,
  payrollReadingWords,
  pessoasRefusals,
  readPayroll,
  t,
  type PayrollLineRow,
} from "../../../../../domains/equipe/index.ts";
import {
  PayrollClose,
  PayrollLine,
  PayrollSend,
  type PayrollLineView,
} from "../../../../../domains/equipe/client.pessoas.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../../infra/session.ts";
import { Button, ButtonLink } from "../../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { EmptyState } from "../../../../../ui/empty-state.tsx";
import { LiveLine } from "../../../../../ui/live-line.tsx";
import { liveWords } from "../../../../../ui/live-words.ts";
import { Notice } from "../../../../../ui/notice.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { SelectField } from "../../../../../ui/select-field.tsx";
import { StateLine } from "../../../../../ui/state-line.tsx";
import { EquipeTabs, seesPayroll } from "../equipe-tabs.tsx";
import {
  closeAction,
  finishPayrollFileAction,
  readPayrollAction,
  saveLineAction,
  startPayrollFileAction,
} from "./actions.ts";

export const metadata = { title: t("folha.title") };

/** Today in Brasília, as YYYY-MM-DD. */
const todayInBrasilia = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

const cents = (value: string | null): number | null => (value === null ? null : Number(value));

function stateOf(line: PayrollLineRow): PayrollLineState {
  return {
    personId: line.person_id,
    setAside: line.set_aside,
    cents: {
      gross: cents(line.gross_cents),
      charges: cents(line.charges_cents),
      benefits: cents(line.benefits_cents),
      net: cents(line.net_cents),
    },
  };
}

function viewOf(line: PayrollLineRow): PayrollLineView {
  const state = stateOf(line);
  return {
    id: line.id,
    reportName: line.report_name,
    cpf: cpfMiddle(line.report_cpf),
    personId: line.person_id,
    person: line.person,
    detail: [line.bond ? bondWord(line.bond) : null, line.cost_center].filter(Boolean).join(", ") || null,
    cents: state.cents,
    read: line.read_fields.filter((value): value is PayrollLineView["read"][number] =>
      (PAYROLL_VALUES as readonly string[]).includes(value),
    ),
    setAside: line.set_aside,
  };
}

export default async function PayrollPage({ searchParams }: { searchParams: Promise<{ mes?: string | string[] }> }) {
  const claims = await currentClaims();
  if (!claims) return null;
  const today = todayInBrasilia();
  const params = await searchParams;
  const month = monthOf(typeof params.mes === "string" ? params.mes : null) ?? previousMonth(today);
  const label = monthLabel(month);
  const read = await readPayroll(claims, month).catch(() => null);
  const header = (
    <PageHeader title={t("folha.title")} hint={t("folha.hint")} aside={<LiveLine words={liveWords()} />} />
  );
  if (!read || !read.viewer.ok) {
    return (
      <>
        {header}
        <CardFailed what={t("folha.what")} />
      </>
    );
  }
  const frame = read.frame;
  if (!seesPayroll(frame) || !read.state) {
    return (
      <>
        {header}
        <EquipeTabs current="folha" frame={frame} vagas={frame?.hiring ?? false} />
        <Card>
          <EmptyState
            icon={<CurrencyCircleDollarIcon size={32} aria-hidden />}
            title={t("folha.not_reader_title")}
            line={t("folha.not_reader_line")}
          />
        </Card>
      </>
    );
  }
  const state = read.state;
  const writes = state.writes && state.status === "open";
  const lines = read.lines;
  const standing = payrollStanding(lines.map(stateOf));
  const totals = payrollTotals(lines.map(stateOf));
  const current = `${today.slice(0, 7)}-01`;
  const openBefore = read.months.filter(
    (m) => m.status === "open" && m.lines > 0 && m.month < current && m.month !== month,
  );
  const errors = pessoasRefusals();
  const lineWords = {
    values: {
      gross: t("folha.value.gross"),
      charges: t("folha.value.charges"),
      benefits: t("folha.value.benefits"),
      net: t("folha.value.net"),
    },
    readMark: t("folha.read_mark"),
    missing: t("folha.missing_value"),
    unknown: t("folha.unknown", { name: "{name}" }),
    reportName: t("folha.report_name", { name: "{name}" }),
    includeEmployee: t("folha.include_employee"),
    includeIntern: t("folha.include_intern"),
    isPerson: t("folha.is_person"),
    choosePerson: t("folha.choose_person"),
    notFirm: t("folha.not_firm"),
    setAside: t("folha.set_aside"),
    backIn: t("folha.back_in"),
    save: t("folha.save"),
    saving: t("folha.saving"),
    saved: t("folha.saved"),
    failed: t("error.failed"),
    errors,
  };
  // While the books are not opened nobody sends a report: the notice above says why (TR-065).
  const send =
    writes && state.books_open ? (
      <PayrollSend
        actions={{
          start: startPayrollFileAction,
          finish: finishPayrollFileAction,
          request: readPayrollAction.bind(null, month),
        }}
        words={{
          reading: payrollReadingWords(lines.length > 0),
          read: t("folha.read_done"),
          notPayroll: t("folha.read_not_payroll"),
        }}
      />
    ) : null;
  // What holds the closing, each line from the same standing the button reads, the books first.
  const owes = [
    state.books_open ? null : t("folha.close_owes_books"),
    standing.unmatched > 0
      ? standing.unmatched === 1
        ? t("folha.close_owes_unmatched_one")
        : t("folha.close_owes_unmatched", { count: standing.unmatched })
      : null,
    standing.missingValues > 0
      ? standing.missingValues === 1
        ? t("folha.close_owes_values_one")
        : t("folha.close_owes_values", { count: standing.missingValues })
      : null,
    standing.kept === 0 ? t("folha.close_owes_empty") : null,
  ].filter((line): line is string => line !== null);
  return (
    <>
      {header}
      <EquipeTabs current="folha" frame={frame} vagas={frame?.hiring ?? false} />
      <form action="/equipe/folha" className="flex flex-wrap items-end gap-3">
        <SelectField
          name="mes"
          label={t("folha.month")}
          defaultValue={monthParam(month)}
          options={recentMonths(today, 13).map((m) => ({ value: monthParam(m), label: monthLabel(m) }))}
        />
        <Button type="submit" variant="outline">
          {t("folha.month_go")}
        </Button>
      </form>
      {!state.books_open ? (
        <Notice tone="warning">
          <span className="flex flex-wrap items-center gap-3">
            {t("folha.books_closed")}
            {frame?.books === "configure" ? (
              <Link href="/financeiro" className="text-primary font-semibold">
                {t("folha.books_open")}
              </Link>
            ) : null}
          </span>
        </Notice>
      ) : null}
      {openBefore.map((m) => (
        <Notice key={m.month} tone="warning">
          <span className="flex flex-wrap items-center gap-3">
            {t("folha.open_before", { month: monthLabel(m.month) })}
            <Link href={`/equipe/folha?mes=${monthParam(m.month)}`} className="text-primary font-semibold">
              {t("folha.open_before_link", { month: monthLabel(m.month) })}
            </Link>
          </span>
        </Notice>
      ))}
      {state.status === "closed" ? (
        <Card>
          <CardTitle icon={<ListChecksIcon size={22} aria-hidden />}>
            {t("folha.closed_title", { month: label })}
          </CardTitle>
          <p className="text-text-primary text-sm">
            {[
              state.closed_at
                ? t("folha.closed", { day: instantDay(state.closed_at), name: state.closed_by ?? "" })
                : null,
              state.pay_on ? t("folha.closed_pay", { day: dayWord(state.pay_on) }) : null,
              state.total_cents !== null ? `${t("folha.totals")}: ${payrollMoney(state.total_cents)}` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="text-text-secondary-dark text-sm">{t("folha.closed_bills")}</p>
          <ButtonLink href="/financeiro/contas" variant="outline" className="self-start">
            {t("folha.closed_link")}
          </ButtonLink>
        </Card>
      ) : null}
      {lines.length === 0 ? (
        <Card>
          {state.reading_status === "waiting" ? <StateLine doing={t("folha.reading")} /> : null}
          {state.reading_status === "failed" ? <Notice tone="warning">{t("folha.reading_failed")}</Notice> : null}
          {/* A reading that ended with no line found no payroll in the file: said from the month, so a reload keeps it. */}
          {state.reading_status === "done" ? <Notice tone="warning">{t("folha.read_not_payroll")}</Notice> : null}
          <EmptyState
            icon={<FileTextIcon size={32} aria-hidden />}
            title={t("folha.empty_title", { month: label })}
            line={writes ? undefined : t("folha.empty_reader")}
            action={send}
          />
        </Card>
      ) : (
        <Card>
          <CardTitle
            icon={<UsersThreeIcon size={22} aria-hidden />}
            hint={t("folha.lines_hint")}
            aside={String(lines.length)}
          >
            {t("folha.lines")}
          </CardTitle>
          <p className="text-text-secondary-dark text-sm">
            {[
              state.read_at ? t("folha.read_by", { day: instantDay(state.read_at) }) : null,
              state.read_by ? t("folha.sent_by", { name: state.read_by }) : null,
            ]
              .filter(Boolean)
              .join(", ")}
            {state.file_id ? (
              <>
                {" · "}
                <a className="text-primary font-semibold" href={`/api/arquivos/${state.file_id}`}>
                  {t("folha.report")}
                </a>
              </>
            ) : null}
          </p>
          {state.reading_status === "waiting" ? <StateLine doing={t("folha.reading")} /> : null}
          <ul className="flex flex-col">
            {lines.map((line) => (
              <PayrollLine
                key={`${line.id}:${line.gross_cents}:${line.charges_cents}:${line.benefits_cents}:${line.net_cents}`}
                line={viewOf(line)}
                people={read.people}
                writes={writes}
                words={lineWords}
                save={saveLineAction}
              />
            ))}
          </ul>
          {/* The month's sums, named: with one person they would read as the line said twice. */}
          {lines.length > 1 ? (
            <div className="border-grey-100 flex flex-col gap-3 border-t pt-4">
              <span className="text-text-primary text-sm font-semibold">{t("folha.totals")}</span>
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {PAYROLL_VALUES.map((value) => (
                  <div key={value} className="flex flex-col gap-1">
                    <dt className="text-text-muted text-xs">{lineWords.values[value]}</dt>
                    <dd className="text-text-primary font-semibold tabular-nums">{payrollMoney(totals[value])}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : null}
          {writes ? send : null}
        </Card>
      )}
      {read.missing.length > 0 && state.status === "open" && lines.length > 0 ? (
        <Card>
          <CardTitle hint={t("folha.missing_hint")} aside={String(read.missing.length)}>
            {t("folha.missing")}
          </CardTitle>
          <ul className="flex flex-col gap-1">
            {read.missing.map((person) => (
              <li key={person.id} className="text-text-primary text-sm">
                {[person.name, person.bond ? bondWord(person.bond) : null].filter(Boolean).join(" · ")}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      {state.status === "open" && lines.length > 0 ? (
        <Card>
          <CardTitle icon={<ListChecksIcon size={22} aria-hidden />}>
            {t("folha.close_title", { month: label })}
          </CardTitle>
          <p className="text-text-secondary-dark text-sm">{t("folha.close_line")}</p>
          {owes.map((line) => (
            <p key={line} className="text-text-primary text-sm font-semibold">
              {line}
            </p>
          ))}
          {state.writes ? (
            <PayrollClose
              month={month}
              proposed={fifthWorkingDay(month)}
              ready={standing.closable && state.books_open}
              words={{
                payOn: t("folha.pay_on"),
                payOnHint: t("folha.pay_on_hint"),
                close: t("folha.close"),
                closing: t("folha.closing"),
                done: t("folha.closed_done", { count: "{count}" }),
                confirmTitle: t("folha.close_title", { month: label }),
                confirmLine:
                  standing.kept === 1
                    ? t("folha.close_confirm_one", { day: "{day}" })
                    : t("folha.close_confirm", { count: standing.kept, day: "{day}" }),
                confirmSums: PAYROLL_VALUES.filter((value) => value !== "gross")
                  .map((value) => `${lineWords.values[value]} ${payrollMoney(totals[value])}`)
                  .join(" · "),
                confirmFinal: t("folha.close_confirm_final"),
                back: t("folha.back"),
                failed: t("error.failed"),
                errors,
              }}
              close={closeAction}
            />
          ) : (
            <p className="text-text-secondary-dark text-sm">{t("folha.writes_not")}</p>
          )}
        </Card>
      ) : null}
      {read.months.length > 0 ? (
        <Card>
          <CardTitle>{t("folha.months")}</CardTitle>
          <ul className="flex flex-col">
            {read.months.map((m) => (
              <li
                key={m.month}
                className="border-grey-100 flex flex-wrap items-center justify-between gap-2 border-t py-2 first:border-t-0"
              >
                <Link href={`/equipe/folha?mes=${monthParam(m.month)}`} className="text-text-primary font-semibold">
                  {monthLabel(m.month)}
                </Link>
                <span className="text-text-secondary-dark text-sm">
                  {[
                    m.status === "closed" ? t("folha.month_closed") : t("folha.month_open"),
                    m.total_cents !== null ? payrollMoney(m.total_cents) : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      <LiveTopics topics={["equipe"]} />
    </>
  );
}
