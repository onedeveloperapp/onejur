// The firm's bills (FI-023 to FI-031, FI-035, FI-036, FI-A03), to who reads the books: the month's four numbers; the
// views (to pay, to receive, late to pay, to charge or inform, paid, closed) with how many each holds under the same
// search, a search by who, what, the category or a case's number that never goes in the address, and the order (by
// the due day, by the value); a page of 100 at a time, counted in the database. "Para cobrar ou informar" opens on the
// default by how long and who owes most, and says that OneJur reminds in the firm's name and never charges the client.
// Each bill says its day and where it stands, who or what, what is still owed, its fine and interest, its receipt and
// the one line of its reminders, and a bill of marketing its channel (MK-038: what OneJur proposes, waiting for a person,
// or the channel given); OneJur's series and the old bills brought are listed with their acts. Who enters in the books
// pays, receives, splits, renegotiates, cancels, edits and gives a bill of marketing its channel; who configures them
// writes a bill off.
import { CalendarCheckIcon, DotsThreeVerticalIcon, MagnifyingGlassIcon, ReceiptIcon } from "@phosphor-icons/react/ssr";
import { cookies } from "next/headers";
import Link from "next/link";
import {
  AGING_BANDS,
  BILL_ORDERS,
  BILL_VIEWS,
  billDay,
  billMoney,
  billStanding,
  byCount,
  configuresBooks,
  financeiroRefusals,
  financeiroWords as t,
  importCounts,
  operatesBooks,
  readBills,
  receiptWords,
  reminderLineWords,
  type BillNumbers,
  type BillOrder,
  type BillRow,
  type BillView,
} from "../../../../../domains/financeiro/index.ts";
import {
  billChannelLine,
  marketingWords,
  readBillChannels,
  type BillChannel,
} from "../../../../../domains/marketing/index.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../../infra/session.ts";
import { ActsMenu, type ActsWords, type MenuAct, type MenuLink } from "../../../../../ui/acts-menu.tsx";
import { ButtonLink, buttonClass } from "../../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { cn } from "../../../../../ui/cn.ts";
import { EmptyState } from "../../../../../ui/empty-state.tsx";
import { LiveLine } from "../../../../../ui/live-line.tsx";
import { liveWords } from "../../../../../ui/live-words.ts";
import { NumberCard } from "../../../../../ui/number-card.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { BooksGate, booksGate } from "../books-gate.tsx";
import { closeBillAction, searchBillsAction, stopSeriesAction, undoImportAction } from "./actions.ts";
import { BILLS_SEARCH_COOKIE, BILLS_SEARCH_MARK, BILLS_SEARCH_MAX } from "./search.ts";

export const metadata = { title: t("contas.title") };

const SIZE = 100;
const MENU = <DotsThreeVerticalIcon size={20} aria-hidden />;

type Params = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

interface Current {
  view: BillView;
  query: string | null;
  order: BillOrder;
}

function hrefOf(current: Current, change: Record<string, string | null>) {
  const next = new URLSearchParams();
  const merged: Record<string, string | null> = {
    ver: current.view === "pagar" ? null : current.view,
    busca: current.query ? BILLS_SEARCH_MARK : null,
    ordem: current.order === "vencimento" ? null : current.order,
    ...change,
  };
  for (const [key, value] of Object.entries(merged)) if (value) next.set(key, value);
  const text = next.toString();
  return text ? `/financeiro/contas?${text}` : "/financeiro/contas";
}

/** What an import of old bills came to, each count with its singular (financeiro-14). */
function importLine(batch: { created: number; exists: number; refused: number }): string {
  const counts = importCounts();
  return (
    [
      [counts.created, batch.created],
      [counts.exists, batch.exists],
      [counts.refused, batch.refused],
    ] as const
  )
    .map(([words, count]) => byCount(words, count).replace("{count}", String(count)))
    .join(" · ");
}

function actsWords(): ActsWords {
  return {
    back: t("contas.act.back"),
    confirm: t("contas.act.confirm"),
    save: t("contas.act.confirm"),
    working: t("contas.new.saving"),
    failed: t("error.failed"),
    errors: financeiroRefusals(),
  };
}

function what(row: Pick<BillRow, "counterparty" | "description" | "category_name">): string {
  return row.counterparty ?? row.description ?? row.category_name ?? t("contas.no_name");
}

function billActs(row: BillRow, configures: boolean, marketing: boolean, owing: boolean): (MenuAct | MenuLink)[] {
  const base = `/financeiro/contas/${row.id}`;
  const acts: (MenuAct | MenuLink)[] = [];
  const open = row.status === "open";
  if (marketing) acts.push({ key: "channel", label: marketingWords("bill.channel_act"), href: `${base}?acao=canal` });
  if (open && !owing) {
    acts.push({
      key: "pay",
      label: t(row.direction === "pay" ? "contas.act.pay" : "contas.act.receive"),
      href: `${base}?acao=pagar`,
    });
  }
  if (open) {
    if (row.direction === "receive")
      acts.push({ key: "reminder", label: t("contas.act.reminder"), href: `${base}?acao=lembrete` });
    acts.push({ key: "renegotiate", label: t("contas.act.renegotiate"), href: `${base}?acao=renegociar` });
    if (Number(row.paid_cents) === 0)
      acts.push({ key: "edit", label: t("contas.act.edit"), href: `${base}?acao=editar` });
  }
  if (Number(row.unsplit_cents) > 0)
    acts.push({ key: "split", label: t("contas.act.split"), href: `${base}?acao=multa` });
  if (row.file_id)
    acts.push({ key: "document", label: t("contas.act.document"), href: `/api/arquivos/${row.file_id}` });
  if (open) {
    acts.push({
      key: "cancel",
      label: t("contas.act.cancel"),
      title: t("contas.act.cancel_title"),
      line: t("contas.act.cancel_line"),
      note: { label: t("contas.act.reason"), minLength: 3, maxLength: 300 },
      run: closeBillAction.bind(null, row.id, "cancel"),
    });
    if (row.direction === "receive" && configures) {
      acts.push({
        key: "write_off",
        label: t("contas.act.write_off"),
        title: t("contas.act.write_off_title"),
        line: t("contas.act.write_off_line"),
        note: { label: t("contas.act.reason"), minLength: 3, maxLength: 300 },
        run: closeBillAction.bind(null, row.id, "write_off"),
      });
    }
  }
  return acts;
}

function Aging({ numbers }: { numbers: BillNumbers }) {
  const { aging } = numbers;
  const most = Math.max(...aging.bands.map((band) => band.cents), 1);
  return (
    <Card>
      <CardTitle hint={t("contas.aging.hint")} aside={billMoney(aging.cents)}>
        {t("contas.aging.title")}
      </CardTitle>
      <div className="grid gap-6 md:grid-cols-2">
        <ul className="flex flex-col gap-2.5">
          {AGING_BANDS.map((band) => {
            const row = aging.bands.find((b) => b.band === band) ?? { count: 0, cents: 0 };
            return (
              <li key={band} className="flex flex-col gap-1">
                <span className="flex justify-between gap-3 text-sm">
                  <span className="text-text-primary font-semibold">{t(`contas.aging.band.${band}`)}</span>
                  <span className="text-text-secondary-dark tabular-nums">
                    {row.count === 1
                      ? t("contas.aging.count_one", { amount: billMoney(row.cents) })
                      : t("contas.aging.count", { count: row.count, amount: billMoney(row.cents) })}
                  </span>
                </span>
                <span aria-hidden className="bg-grey-50 h-2 overflow-hidden rounded-full">
                  <span
                    className="bg-warning block h-full rounded-full"
                    style={{ width: `${Math.round((row.cents / most) * 100)}%` }}
                  />
                </span>
              </li>
            );
          })}
        </ul>
        <div className="flex flex-col gap-2">
          <p className="text-text-primary text-sm font-semibold">{t("contas.aging.clients")}</p>
          {aging.clients.length === 0 ? (
            <p className="text-text-muted text-sm">{t("contas.aging.no_clients")}</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {aging.clients.map((client) => (
                <li key={client.name} className="flex justify-between gap-3 text-sm">
                  <span className="text-text-primary truncate">{client.name}</span>
                  <span className="text-text-secondary-dark shrink-0 tabular-nums">
                    {client.count === 1
                      ? t("contas.aging.count_one", { amount: billMoney(client.cents) })
                      : t("contas.aging.count", { count: client.count, amount: billMoney(client.cents) })}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {numbers.old_count > 0 ? (
            <p className="text-text-primary mt-2 text-sm">
              {numbers.old_count === 1
                ? t("contas.aging.old_one")
                : t("contas.aging.old", { count: numbers.old_count })}
            </p>
          ) : null}
        </div>
      </div>
    </Card>
  );
}

function RemindersLine({ numbers, manages }: { numbers: BillNumbers; manages: boolean }) {
  const text = !numbers.reminders_on
    ? t("contas.reminders.line_off")
    : numbers.way_to_pay
      ? t("contas.reminders.line_on")
      : t("contas.reminders.line_no_way");
  return (
    <p className="text-text-secondary-dark flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <span
        aria-hidden
        className={cn("size-2 rounded-full", numbers.reminders_on && numbers.way_to_pay ? "bg-success" : "bg-warning")}
      />
      {text}
      {manages || !numbers.way_to_pay ? (
        <Link href="/financeiro/configuracao#cobranca" className="font-semibold">
          {t("contas.reminders.settings")}
        </Link>
      ) : null}
    </p>
  );
}

function Series({
  numbers,
  direction,
  operates,
}: {
  numbers: BillNumbers;
  direction: "pay" | "receive";
  operates: boolean;
}) {
  const series = numbers.series.filter((s) => s.direction === direction);
  if (series.length === 0) return null;
  const words = actsWords();
  return (
    <Card>
      <CardTitle hint={t("contas.series.hint")} aside={String(series.length)}>
        {t("contas.series.title")}
      </CardTitle>
      <ul className="flex flex-col">
        {series.map((s) => (
          <li
            key={s.id}
            className="border-grey-100 flex flex-wrap items-center justify-between gap-3 border-t py-3 first:border-t-0 first:pt-0"
          >
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-text-primary font-semibold">
                {s.counterparty ?? s.category ?? t("contas.no_name")}
              </span>
              <span className="text-text-muted text-xs">
                {s.status === "stopped"
                  ? t("contas.series.stopped", { reason: s.stopped_reason ?? "" })
                  : [
                      t("contas.series.line", { day: s.day, amount: billMoney(s.cents) }),
                      s.next_due_on ? t("contas.series.next", { day: billDay(s.next_due_on) }) : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
              </span>
            </span>
            {operates && s.status === "active" ? (
              <ActsMenu
                label={s.counterparty ?? t("contas.series.title")}
                icon={MENU}
                words={words}
                acts={[
                  {
                    key: "stop",
                    label: t("contas.series.stop"),
                    title: t("contas.series.stop_title"),
                    line: t("contas.series.stop_line"),
                    note: { label: t("contas.act.reason"), minLength: 3, maxLength: 300 },
                    run: stopSeriesAction.bind(null, s.id),
                  },
                ]}
              />
            ) : null}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Imports({ numbers, operates }: { numbers: BillNumbers; operates: boolean }) {
  if (numbers.imports.length === 0) return null;
  const words = actsWords();
  return (
    <Card>
      <CardTitle>{t("contas.imports.title")}</CardTitle>
      <ul className="flex flex-col">
        {numbers.imports.map((batch) => (
          <li
            key={batch.id}
            className="border-grey-100 flex flex-wrap items-center justify-between gap-3 border-t py-3 first:border-t-0 first:pt-0"
          >
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-text-primary font-semibold">{batch.file_name ?? t("contas.imports.file")}</span>
              <span className="text-text-muted text-xs">
                {batch.state === "reverted"
                  ? t("contas.imports.reverted", { reverted: batch.reverted, kept: batch.kept })
                  : importLine(batch)}
              </span>
            </span>
            {operates && batch.state === "done" && batch.created > 0 ? (
              <ActsMenu
                label={batch.file_name ?? t("contas.imports.file")}
                icon={MENU}
                words={words}
                acts={[
                  {
                    key: "undo",
                    label: t("contas.imports.undo"),
                    title: t("contas.imports.undo_title"),
                    line: t("contas.imports.undo_line"),
                    note: { label: t("contas.act.reason"), minLength: 3, maxLength: 300 },
                    run: undoImportAction.bind(null, batch.id),
                  },
                ]}
              />
            ) : null}
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default async function BillsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const view = (BILL_VIEWS as readonly string[]).includes(one(params.ver)) ? (one(params.ver) as BillView) : "pagar";
  const order = (BILL_ORDERS as readonly string[]).includes(one(params.ordem))
    ? (one(params.ordem) as BillOrder)
    : "vencimento";
  const searching = one(params.busca) === BILLS_SEARCH_MARK;
  const query = searching
    ? ((await cookies()).get(BILLS_SEARCH_COOKIE)?.value ?? "").trim().slice(0, BILLS_SEARCH_MAX) || null
    : null;
  const page = Math.max(1, Number.parseInt(one(params.pagina), 10) || 1);
  const saved = Math.max(0, Number.parseInt(one(params.salva), 10) || 0);
  const current: Current = { view, query, order };
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readBills(claims, { view, query, order, page, size: SIZE }).catch(() => null);
  const operates = read?.viewer.ok === true && operatesBooks(read.viewer.books) && read.viewer.books_open === true;
  const configures = read?.viewer.ok === true && configuresBooks(read.viewer.books);
  const manages = read?.viewer.ok === true && (read.viewer.role === "owner" || read.viewer.role === "admin");
  const receiving = view === "receber" || view === "cobrar";
  // The channel of the bills of marketing, read apart: a failure leaves the bills as they were.
  const ids = (read?.rows ?? []).filter((row) => row.direction === "pay").map((row) => row.id);
  const channels = new Map<string, BillChannel>(
    ids.length > 0
      ? ((await readBillChannels(claims, ids).catch(() => null))?.channels ?? []).map((one) => [one.bill, one])
      : [],
  );
  const header = (
    <PageHeader
      title={t("contas.title")}
      hint={t("contas.hint")}
      aside={
        <>
          <LiveLine words={liveWords()} />
          {operates ? (
            <>
              <ButtonLink href="/financeiro/contas/importar" variant="text" size="sm">
                {t("contas.import")}
              </ButtonLink>
              <ButtonLink
                href={`/financeiro/contas/nova?tipo=${receiving ? "receber" : "pagar"}`}
                variant="outline"
                size="sm"
              >
                {t("contas.new")}
              </ButtonLink>
            </>
          ) : null}
        </>
      }
    />
  );
  if (!read || !read.viewer.ok) {
    return (
      <>
        {header}
        <CardFailed what={t("contas.what")} />
      </>
    );
  }
  const gate = booksGate(read.viewer);
  if (gate) {
    return (
      <>
        <PageHeader title={t("contas.title")} />
        <BooksGate state={gate} viewer={read.viewer} />
        <LiveTopics topics={["financeiro"]} />
      </>
    );
  }
  if (!read.numbers) {
    return (
      <>
        {header}
        <CardFailed what={t("contas.what")} />
      </>
    );
  }
  const { rows, counts, numbers } = read;
  const today = numbers.today;
  const total = Number(rows[0]?.total ?? 0);
  const pages = Math.max(1, Math.ceil(total / SIZE));
  const words = actsWords();
  return (
    <>
      {header}
      {saved > 0 ? (
        <p role="status" className="text-text-primary text-sm font-semibold">
          {saved === 1 ? t("contas.saved_one") : t("contas.saved", { count: saved })}
        </p>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <NumberCard
          title={t("contas.number.receive")}
          value={billMoney(numbers.month.receive)}
          href={hrefOf(current, { ver: "receber", pagina: null })}
        />
        <NumberCard
          title={t("contas.number.pay")}
          value={billMoney(numbers.month.pay)}
          href={hrefOf(current, { ver: null, pagina: null })}
        />
        <NumberCard
          title={t("contas.number.late")}
          value={billMoney(numbers.month.late)}
          line={
            numbers.month.late_count === 1
              ? t("contas.number.late_one")
              : t("contas.number.late_count", { count: numbers.month.late_count })
          }
        />
        <NumberCard
          title={t("contas.number.received")}
          value={billMoney(numbers.month.received)}
          href={hrefOf(current, { ver: "pagas", pagina: null })}
        />
      </div>
      {/* On a phone the views go in one line that scrolls sideways, never several lines before the list. */}
      <nav aria-label={t("contas.views")} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 sm:flex-wrap">
        {BILL_VIEWS.map((v) => {
          const chosen = view === v;
          return (
            <Link
              key={v}
              href={hrefOf(current, { ver: v === "pagar" ? null : v, pagina: null })}
              aria-current={chosen ? "page" : undefined}
              className={cn(
                "bg-background-paper text-text-primary hover:text-text-primary inline-flex h-10 shrink-0 items-center gap-2 rounded-md border px-3 text-sm font-semibold whitespace-nowrap no-underline",
                chosen ? "border-primary" : "border-grey-200 hover:border-grey-300",
              )}
            >
              {t(`contas.view.${v}`)}
              <span className="text-text-muted tabular-nums">{counts[v]}</span>
            </Link>
          );
        })}
      </nav>
      {receiving ? <RemindersLine numbers={numbers} manages={manages} /> : null}
      {view === "cobrar" && numbers.aging.count > 0 ? <Aging numbers={numbers} /> : null}
      {/* The search takes the whole line on a phone, the order under it; side by side from sm on. */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <form action={searchBillsAction} className="flex min-w-0 flex-1 items-end gap-3">
          {view === "pagar" ? null : <input type="hidden" name="ver" value={view} />}
          <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm font-semibold">
            {t("contas.search_label")}
            <input
              type="search"
              name="busca"
              defaultValue={query ?? ""}
              maxLength={BILLS_SEARCH_MAX}
              className="border-grey-200 bg-background-paper h-11 rounded-md border px-3 text-base font-normal"
            />
          </label>
          <button type="submit" className={buttonClass("outline")}>
            <MagnifyingGlassIcon size={18} aria-hidden />
            {t("contas.search")}
          </button>
        </form>
        <nav aria-label={t("contas.order")} className="flex gap-2">
          {BILL_ORDERS.map((o) => (
            <Link
              key={o}
              href={hrefOf(current, { ordem: o === "vencimento" ? null : o, pagina: null })}
              aria-current={order === o ? "page" : undefined}
              className={cn(
                "inline-flex h-10 items-center rounded-md border px-3 text-sm font-semibold no-underline",
                order === o ? "border-primary text-text-primary" : "border-grey-200 text-text-secondary-dark",
              )}
            >
              {t(`contas.order.${o}`)}
            </Link>
          ))}
        </nav>
      </div>
      <Card className="p-0">
        {rows.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={view === "cobrar" ? <CalendarCheckIcon size={28} /> : <ReceiptIcon size={28} />}
              title={query ? t("contas.empty_search") : t(`contas.empty.${view}`)}
              line={query ? undefined : operates ? t("contas.empty_line") : t("contas.empty_line_other")}
              action={
                query ? (
                  <ButtonLink href={hrefOf(current, { busca: null })} variant="text" size="sm">
                    {t("contas.clear")}
                  </ButtonLink>
                ) : operates && (view === "pagar" || view === "receber") ? (
                  <ButtonLink href={`/financeiro/contas/nova?tipo=${view}`} variant="outline" size="sm">
                    {t("contas.new")}
                  </ButtonLink>
                ) : undefined
              }
            />
          </div>
        ) : (
          <ul className="flex flex-col">
            {rows.map((row) => {
              const standing = billStanding(row, today);
              const rest = Number(row.rest_cents);
              const line =
                row.direction === "receive"
                  ? reminderLineWords(
                      {
                        direction: row.direction,
                        status: row.status,
                        due_on: row.due_on,
                        rest,
                        off_reason: row.remind_off_reason,
                      },
                      row.steps ?? [],
                      today,
                      numbers.reminders_on,
                      row.client_name !== null,
                    )
                  : null;
              const receipt = receiptWords(row.receipt);
              const fine = Number(row.fine_cents);
              const interest = Number(row.interest_cents);
              const unsplit = Number(row.unsplit_cents);
              const channel = channels.get(row.id);
              const channelLine = channel ? billChannelLine(channel) : null;
              // A bill past its day that is still open owes its payment: the act is its own button, the menu keeps the rest.
              const owing = operates && row.status === "open" && standing.late && rest > 0;
              return (
                <li key={row.id} className="border-grey-100 flex flex-col gap-1.5 border-t px-5 py-4 first:border-t-0">
                  {/* One line per bill: what and whose on the left, its value and where it stands on the right, its menu
                      in the corner; on a phone the name is cut before the value is ever laid over it. */}
                  <div className="flex items-start gap-3">
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <Link
                        href={`/financeiro/contas/${row.id}`}
                        className="text-text-primary truncate font-semibold"
                        title={what(row)}
                      >
                        {what(row)}
                      </Link>
                      <span className="text-text-muted text-xs break-words">
                        {[
                          billDay(row.due_on),
                          row.counterparty && row.description ? row.description : null,
                          row.category_name,
                          row.client_name ? t("contas.client", { name: row.client_name }) : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-0.5 text-right">
                      <span
                        className={cn(
                          "text-text-primary-dark font-bold whitespace-nowrap tabular-nums",
                          row.status === "cancelled" || row.status === "renegotiated"
                            ? "line-through opacity-60"
                            : null,
                        )}
                      >
                        {billMoney(row.status === "open" ? rest : row.cents)}
                      </span>
                      {row.status === "open" && Number(row.paid_cents) > 0 ? (
                        <span className="text-text-muted text-xs whitespace-nowrap">
                          {t("contas.rest", { total: billMoney(row.cents) })}
                        </span>
                      ) : null}
                      <span className="text-text-secondary-dark flex items-center gap-1.5 text-xs">
                        {standing.late ? <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" /> : null}
                        {standing.text}
                      </span>
                    </div>
                    {operates ? (
                      <div className="-mr-2 shrink-0">
                        <ActsMenu
                          label={what(row)}
                          icon={MENU}
                          acts={billActs(row, configures, channels.has(row.id), owing)}
                          words={words}
                        />
                      </div>
                    ) : null}
                  </div>
                  <span className="flex flex-wrap items-center gap-1.5 empty:hidden">
                    {row.series_id ? <Chip tone="primary">{t("contas.by_one")}</Chip> : null}
                    {row.source === "import" ? <Chip>{t("contas.imported")}</Chip> : null}
                    {row.series_total && row.series_total > 1 ? (
                      <Chip>{t("contas.installment", { index: row.series_index ?? 1, total: row.series_total })}</Chip>
                    ) : null}
                    {row.case_number ? (
                      <Link href={`/casos/${row.case_id}`} className="text-xs font-semibold">
                        {t("contas.case", { number: row.case_number })}
                      </Link>
                    ) : null}
                    {receipt ? (
                      <Link href={`/financeiro/contas/${row.id}`} className="no-underline">
                        <Chip tone={row.receipt === "failed" || row.receipt === "owed" ? "warning" : "success"}>
                          {receipt}
                        </Chip>
                      </Link>
                    ) : null}
                    {row.closed_reason ? <Chip>{row.closed_reason}</Chip> : null}
                  </span>
                  {fine + interest > 0 ? (
                    <span className="text-text-muted text-xs">
                      {t(row.split_contract ? "contas.late_by_contract" : "contas.late_charges", {
                        fine: billMoney(fine),
                        interest: billMoney(interest),
                      })}
                    </span>
                  ) : null}
                  {unsplit > 0 ? (
                    <span className="text-text-muted text-xs">
                      {t("contas.late_unsplit", { amount: billMoney(unsplit) })}
                    </span>
                  ) : null}
                  {channelLine ? (
                    <span className="text-text-secondary-dark flex items-center gap-1.5 text-xs">
                      <span
                        aria-hidden
                        className={cn(
                          "size-2 shrink-0 rounded-full",
                          channelLine.waiting ? "bg-warning" : channel?.channel ? "bg-success" : "bg-primary",
                        )}
                      />
                      {channelLine.text}
                    </span>
                  ) : null}
                  {line ? (
                    <span className="text-text-secondary-dark flex items-center gap-1.5 text-xs">
                      <span
                        aria-hidden
                        className={cn(
                          "size-2 shrink-0 rounded-full",
                          line.tone === "warning"
                            ? "bg-warning"
                            : line.tone === "success"
                              ? "bg-success"
                              : line.tone === "primary"
                                ? "bg-primary"
                                : "bg-grey-500",
                        )}
                      />
                      {line.text}
                    </span>
                  ) : null}
                  {owing ? (
                    <ButtonLink
                      href={`/financeiro/contas/${row.id}?acao=pagar`}
                      variant="outline"
                      size="sm"
                      className="self-start"
                    >
                      {t(row.direction === "pay" ? "contas.act.pay" : "contas.act.receive")}
                    </ButtonLink>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      {pages > 1 ? (
        <nav aria-label={t("contas.page", { page, pages })} className="flex items-center justify-between gap-3">
          <span className="text-text-muted text-sm">{t("contas.page", { page, pages })}</span>
          <span className="flex gap-2">
            {page > 1 ? (
              <ButtonLink href={hrefOf(current, { pagina: String(page - 1) })} variant="outline" size="sm">
                {t("contas.previous")}
              </ButtonLink>
            ) : null}
            {page < pages ? (
              <ButtonLink href={hrefOf(current, { pagina: String(page + 1) })} variant="outline" size="sm">
                {t("contas.next")}
              </ButtonLink>
            ) : null}
          </span>
        </nav>
      ) : null}
      {view === "pagar" || view === "receber" ? (
        <Series numbers={numbers} direction={view === "pagar" ? "pay" : "receive"} operates={operates} />
      ) : null}
      <Imports numbers={numbers} operates={operates} />
      <LiveTopics topics={["financeiro"]} />
    </>
  );
}
