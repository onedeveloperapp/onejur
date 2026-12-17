// The conciliation (FI-022), for who reads the books: who enters imports a statement of an account (an OFX, a CSV or a
// spreadsheet read in the browser, or a PDF OneJur reads), and OneJur decides its lines by itself, by its rule and then
// by the AI; the page shows what came of each import (what OneJur decided, what waits, the gap with the bank), and the
// lines in three views: what waits for the person, what OneJur decided (by which step, and that it may err, with the
// way to undo it) and all of them, by account, a page at a time. "Decidir" opens the panel at the side.
import { DotsThreeVerticalIcon, FileArrowUpIcon, ListChecksIcon, ReceiptIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { StatementImport, type ImportWords } from "../../../../../domains/financeiro/client.extrato.ts";
import {
  financeiroRefusals,
  financeiroTemplate,
  financeiroWords as t,
  LINE_VIEWS,
  lineState,
  money,
  operatesBooks,
  readConciliation,
  statementState,
  type LineRow,
  type LineView,
  type StatementRow,
} from "../../../../../domains/financeiro/index.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../../infra/session.ts";
import { ActsMenu, type ActsWords, type MenuAct } from "../../../../../ui/acts-menu.tsx";
import { ButtonLink } from "../../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { cn } from "../../../../../ui/cn.ts";
import { EmptyState } from "../../../../../ui/empty-state.tsx";
import { LiveLine } from "../../../../../ui/live-line.tsx";
import { liveWords } from "../../../../../ui/live-words.ts";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { BooksGate, booksGate } from "../books-gate.tsx";
import {
  addLinesAction,
  beginStatementAction,
  finishStatementAction,
  finishStatementPdfAction,
  removeStatementAction,
  startStatementPdfAction,
  undoLineAction,
} from "./actions.ts";

/** A line an island fills itself: the product's name in place, its other values left for the island. */
const island = (key: string) => financeiroTemplate(key) ?? "";

export const metadata = { title: t("extrato.title") };

const SIZE = 50;
const MENU = <DotsThreeVerticalIcon size={20} aria-hidden />;
const DAY = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
const dayOf = (iso: string | null) => (iso ? DAY.format(new Date(`${String(iso).slice(0, 10)}T00:00:00Z`)) : "");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

type Params = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

function hrefOf(current: { view: LineView; account: string | null }, change: Record<string, string | null>) {
  const next = new URLSearchParams();
  const merged: Record<string, string | null> = {
    conta: current.account,
    ver: current.view === "esperam" ? null : current.view,
    ...change,
  };
  for (const [key, value] of Object.entries(merged)) if (value) next.set(key, value);
  const text = next.toString();
  return text ? `/financeiro/conciliacao?${text}` : "/financeiro/conciliacao";
}

function actsWords(): ActsWords {
  return {
    back: t("open.back"),
    confirm: t("extrato.undo"),
    save: t("extrato.undo"),
    working: t("open.saving"),
    failed: t("error.failed"),
    errors: financeiroRefusals(),
  };
}

function importWords(): ImportWords {
  return {
    account: t("extrato.import.account"),
    file: t("extrato.import.file"),
    fileHint: t("extrato.import.file_hint"),
    fileChoice: { choose: t("import.file_choose"), none: t("import.file_none") },
    read: { one: island("extrato.import.read_one"), other: island("extrato.import.read") },
    readPdf: island("extrato.import.read_pdf"),
    period: island("extrato.import.period"),
    balance: island("extrato.import.balance"),
    start: t("extrato.import.start"),
    sending: t("extrato.import.sending"),
    sendingPdf: t("extrato.import.sending_pdf"),
    done: t("extrato.import.done"),
    doneAlready: t("extrato.import.done_already"),
    donePdf: t("extrato.import.done_pdf"),
    counts: {
      added: { one: island("extrato.import.added_one"), other: island("extrato.import.added") },
      known: { one: island("extrato.import.known_one"), other: island("extrato.import.known") },
      repeated: { one: island("extrato.import.repeated_one"), other: island("extrato.import.repeated") },
    },
    outside: { one: island("extrato.import.outside_one"), other: island("extrato.import.outside") },
    deciding: t("extrato.import.deciding"),
    readingPdf: t("extrato.statement.reading"),
    another: t("extrato.import.another"),
    problems: {
      not_ofx: t("extrato.file.not_ofx"),
      no_lines: t("extrato.file.no_lines"),
      too_large: t("extrato.file.too_large"),
      unreadable: t("extrato.file.unreadable"),
      columns_unknown: t("extrato.file.columns_unknown"),
      spreadsheet: t("extrato.file.spreadsheet"),
      upload_failed: t("extrato.file.upload_failed"),
    },
    errors: financeiroRefusals(),
    failed: t("error.failed"),
  };
}

function statementActs(row: StatementRow): MenuAct[] {
  if (row.status === "removed") return [];
  return [
    {
      key: "remove",
      label: t("extrato.statement.remove"),
      title: t("extrato.statement.remove_title"),
      line: t("extrato.statement.remove_line"),
      confirm: t("extrato.statement.remove"),
      note: { label: t("extrato.statement.remove_reason"), minLength: 3, maxLength: 300 },
      run: removeStatementAction.bind(null, row.id),
    },
  ];
}

function lineActs(row: LineRow): MenuAct[] {
  if (row.state === "pending") return [];
  return [
    {
      key: "undo",
      label: t("extrato.undo"),
      title: t("extrato.undo_title"),
      line: row.decided_by_one ? t("extrato.undo_line_one") : t("extrato.undo_line"),
      confirm: t("extrato.undo"),
      run: undoLineAction.bind(null, row.id),
    },
  ];
}

export default async function ConciliationPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const view = (LINE_VIEWS as readonly string[]).includes(one(params.ver)) ? (one(params.ver) as LineView) : "esperam";
  const account = UUID.test(one(params.conta)) ? one(params.conta) : null;
  const page = Math.max(1, Number.parseInt(one(params.pagina), 10) || 1);
  const current = { view, account };
  const claims = await currentClaims();
  if (!claims) return null;
  let read = await readConciliation(claims, { view, account, page, size: SIZE }).catch(() => null);
  // A page past the end of its list (its last lines just decided) shows the list's last page, read here in place:
  // never the first page, which loses the place, and never a redirect from under the frame's loading boundary.
  let shown = page;
  if (read && read.lines.length === 0 && page > 1) {
    const last = Math.max(1, Math.ceil(read.counts[view] / SIZE));
    if (last < page) {
      shown = last;
      read = await readConciliation(claims, { view, account, page: last, size: SIZE }).catch(() => null);
    }
  }
  const header = (
    <PageHeader title={t("extrato.title")} hint={t("extrato.hint")} aside={<LiveLine words={liveWords()} />} />
  );
  if (!read || !read.viewer.ok) {
    return (
      <>
        {header}
        <CardFailed what={t("extrato.what")} />
      </>
    );
  }
  const gate = booksGate(read.viewer);
  if (gate) {
    return (
      <>
        <PageHeader title={t("extrato.title")} />
        <BooksGate state={gate} viewer={read.viewer} />
        <LiveTopics topics={["financeiro"]} />
      </>
    );
  }
  if (!read.registers) {
    return (
      <>
        {header}
        <CardFailed what={t("extrato.what")} />
      </>
    );
  }
  const operates = operatesBooks(read.viewer.books);
  const accounts = read.registers.accounts.filter((a) => !a.archived && a.kind !== "cash");
  const { statements, lines, counts } = read;
  const total = Number(lines[0]?.total ?? 0);
  const pages = Math.max(1, Math.ceil(total / SIZE));
  const accountName = account ? read.registers.accounts.find((a) => a.id === account)?.name : null;

  return (
    <>
      {header}

      {operates ? (
        <Card className="flex flex-col gap-4">
          <CardTitle icon={<FileArrowUpIcon size={22} aria-hidden />} hint={t("extrato.import.hint")}>
            {t("extrato.import.title")}
          </CardTitle>
          {accounts.length === 0 ? (
            <EmptyState
              icon={<ReceiptIcon size={28} />}
              title={t("extrato.no_accounts_title")}
              line={t("extrato.no_accounts_line")}
              action={
                <ButtonLink href="/financeiro/configuracao" variant="outline" size="sm">
                  {t("extrato.no_accounts_action")}
                </ButtonLink>
              }
            />
          ) : (
            <StatementImport
              accounts={accounts.map((a) => ({ id: a.id, name: a.name }))}
              account={account}
              words={importWords()}
              actions={{
                begin: beginStatementAction,
                add: addLinesAction,
                finish: finishStatementAction,
                startPdf: startStatementPdfAction,
                finishPdf: finishStatementPdfAction,
              }}
            />
          )}
        </Card>
      ) : null}

      {statements.length === 0 && counts.todas === 0 ? (
        operates ? null : (
          <Card>
            <EmptyState
              icon={<ReceiptIcon size={28} />}
              title={t("extrato.statements.empty_title")}
              line={t("extrato.statements.empty_other")}
            />
          </Card>
        )
      ) : (
        <>
          <Card className="flex flex-col gap-4">
            <CardTitle icon={<ReceiptIcon size={22} aria-hidden />} hint={t("extrato.statements.hint")}>
              {t("extrato.statements.title")}
            </CardTitle>
            {statements.length === 0 ? (
              <EmptyState
                icon={<ReceiptIcon size={28} />}
                title={t("extrato.statements.empty_title")}
                line={t("extrato.statements.empty_line")}
              />
            ) : (
              <ul className="flex flex-col">
                {statements.map((row) => {
                  const state = statementState(row);
                  return (
                    <li key={row.id} className="border-grey-100 flex items-start gap-3 border-t py-3 first:border-t-0">
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="text-text-primary truncate font-semibold">{row.file_name}</span>
                        <span className="text-text-muted text-xs">
                          {[
                            row.account_name,
                            row.starts_on
                              ? t("extrato.statement.period", { from: dayOf(row.starts_on), to: dayOf(row.ends_on) })
                              : null,
                            t(`extrato.format.${row.format}`),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                        {state.detail ? <span className="text-text-secondary-dark text-sm">{state.detail}</span> : null}
                      </div>
                      <Chip tone={state.tone} className="shrink-0">
                        {state.state}
                      </Chip>
                      {operates && row.status !== "removed" ? (
                        <ActsMenu
                          label={row.file_name}
                          icon={MENU}
                          acts={statementActs(row)}
                          words={{
                            ...actsWords(),
                            confirm: t("extrato.statement.remove"),
                            save: t("extrato.statement.remove"),
                          }}
                        />
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card className="flex flex-col gap-4 p-0">
            <div className="flex flex-col gap-4 px-5 pt-5">
              <CardTitle icon={<ListChecksIcon size={22} aria-hidden />} hint={t("extrato.lines.hint")}>
                {accountName ? t("extrato.lines.title_account", { account: accountName }) : t("extrato.lines.title")}
              </CardTitle>
              {accounts.length > 1 || account ? (
                <nav aria-label={t("extrato.lines.accounts")} className="flex flex-wrap gap-2 text-sm">
                  <Link
                    href={hrefOf(current, { conta: null, pagina: null })}
                    aria-current={account === null ? "page" : undefined}
                    className={cn(
                      "font-semibold no-underline",
                      account === null ? "text-text-primary" : "text-text-muted",
                    )}
                  >
                    {t("extrato.lines.all_accounts")}
                  </Link>
                  {read.registers.accounts
                    .filter((a) => !a.archived && (a.kind !== "cash" || a.id === account))
                    .map((a) => (
                      <Link
                        key={a.id}
                        href={hrefOf(current, { conta: a.id, pagina: null })}
                        aria-current={account === a.id ? "page" : undefined}
                        className={cn(
                          "font-semibold no-underline",
                          account === a.id ? "text-text-primary" : "text-text-muted",
                        )}
                      >
                        {a.name}
                      </Link>
                    ))}
                </nav>
              ) : null}
              <nav aria-label={t("extrato.lines.views")} className="flex flex-wrap gap-2">
                {LINE_VIEWS.map((v) => {
                  const chosen = view === v;
                  return (
                    <Link
                      key={v}
                      href={hrefOf(current, { ver: v === "esperam" ? null : v, pagina: null })}
                      aria-current={chosen ? "page" : undefined}
                      className={cn(
                        "bg-background-paper text-text-primary hover:text-text-primary inline-flex h-10 items-center gap-2 rounded-md border px-3 text-sm font-semibold no-underline",
                        chosen ? "border-primary" : "border-grey-200 hover:border-grey-300",
                      )}
                    >
                      {t(`extrato.view.${v}`)}
                      <span className="text-text-muted tabular-nums">{counts[v]}</span>
                    </Link>
                  );
                })}
              </nav>
              {counts.working > 0 ? (
                <p className="text-text-secondary-dark text-sm">
                  {counts.working === 1
                    ? t("extrato.lines.working_one")
                    : t("extrato.lines.working", { count: counts.working })}
                </p>
              ) : null}
            </div>
            {lines.length === 0 ? (
              <div className="px-5 pb-5">
                <EmptyState
                  icon={<ListChecksIcon size={28} />}
                  title={t(`extrato.lines.empty_${view}`)}
                  line={view === "esperam" && counts.todas > 0 ? t("extrato.lines.empty_esperam_line") : undefined}
                />
              </div>
            ) : (
              <ul className="flex flex-col pb-2">
                {lines.map((row) => {
                  const state = lineState(row);
                  return (
                    <li
                      key={row.id}
                      className="border-grey-100 flex flex-wrap items-start gap-x-4 gap-y-2 border-t px-5 py-3"
                    >
                      <span className="text-text-secondary-dark w-24 shrink-0 text-sm tabular-nums">
                        {dayOf(row.posted_on)}
                      </span>
                      <div className="flex min-w-0 flex-1 basis-56 flex-col gap-1">
                        {row.memo ? (
                          <span className="text-text-primary font-semibold break-words">{row.memo}</span>
                        ) : null}
                        <span className={row.memo ? "text-text-muted text-xs" : "text-text-primary font-semibold"}>
                          {row.account_name}
                        </span>
                        {state.detail ? <span className="text-text-secondary-dark text-sm">{state.detail}</span> : null}
                      </div>
                      <span className="text-text-primary-dark shrink-0 text-right font-bold whitespace-nowrap tabular-nums">
                        {money(row.cents)}
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        <Chip tone={state.tone}>{state.state}</Chip>
                        {operates && row.state === "pending" && row.waits ? (
                          <ButtonLink href={`/financeiro/conciliacao/linha/${row.id}`} variant="outline" size="sm">
                            {t("extrato.decide")}
                          </ButtonLink>
                        ) : null}
                        {operates && row.state !== "pending" ? (
                          <ActsMenu
                            label={row.memo || t("extrato.line.label")}
                            icon={MENU}
                            acts={lineActs(row)}
                            words={actsWords()}
                          />
                        ) : null}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </>
      )}
      {pages > 1 ? (
        <nav
          aria-label={t("extrato.lines.page", { page: shown, pages })}
          className="flex items-center justify-between gap-3"
        >
          <span className="text-text-muted text-sm">{t("extrato.lines.page", { page: shown, pages })}</span>
          <span className="flex gap-2">
            {shown > 1 ? (
              <ButtonLink href={hrefOf(current, { pagina: String(shown - 1) })} variant="outline" size="sm">
                {t("extrato.lines.previous")}
              </ButtonLink>
            ) : null}
            {shown < pages ? (
              <ButtonLink href={hrefOf(current, { pagina: String(shown + 1) })} variant="outline" size="sm">
                {t("extrato.lines.next")}
              </ButtonLink>
            ) : null}
          </span>
        </nav>
      ) : null}
      <LiveTopics topics={["financeiro"]} />
    </>
  );
}
