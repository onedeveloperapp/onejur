// The firm's entries (FI-008, FI-009, FI-011), to who reads the books: the views (all, income, expenses, a client's
// money, to set apart, partners, transfers, OneJur's, cancelled) with how many each holds under the same search; a
// search by who, what, the category or a case's number that never goes in the address; a page of 100 at a time. Each
// row says the day, who or what, the account and the value with its sign, and what OneJur wrote is marked as its own.
// Who enters cancels one with the reason (a transfer with both legs) and says a client's money was set apart.
import { DotsThreeVerticalIcon, MagnifyingGlassIcon, ReceiptIcon } from "@phosphor-icons/react/ssr";
import { cookies } from "next/headers";
import Link from "next/link";
import { EntriesExport } from "../../../../../domains/financeiro/client.relatorios.ts";
import {
  ENTRY_VIEWS,
  exportIslandWords,
  financeiroRefusals,
  financeiroWords as t,
  money,
  operatesBooks,
  readEntries,
  type EntryRow,
  type EntryView,
} from "../../../../../domains/financeiro/index.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../../infra/session.ts";
import { ActsMenu, type ActsWords, type MenuAct } from "../../../../../ui/acts-menu.tsx";
import { ButtonLink, buttonClass } from "../../../../../ui/button.tsx";
import { Card } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { cn } from "../../../../../ui/cn.ts";
import { EmptyState } from "../../../../../ui/empty-state.tsx";
import { LiveLine } from "../../../../../ui/live-line.tsx";
import { liveWords } from "../../../../../ui/live-words.ts";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { apartAction, cancelEntryAction } from "../actions.ts";
import { BooksGate, booksGate } from "../books-gate.tsx";
import { undoLineAction } from "../conciliacao/actions.ts";
import { searchEntriesAction } from "./actions.ts";
import { ENTRIES_SEARCH_COOKIE, ENTRIES_SEARCH_MARK, ENTRIES_SEARCH_MAX } from "./search.ts";

export const metadata = { title: t("entries.title") };

const SIZE = 100;
const MENU = <DotsThreeVerticalIcon size={20} aria-hidden />;
const DAY = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
const dayOf = (iso: string) => DAY.format(new Date(`${String(iso).slice(0, 10)}T00:00:00Z`));

type Params = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

function hrefOf(current: { view: EntryView; query: string | null }, change: Record<string, string | null>) {
  const next = new URLSearchParams();
  const merged: Record<string, string | null> = {
    ver: current.view === "todos" ? null : current.view,
    busca: current.query ? ENTRIES_SEARCH_MARK : null,
    ...change,
  };
  for (const [key, value] of Object.entries(merged)) if (value) next.set(key, value);
  const text = next.toString();
  return text ? `/financeiro/lancamentos?${text}` : "/financeiro/lancamentos";
}

function actsWords(): ActsWords {
  return {
    back: t("open.back"),
    confirm: t("entries.cancel_confirm"),
    save: t("entries.cancel_confirm"),
    working: t("open.saving"),
    failed: t("error.failed"),
    errors: financeiroRefusals(),
  };
}

function entryActs(row: EntryRow): MenuAct[] {
  if (row.cancelled_reason) return [];
  const acts: MenuAct[] = [];
  if (row.kind === "client_money" && Number(row.cents) > 0 && !row.in_custody) {
    acts.push(
      row.apart
        ? {
            key: "unapart",
            label: t("entries.act_unapart"),
            title: t("entries.act_unapart"),
            confirm: t("entries.act_unapart"),
            run: apartAction.bind(null, row.id, false),
          }
        : {
            key: "apart",
            label: t("entries.act_apart"),
            title: t("entries.act_apart"),
            line: t("entry.client_line"),
            confirm: t("entries.act_apart"),
            run: apartAction.bind(null, row.id, true),
          },
    );
  }
  // What OneJur wrote from a statement's line is undone here too, where the entry is looked at (financeiro-11).
  if (row.by_one && row.line_id) {
    acts.push({
      key: "undo",
      label: t("entries.act_undo_one"),
      title: t("extrato.undo_title"),
      line: t("extrato.undo_line_one"),
      confirm: t("extrato.undo"),
      run: undoLineAction.bind(null, row.line_id),
    });
  }
  acts.push({
    key: "cancel",
    label: t("entries.act_cancel"),
    title: t("entries.cancel_confirm"),
    note: { label: t("entries.cancel_reason"), minLength: 3, maxLength: 300 },
    run: cancelEntryAction.bind(null, row.id),
  });
  return acts;
}

/** What an entry carries beside its name: OneJur's (that it may err), its case, a client's money and its standing. */
function EntryMarks({ row }: { row: EntryRow }) {
  const clientMoney = row.kind === "client_money" && Number(row.cents) > 0 && !row.cancelled_reason;
  if (!row.by_one && !row.case_number && !clientMoney && !row.cancelled_reason) return null;
  return (
    <span className="flex flex-wrap gap-1.5">
      {row.by_one ? <Chip tone="primary">{t("entries.by_one")}</Chip> : null}
      {row.case_number ? (
        <Link href={`/casos/${row.case_id}`} className="text-xs font-semibold">
          {t("entries.case", { number: row.case_number })}
        </Link>
      ) : null}
      {clientMoney ? (
        row.in_custody ? (
          <Chip tone="success">{t("entries.custody")}</Chip>
        ) : row.apart ? (
          <Chip tone="success">{t("entries.apart")}</Chip>
        ) : (
          <Chip tone="warning">{t("entries.to_apart")}</Chip>
        )
      ) : null}
      {row.cancelled_reason ? <Chip>{t("entries.cancelled", { reason: row.cancelled_reason })}</Chip> : null}
    </span>
  );
}

function what(row: EntryRow): string {
  if (row.kind === "transfer") return row.description ?? t("entries.transfer_to");
  return row.counterparty ?? row.description ?? row.category_name ?? t(`entry.kind.${row.kind}`);
}

export default async function EntriesPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const view = (ENTRY_VIEWS as readonly string[]).includes(one(params.ver)) ? (one(params.ver) as EntryView) : "todos";
  const searching = one(params.busca) === ENTRIES_SEARCH_MARK;
  const query = searching
    ? ((await cookies()).get(ENTRIES_SEARCH_COOKIE)?.value ?? "").trim().slice(0, ENTRIES_SEARCH_MAX) || null
    : null;
  const page = Math.max(1, Number.parseInt(one(params.pagina), 10) || 1);
  const current = { view, query };
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readEntries(claims, { view, query, page, size: SIZE }).catch(() => null);
  const operates = read?.viewer.ok === true && operatesBooks(read.viewer.books) && read.viewer.books_open === true;
  const header = (
    <PageHeader
      title={t("entries.title")}
      hint={t("entries.hint")}
      aside={
        <>
          <LiveLine words={liveWords()} />
          {operates ? (
            <ButtonLink href="/financeiro/lancamentos/novo" variant="outline" size="sm">
              {t("entries.new")}
            </ButtonLink>
          ) : null}
        </>
      }
    />
  );
  if (!read || !read.viewer.ok) {
    return (
      <>
        {header}
        <CardFailed what={t("entries.what")} />
      </>
    );
  }
  const gate = booksGate(read.viewer);
  if (gate) {
    return (
      <>
        <PageHeader title={t("entries.title")} />
        <BooksGate state={gate} viewer={read.viewer} />
        <LiveTopics topics={["financeiro"]} />
      </>
    );
  }
  const { rows, counts } = read;
  const total = Number(rows[0]?.total ?? 0);
  const pages = Math.max(1, Math.ceil(total / SIZE));
  return (
    <>
      {header}
      {/* On a phone the views go in one line that scrolls sideways, never several lines before the list. */}
      <nav aria-label={t("entries.views")} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 sm:flex-wrap">
        {ENTRY_VIEWS.map((v) => {
          const chosen = view === v;
          return (
            <Link
              key={v}
              href={hrefOf(current, { ver: v === "todos" ? null : v, pagina: null })}
              aria-current={chosen ? "page" : undefined}
              className={cn(
                "bg-background-paper text-text-primary hover:text-text-primary inline-flex h-10 shrink-0 items-center gap-2 rounded-md border px-3 text-sm font-semibold whitespace-nowrap no-underline",
                chosen ? "border-primary" : "border-grey-200 hover:border-grey-300",
              )}
            >
              {t(`entries.view.${v}`)}
              <span className="text-text-muted tabular-nums">{counts[v]}</span>
            </Link>
          );
        })}
      </nav>
      {/* An export of nothing is a fake surface: it shows only when the view holds entries. */}
      {total > 0 ? (
        <EntriesExport
          view={view}
          query={query}
          address="/financeiro/relatorios/lancamentos"
          words={exportIslandWords()}
        />
      ) : null}
      <form action={searchEntriesAction} className="flex items-end gap-3">
        {view === "todos" ? null : <input type="hidden" name="ver" value={view} />}
        <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm font-semibold">
          {t("entries.search_label")}
          <input
            type="search"
            name="busca"
            defaultValue={query ?? ""}
            maxLength={ENTRIES_SEARCH_MAX}
            className="border-grey-200 bg-background-paper h-11 rounded-md border px-3 text-base font-normal"
          />
        </label>
        <button type="submit" className={buttonClass("outline")}>
          <MagnifyingGlassIcon size={18} aria-hidden />
          {t("entries.search")}
        </button>
      </form>
      <Card className="p-0">
        {rows.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={<ReceiptIcon size={28} />}
              title={query ? t("entries.empty_search") : t("entries.empty_title")}
              line={query ? undefined : t("entries.empty_line")}
              action={
                query ? (
                  <ButtonLink href={hrefOf(current, { busca: null })} variant="text" size="sm">
                    {t("entries.clear")}
                  </ButtonLink>
                ) : undefined
              }
            />
          </div>
        ) : (
          <>
            {/* On a phone each entry is a block: what and its value on top, the day, the account and the category under
              them, its acts in the "⋯". The table is drawn from sm on, where its columns fit. */}
            <ul className="flex flex-col sm:hidden">
              {rows.map((row) => (
                <li key={row.id} className="border-grey-100 flex flex-col gap-1 border-t px-5 py-3 first:border-t-0">
                  <div className="flex items-start gap-3">
                    <span className="text-text-primary min-w-0 flex-1 font-semibold break-words">{what(row)}</span>
                    <span
                      className={cn(
                        "text-text-primary-dark shrink-0 font-bold whitespace-nowrap tabular-nums",
                        row.cancelled_reason ? "line-through opacity-60" : null,
                      )}
                    >
                      {money(row.cents)}
                    </span>
                    {operates ? (
                      <span className="-mr-2 shrink-0">
                        <ActsMenu label={what(row)} icon={MENU} acts={entryActs(row)} words={actsWords()} />
                      </span>
                    ) : null}
                  </div>
                  <span className="text-text-muted text-xs">
                    {[dayOf(row.occurred_on), row.account_name, row.category_name, row.center_name]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  <EntryMarks row={row} />
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[44rem] text-left text-sm">
                <thead className="text-text-muted border-grey-100 border-b text-xs">
                  <tr>
                    <th scope="col" className="px-5 py-3 font-semibold">
                      {t("entries.col_day")}
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      {t("entries.col_what")}
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      {t("entries.col_account")}
                    </th>
                    <th scope="col" className="px-3 py-3 text-right font-semibold">
                      {t("entries.col_value")}
                    </th>
                    <th scope="col" className="w-12 px-3 py-3">
                      <span className="sr-only">{t("entries.act_cancel")}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id} className="border-grey-100 border-t align-top first:border-t-0">
                      <td className="text-text-secondary-dark px-5 py-3 whitespace-nowrap tabular-nums">
                        {dayOf(row.occurred_on)}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-col gap-1">
                          <span className="text-text-primary font-semibold">{what(row)}</span>
                          <span className="text-text-muted text-xs">
                            {[row.category_name, row.center_name].filter(Boolean).join(" · ")}
                          </span>
                          <EntryMarks row={row} />
                        </div>
                      </td>
                      <td className="text-text-secondary-dark px-3 py-3">{row.account_name}</td>
                      <td
                        className={cn(
                          "text-text-primary-dark px-3 py-3 text-right font-bold whitespace-nowrap tabular-nums",
                          row.cancelled_reason ? "line-through opacity-60" : null,
                        )}
                      >
                        {money(row.cents)}
                      </td>
                      <td className="px-3 py-2">
                        {operates ? (
                          <ActsMenu label={what(row)} icon={MENU} acts={entryActs(row)} words={actsWords()} />
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>
      {pages > 1 ? (
        <nav aria-label={t("entries.page", { page, pages })} className="flex items-center justify-between gap-3">
          <span className="text-text-muted text-sm">{t("entries.page", { page, pages })}</span>
          <span className="flex gap-2">
            {page > 1 ? (
              <ButtonLink href={hrefOf(current, { pagina: String(page - 1) })} variant="outline" size="sm">
                {t("entries.previous")}
              </ButtonLink>
            ) : null}
            {page < pages ? (
              <ButtonLink href={hrefOf(current, { pagina: String(page + 1) })} variant="outline" size="sm">
                {t("entries.next")}
              </ButtonLink>
            ) : null}
          </span>
        </nav>
      ) : null}
      <LiveTopics topics={["financeiro"]} />
    </>
  );
}
