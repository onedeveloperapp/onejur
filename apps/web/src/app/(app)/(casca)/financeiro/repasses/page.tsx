// The clients' parts (FI-057 to FI-059, FI-063, FI-065), to who reads the books: the views (owed to the client, late,
// held, passed on) with how many each holds; each part with its case, the client, what the court released and when,
// what the firm kept, held and passes on, its day (in red once late), what was decided of it, and its statement of
// account (issued, being issued by OneJur, or waiting for "Emitir"). OneJur records what the firm paid and never passes
// anything on: who enters records a part passed on, a sócio decides a part held, a sócio or a lawyer records the
// judge's order of a minor's part.
import { DotsThreeVerticalIcon, HandCoinsIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  configuresBooks,
  financeiroRefusals,
  financeiroWords as t,
  money,
  operatesBooks,
  readShares,
  SHARE_VIEWS,
  type ShareRow,
  type ShareView,
} from "../../../../../domains/financeiro/index.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../../infra/session.ts";
import { ActsMenu, ConfirmButton, type ActsWords, type MenuAct } from "../../../../../ui/acts-menu.tsx";
import { ButtonLink } from "../../../../../ui/button.tsx";
import { Card } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { cn } from "../../../../../ui/cn.ts";
import { EmptyState } from "../../../../../ui/empty-state.tsx";
import { LiveLine } from "../../../../../ui/live-line.tsx";
import { liveWords } from "../../../../../ui/live-words.ts";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { BooksGate, booksGate } from "../books-gate.tsx";
import { paperIssueAction, shareHoldAction, shareMinorAction, sharePaidAction } from "./actions.ts";

export const metadata = { title: t("dinheiro.shares.title") };

const SIZE = 50;
const MENU = <DotsThreeVerticalIcon size={20} aria-hidden />;
const DAY = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
const dayOf = (iso: string) => DAY.format(new Date(`${String(iso).slice(0, 10)}T00:00:00Z`));
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

type Params = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

function hrefOf(view: ShareView, page: number | null) {
  const next = new URLSearchParams();
  if (view !== "devidas") next.set("ver", view);
  if (page && page > 1) next.set("pagina", String(page));
  const text = next.toString();
  return text ? `/financeiro/repasses?${text}` : "/financeiro/repasses";
}

function actsWords(): ActsWords {
  return {
    back: t("open.back"),
    confirm: t("dinheiro.act.confirm"),
    save: t("dinheiro.act.confirm"),
    working: t("open.saving"),
    failed: t("error.failed"),
    errors: financeiroRefusals(),
  };
}

/** What a part still owed asks, as its own button on its row: recording that the firm passed it on. */
function paidAct(row: ShareRow, can: { operates: boolean }): MenuAct | null {
  if (row.status !== "owed" || !can.operates) return null;
  return {
    key: "paid",
    label: t("dinheiro.act.paid"),
    title: t("dinheiro.act.paid_title"),
    line: t("dinheiro.act.paid_line"),
    note: { label: t("dinheiro.act.paid_day"), hint: t("dinheiro.act.paid_day_hint"), minLength: 0, maxLength: 10 },
    run: sharePaidAction.bind(null, row.id),
  };
}

/** The rest of a part's acts, in its menu. */
function shareActs(row: ShareRow, can: { operates: boolean; decides: boolean; lawyer: boolean }): MenuAct[] {
  const acts: MenuAct[] = [];
  if (row.status === "held" && can.decides) {
    acts.push({
      key: "hold",
      label: t("dinheiro.act.hold"),
      title: t("dinheiro.act.hold_title"),
      choose: {
        label: t("dinheiro.act.hold_choose"),
        value: "paid_whole",
        options: (["paid_whole", "lowered", "resent"] as const).map((v) => ({
          value: v,
          label: t(`dinheiro.hold.${v}`),
        })),
      },
      run: shareHoldAction.bind(null, row.id),
    });
  }
  if (row.status === "minor" && can.lawyer) {
    acts.push({
      key: "minor",
      label: t("dinheiro.act.minor"),
      title: t("dinheiro.act.minor_title"),
      choose: {
        label: t("dinheiro.act.minor_choose"),
        value: "released",
        options: (["released", "deposited", "accounts"] as const).map((v) => ({
          value: v,
          label: t(`dinheiro.minor.${v}`),
        })),
      },
      run: shareMinorAction.bind(null, row.id),
    });
  }
  if (
    can.operates &&
    row.paper_id &&
    (row.paper_status === "failed" || (row.paper_status === "owed" && !row.paper_requested))
  ) {
    acts.push({
      key: "paper",
      label: t("dinheiro.act.issue_statement"),
      title: t("dinheiro.act.issue_statement_title"),
      line: t("dinheiro.act.issue_line"),
      run: paperIssueAction.bind(null, row.paper_id),
    });
  }
  return acts;
}

function StatusLine({ row }: { row: ShareRow }) {
  const late = row.status === "owed" && row.due_on !== null && row.due_on < today();
  return (
    <span className="flex flex-wrap gap-1.5">
      {late ? (
        <Chip tone="error">{t("dinheiro.share.late", { day: dayOf(row.due_on!) })}</Chip>
      ) : row.status === "owed" && row.due_on ? (
        <Chip tone="warning">{t("dinheiro.share.due", { day: dayOf(row.due_on) })}</Chip>
      ) : (
        <Chip tone={row.status === "paid" || row.status === "direct" ? "success" : "info"}>
          {t(`dinheiro.share.status.${row.status}`)}
        </Chip>
      )}
      {row.paid_by_one ? <Chip tone="primary">{t("dinheiro.share.read_by_one")}</Chip> : null}
      {row.minor_order ? <Chip>{t(`dinheiro.minor.${row.minor_order}`)}</Chip> : null}
      {row.client_confirmed_at ? <Chip tone="success">{t("dinheiro.share.confirmed")}</Chip> : null}
    </span>
  );
}

function Paper({ row }: { row: ShareRow }) {
  if (!row.paper_id) return <span className="text-text-muted text-xs">{t("dinheiro.paper.none")}</span>;
  if (row.paper_status === "issued" && row.paper_code) {
    return (
      <Link href={`/verificar/${row.paper_code}`} className="text-xs font-semibold">
        {t("dinheiro.paper.see")}
      </Link>
    );
  }
  const key =
    row.paper_status === "failed"
      ? "dinheiro.paper.failed"
      : row.paper_status === "void"
        ? "dinheiro.paper.void"
        : row.paper_requested
          ? "dinheiro.paper.issuing"
          : "dinheiro.paper.held";
  return <span className="text-text-muted text-xs">{t(key)}</span>;
}

export default async function SharesPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const view = (SHARE_VIEWS as readonly string[]).includes(one(params.ver))
    ? (one(params.ver) as ShareView)
    : "devidas";
  const page = Math.max(1, Number.parseInt(one(params.pagina), 10) || 1);
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readShares(claims, { view, page, size: SIZE }).catch(() => null);
  const header = (
    <PageHeader
      title={t("dinheiro.shares.title")}
      hint={t("dinheiro.shares.hint")}
      aside={<LiveLine words={liveWords()} />}
    />
  );
  if (!read || !read.viewer.ok) {
    return (
      <>
        {header}
        <CardFailed what={t("dinheiro.shares.what")} />
      </>
    );
  }
  const gate = booksGate(read.viewer);
  if (gate) {
    return (
      <>
        <PageHeader title={t("dinheiro.shares.title")} />
        <BooksGate state={gate} viewer={read.viewer} />
        <LiveTopics topics={["financeiro"]} />
      </>
    );
  }
  const viewer = read.viewer;
  const can = {
    operates: operatesBooks(viewer.books) && viewer.books_open === true,
    decides: configuresBooks(viewer.books) && (viewer.firm_function === "socio" || viewer.role !== "member"),
    lawyer: viewer.firm_function === "socio" || viewer.firm_function === "advogado",
  };
  const { rows, counts } = read;
  const total = Number(rows[0]?.total ?? 0);
  const pages = Math.max(1, Math.ceil(total / SIZE));
  return (
    <>
      {header}
      <nav aria-label={t("dinheiro.shares.views")} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 sm:flex-wrap">
        {SHARE_VIEWS.map((v) => (
          <Link
            key={v}
            href={hrefOf(v, null)}
            aria-current={view === v ? "page" : undefined}
            className={cn(
              "bg-background-paper text-text-primary hover:text-text-primary inline-flex h-10 shrink-0 items-center gap-2 rounded-md border px-3 text-sm font-semibold whitespace-nowrap no-underline",
              view === v ? "border-primary" : "border-grey-200 hover:border-grey-300",
            )}
          >
            {t(`dinheiro.shares.view.${v}`)}
            <span className={cn("tabular-nums", v === "atrasadas" && counts[v] > 0 ? "text-error" : "text-text-muted")}>
              {counts[v]}
            </span>
          </Link>
        ))}
      </nav>
      <Card className="p-0">
        {rows.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={<HandCoinsIcon size={28} />}
              title={t(`dinheiro.shares.empty.${view}`)}
              line={t("dinheiro.shares.empty_line")}
            />
          </div>
        ) : (
          <>
            {/* On a phone each part is a block: the client and what the firm passes on at the top, where it stands, what
                the court released and what the firm kept under it, its one act as a button and the rest in the "⋯". */}
            <ul className="flex flex-col sm:hidden">
              {rows.map((row) => {
                const acts = shareActs(row, can);
                const paid = paidAct(row, can);
                const name = row.person_name ?? t("dinheiro.share.no_person");
                return (
                  <li
                    key={row.id}
                    className="border-grey-100 flex flex-col gap-1.5 border-t px-5 py-3 first:border-t-0"
                  >
                    <div className="flex items-start gap-3">
                      <span className="text-text-primary min-w-0 flex-1 font-semibold break-words">
                        {name}
                        {row.minor ? ` · ${t("dinheiro.share.minor")}` : ""}
                      </span>
                      <span className="flex shrink-0 flex-col items-end">
                        <span className="text-text-muted text-xs">{t("dinheiro.shares.col_payable")}</span>
                        <span className="text-text-primary-dark font-bold whitespace-nowrap tabular-nums">
                          {money(row.payable_cents)}
                        </span>
                      </span>
                      {acts.length > 0 ? (
                        <span className="-mr-2 shrink-0">
                          <ActsMenu label={name} icon={MENU} acts={acts} words={actsWords()} />
                        </span>
                      ) : null}
                    </div>
                    <Link href={`/casos/${row.case_id}`} className="self-start text-xs font-semibold">
                      {t("entries.case", { number: row.case_number })}
                    </Link>
                    <StatusLine row={row} />
                    <span className="text-text-muted text-xs">
                      {[
                        `${t("dinheiro.shares.col_release")}: ${money(row.received_cents)}`,
                        t(`dinheiro.path.${row.path}`),
                        dayOf(row.received_on),
                        `${t("dinheiro.shares.col_kept")}: ${money(Number(row.fees_cents) + Number(row.costs_cents))}`,
                        Number(row.held_cents) > 0 ? t("dinheiro.share.held", { value: money(row.held_cents) }) : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                    <span className="flex items-center gap-2 text-xs">
                      <span className="text-text-muted">{t("dinheiro.shares.col_statement")}:</span>
                      <Paper row={row} />
                    </span>
                    {paid ? <ConfirmButton act={paid} words={actsWords()} className="self-start" /> : null}
                  </li>
                );
              })}
            </ul>
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[48rem] text-left text-sm">
                <thead className="text-text-muted border-grey-100 border-b text-xs">
                  <tr>
                    <th scope="col" className="px-5 py-3 font-semibold">
                      {t("dinheiro.shares.col_client")}
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      {t("dinheiro.shares.col_release")}
                    </th>
                    <th scope="col" className="px-3 py-3 text-right font-semibold">
                      {t("dinheiro.shares.col_kept")}
                    </th>
                    <th scope="col" className="px-3 py-3 text-right font-semibold">
                      {t("dinheiro.shares.col_payable")}
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      {t("dinheiro.shares.col_statement")}
                    </th>
                    <th scope="col" className="w-12 px-3 py-3">
                      <span className="sr-only">{t("dinheiro.shares.col_acts")}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const acts = shareActs(row, can);
                    const paid = paidAct(row, can);
                    return (
                      <tr key={row.id} className="border-grey-100 border-t align-top first:border-t-0">
                        <td className="px-5 py-3">
                          <div className="flex flex-col gap-1">
                            <span className="text-text-primary font-semibold">
                              {row.person_name ?? t("dinheiro.share.no_person")}
                              {row.minor ? ` · ${t("dinheiro.share.minor")}` : ""}
                            </span>
                            <Link href={`/casos/${row.case_id}`} className="text-xs font-semibold">
                              {t("entries.case", { number: row.case_number })}
                            </Link>
                            <StatusLine row={row} />
                            {paid ? <ConfirmButton act={paid} words={actsWords()} className="self-start" /> : null}
                          </div>
                        </td>
                        <td className="text-text-secondary-dark px-3 py-3">
                          <div className="flex flex-col gap-0.5">
                            <span className="tabular-nums">{money(row.received_cents)}</span>
                            <span className="text-text-muted text-xs">
                              {t(`dinheiro.path.${row.path}`)} · {dayOf(row.received_on)}
                            </span>
                          </div>
                        </td>
                        <td className="text-text-secondary-dark px-3 py-3 text-right tabular-nums">
                          <div className="flex flex-col gap-0.5">
                            <span>{money(Number(row.fees_cents) + Number(row.costs_cents))}</span>
                            {Number(row.held_cents) > 0 ? (
                              <span className="text-text-muted text-xs">
                                {t("dinheiro.share.held", { value: money(row.held_cents) })}
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="text-text-primary-dark px-3 py-3 text-right font-bold tabular-nums">
                          {money(row.payable_cents)}
                        </td>
                        <td className="px-3 py-3">
                          <Paper row={row} />
                        </td>
                        <td className="px-3 py-2">
                          {acts.length > 0 ? (
                            <ActsMenu
                              label={row.person_name ?? t("dinheiro.share.no_person")}
                              icon={MENU}
                              acts={acts}
                              words={actsWords()}
                            />
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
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
              <ButtonLink href={hrefOf(view, page - 1)} variant="outline" size="sm">
                {t("entries.previous")}
              </ButtonLink>
            ) : null}
            {page < pages ? (
              <ButtonLink href={hrefOf(view, page + 1)} variant="outline" size="sm">
                {t("entries.next")}
              </ButtonLink>
            ) : null}
          </span>
        </nav>
      ) : null}
      <p className="text-text-muted text-sm">{t("dinheiro.money_line")}</p>
      <LiveTopics topics={["financeiro"]} />
    </>
  );
}
