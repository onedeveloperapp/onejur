// The books' home (FI-003, FI-077, FI-078): with the books closed, who decides for the firm opens them in their own
// setup, anybody else reads whose they are; open, the paths to the books' pages and the "Novo" of each kind, what waits
// in the books, four numbers against the same days of the month before, each account with what the books keep of it
// (its balance, the statement's lines that wait, the gap with the bank or that it matches), the latest entries with
// OneJur's marked, and the line of the money at the foot. Nothing of the books is read below the level that reads them.
import { BankIcon, HourglassMediumIcon, ReceiptIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  billMoney,
  billStanding,
  configuresBooks,
  financeiroRefusals,
  financeiroTemplate,
  financeiroWords as t,
  money,
  operatesBooks,
  readBooksHome,
  type BooksAccount,
  type BooksHome,
  type BooksLatest,
} from "../../../../domains/financeiro/index.ts";
import type { AttentionRow } from "../../../../domains/plataforma/index.ts";
import { LiveTopics } from "../../../../infra/live/live-root.tsx";
import { message } from "../../../../infra/messages.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { AttentionList, type AttentionItem } from "../../../../ui/attention-list.tsx";
import { ButtonLink } from "../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { LiveLine } from "../../../../ui/live-line.tsx";
import { liveWords } from "../../../../ui/live-words.ts";
import { NumberCard } from "../../../../ui/number-card.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { ago } from "../../../../ui/words.ts";
import { BooksGate, booksGate } from "./books-gate.tsx";
import { OpenBooks, type OpenWords } from "./open-books.tsx";

/** A line an island fills itself: the product's name in place, its other values left for the island. */
const island = (key: string) => financeiroTemplate(key) ?? "";

export const metadata = { title: t("home.title") };

const DAY = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
const dayOf = (iso: string) => DAY.format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));

/** The first day the books suggest: the first of the current month in Brasília. */
function suggestedFirstDay(): string {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  return `${today.slice(0, 8)}01`;
}

function accountWords(): OpenWords["account"] {
  return {
    kind: t("account.kind_label"),
    kinds: {
      bank: t("account.kind.bank"),
      cash: t("account.kind.cash"),
      card: t("account.kind.card"),
      receiving: t("account.kind.receiving"),
      custody: t("account.kind.custody"),
    },
    name: t("account.name_label"),
    institution: t("account.institution_label"),
    tail: t("account.tail_label"),
    tailHint: t("account.tail_hint"),
    opening: t("account.opening_label"),
    closing: t("account.closing_label"),
    due: t("account.due_label"),
  };
}

function openWords(): OpenWords {
  return {
    wizard: {
      stepOf: island("open.step_of"),
      stepNext: island("open.step_next"),
      steps: t("open.steps"),
      stepDone: t("open.step_done"),
      back: t("open.back"),
      continue: t("open.continue"),
      finish: t("open.finish"),
      working: t("open.saving"),
    },
    dayStep: t("open.step_day"),
    dayTitle: t("open.day_title"),
    dayHint: t("open.day_hint"),
    dayLabel: t("open.day_label"),
    open: t("open.done"),
    opening: t("open.working"),
    accountStep: t("open.step_account"),
    accountTitle: t("open.account_title"),
    accountHint: t("open.account_hint"),
    saving: t("open.saving"),
    account: accountWords(),
    errors: financeiroRefusals(),
    failed: t("error.failed"),
  };
}

export default async function BooksHomePage() {
  const header = <PageHeader title={t("home.title")} hint={t("home.hint")} aside={<LiveLine words={liveWords()} />} />;
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readBooksHome(claims).catch(() => null);
  if (!read || !read.viewer.ok) {
    return (
      <>
        {header}
        <CardFailed what={t("home.what")} />
      </>
    );
  }
  const { viewer, home, waiting } = read;
  const level = viewer.books;
  if (booksGate(viewer) === "locked") {
    return (
      <>
        <PageHeader title={t("home.title")} />
        <BooksGate state="locked" viewer={viewer} />
      </>
    );
  }
  // The books' own setup holds until its last step is saved: opened books with no account written yet still ask the
  // first one, so neither the act's own refresh nor the live mark of the opening drops the setup on an empty home.
  const setup = configuresBooks(level) && (viewer.books_open !== true || home?.accounts_ever === false);
  if (!viewer.books_open || !home || setup) {
    return (
      <>
        <PageHeader title={t("home.title")} hint={t("home.hint")} />
        {setup ? (
          <OpenBooks
            suggested={suggestedFirstDay()}
            openedOn={viewer.books_open === true ? (home?.opened_on ?? null) : null}
            words={openWords()}
          />
        ) : (
          <BooksGate state="closed" viewer={viewer} />
        )}
        <LiveTopics topics={["financeiro"]} />
      </>
    );
  }
  return (
    <>
      <PageHeader
        title={t("home.title")}
        hint={t("home.hint")}
        aside={
          <>
            <LiveLine words={liveWords()} />
            {operatesBooks(level) ? (
              <ButtonLink href="/financeiro/lancamentos/novo" variant="outline" size="sm">
                {t("entries.new")}
              </ButtonLink>
            ) : null}
          </>
        }
      />
      <BooksPaths configures={configuresBooks(level)} />
      {waiting.length > 0 ? (
        <Card>
          <CardTitle aside={String(waiting.length)}>{t("home.waiting_title")}</CardTitle>
          <AttentionList items={waitingItems(waiting)} />
        </Card>
      ) : null}
      <Numbers home={home} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Accounts accounts={home.accounts} configures={configuresBooks(level)} />
        <Latest latest={home.latest} />
      </div>
      <p className="text-text-muted text-sm">{t("home.line")}</p>
      <LiveTopics topics={["financeiro"]} />
    </>
  );
}

const todayInBrasilia = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const dayInBrasilia = (at: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(at);

/**
 * What waits in the books, each line naming its amount and how far its day is, and opening the bill it is about; a
 * line of another kind keeps its own words and place. One title over them: the card says "O que espera nos livros".
 */
function waitingItems(rows: readonly AttentionRow[]): AttentionItem[] {
  const today = todayInBrasilia();
  const now = new Date();
  return rows.map((row) => {
    const cents = typeof row.detail.cents === "number" ? row.detail.cents : null;
    const bill =
      row.subject_type === "fin_bill" ? row.subject_id : typeof row.detail.bill === "string" ? row.detail.bill : null;
    const href = bill
      ? `/financeiro/contas/${bill}`
      : row.place && /^\/(?!\/)/u.test(row.place)
        ? row.place
        : row.case_id
          ? `/casos/${row.case_id}`
          : undefined;
    const standing =
      row.subject_type === "fin_bill" && row.due_at
        ? billStanding({ direction: "pay", status: "open", due_on: dayInBrasilia(row.due_at), paid_on: null }, today)
        : null;
    const amount = cents === null ? null : billMoney(cents);
    const title =
      amount && row.kind === "fin.conta_a_pagar"
        ? t("home.wait.pay", { amount })
        : amount && row.kind === "fin.a_cobrar"
          ? t("home.wait.charge", { amount })
          : amount && row.kind === "fin.recibo_espera"
            ? t(row.detail.why === "failed" ? "home.wait.receipt_failed" : "home.wait.receipt", { amount })
            : (message(row.message_key, row.detail) ?? t("home.wait.other"));
    return {
      id: row.id,
      title,
      line: standing ? standing.text : ago(row.since, now),
      href,
      tone: standing?.late ? "warning" : "primary",
      icon: <HourglassMediumIcon size={18} />,
    };
  });
}

function BooksPaths({ configures }: { configures: boolean }) {
  const paths = [
    ["/financeiro/contas", t("home.to_accounts")],
    ["/financeiro/conciliacao", t("home.to_reconcile")],
    ["/financeiro/lancamentos", t("home.to_entries")],
    ["/financeiro/repasses", t("home.to_transfers")],
    ["/financeiro/relatorios", t("home.to_reports")],
    ...(configures ? [["/financeiro/configuracao", t("home.to_settings")]] : []),
  ] as const;
  return (
    <nav aria-label={t("home.title")} className="flex flex-wrap gap-2">
      {paths.map(([href, label]) => (
        <Link
          key={href}
          href={href}
          className="border-grey-200 bg-background-paper text-text-primary hover:border-grey-300 hover:text-text-primary inline-flex h-10 items-center rounded-md border px-4 text-sm font-semibold no-underline"
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

function Numbers({ home }: { home: BooksHome }) {
  const n = home.numbers;
  // A comparison with days before the books existed is left out: a month not counted is no zero (fin_home says null).
  const against = (value: number | null) => (value === null ? undefined : t("home.against", { value: money(value) }));
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <NumberCard
        title={t("home.number_balance")}
        value={money(n.balance)}
        line={against(n.balance_before)}
        href="/financeiro/conciliacao"
      />
      <NumberCard
        title={t("home.number_income")}
        value={money(n.income)}
        line={against(n.income_before)}
        href="/financeiro/lancamentos?ver=receitas"
      />
      <NumberCard
        title={t("home.number_expense")}
        value={money(n.expense)}
        line={against(n.expense_before)}
        href="/financeiro/lancamentos?ver=despesas"
      />
      <NumberCard
        title={t("home.number_client")}
        value={money(n.client_money)}
        line={against(n.client_money_before)}
        href="/financeiro/lancamentos?ver=cliente"
      />
    </div>
  );
}

function accountLine(account: BooksAccount): string[] {
  const lines: string[] = [];
  if (account.lines_waiting > 0) {
    lines.push(
      account.lines_waiting === 1
        ? t("home.account_waiting_one")
        : t("home.account_waiting", { count: account.lines_waiting }),
    );
  }
  if (account.last_statement_on) lines.push(t("home.account_last", { day: dayOf(account.last_statement_on) }));
  if (account.bank_balance_on) {
    lines.push(
      account.gap_cents && account.gap_cents !== 0
        ? t("home.account_gap", { value: money(account.gap_cents) })
        : t("home.account_matches"),
    );
  }
  return lines;
}

function Accounts({ accounts, configures }: { accounts: BooksAccount[]; configures: boolean }) {
  return (
    <Card>
      <CardTitle
        aside={
          configures ? (
            <ButtonLink href="/financeiro/configuracao#contas" variant="text" size="sm">
              {t("home.account_new")}
            </ButtonLink>
          ) : null
        }
      >
        {t("home.accounts_title")}
      </CardTitle>
      {accounts.length === 0 ? (
        <EmptyState
          icon={<BankIcon size={32} />}
          title={t("home.accounts_empty_title")}
          line={t("home.accounts_empty_line")}
          action={
            configures ? (
              <ButtonLink href="/financeiro/configuracao#contas" variant="outline" size="sm">
                {t("home.account_new")}
              </ButtonLink>
            ) : null
          }
        />
      ) : (
        <ul className="flex flex-col">
          {accounts.map((account) => (
            <li key={account.id} className="border-grey-50 flex items-start gap-3 border-b py-3 last:border-b-0">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-text-primary truncate font-semibold">{account.name}</span>
                <span className="text-text-muted text-sm">
                  {[
                    t(`account.kind.${account.kind}`),
                    account.number_tail ? t("home.account_tail", { tail: account.number_tail }) : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                {accountLine(account).length > 0 ? (
                  <span className="text-text-muted text-sm">{accountLine(account).join(" · ")}</span>
                ) : null}
                {account.last_statement_on || account.kind === "cash" ? null : (
                  <Link
                    href={`/financeiro/conciliacao?conta=${account.id}`}
                    className="self-start text-sm font-semibold"
                  >
                    {t("home.account_import")}
                  </Link>
                )}
              </div>
              <span className="text-text-primary-dark font-bold tabular-nums">{money(account.balance_cents)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Latest({ latest }: { latest: BooksLatest[] }) {
  return (
    <Card>
      <CardTitle
        aside={
          latest.length > 0 ? (
            <ButtonLink href="/financeiro/lancamentos" variant="text" size="sm">
              {t("home.latest_all")}
            </ButtonLink>
          ) : null
        }
      >
        {t("home.latest_title")}
      </CardTitle>
      {latest.length === 0 ? (
        <EmptyState
          icon={<ReceiptIcon size={32} />}
          title={t("home.latest_empty_title")}
          line={t("home.latest_empty_line")}
        />
      ) : (
        <ul className="flex flex-col">
          {latest.map((entry) => {
            const title = entry.counterparty ?? entry.description ?? entry.category ?? t(`entry.kind.${entry.kind}`);
            return (
              <li key={entry.id} className="border-grey-50 flex items-start gap-3 border-b py-3 last:border-b-0">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-text-primary truncate font-semibold">{title}</span>
                  <span className="text-text-muted text-sm">
                    {[dayOf(entry.occurred_on), entry.account, entry.category === title ? null : entry.category]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  {entry.by_one ? (
                    <span>
                      <Chip tone="primary">{t("entries.by_one")}</Chip>
                    </span>
                  ) : null}
                </div>
                <span className="text-text-primary-dark font-bold tabular-nums">{money(entry.cents)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
