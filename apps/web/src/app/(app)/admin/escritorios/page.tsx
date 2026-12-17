// The operator's list of firms (parity OP-005): the tiles count what each filter lists, from the same flags the rows
// carry, and the filter and the page live in the address, so a tile opens the list it counts; what is searched (a name,
// an e-mail) travels in the request and a short cookie of this console, never in the address (search.ts). Each row
// opens the firm's dossier. The account of a firm, never its content (D43).
import { MagnifyingGlassIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  FIRM_FILTERS,
  operatorWords as t,
  readFirms,
  type FirmFilter,
  type FirmRow,
} from "../../../../domains/operador/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { ButtonLink, buttonClass } from "../../../../ui/button.tsx";
import { Card } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { cn } from "../../../../ui/cn.ts";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { NumberCard } from "../../../../ui/number-card.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { searchConsoleAction } from "../search-action.ts";
import { CONSOLE_SEARCH_MARK, CONSOLE_SEARCH_MAX, consoleSearch } from "../search.ts";
import { LOCALE } from "@onejur/content";

export const metadata = { title: t("console.firms") };

const DAY = new Intl.DateTimeFormat(LOCALE, {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

type Search = { filtro?: string; busca?: string; pagina?: string };

function address(filter: FirmFilter, search: string, page = 1): string {
  const query = new URLSearchParams();
  if (filter !== "all") query.set("filtro", filter);
  if (search) query.set("busca", CONSOLE_SEARCH_MARK);
  if (page > 1) query.set("pagina", String(page));
  const text = query.toString();
  return text ? `/admin/escritorios?${text}` : "/admin/escritorios";
}

const MONEY = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "BRL" });
const reais = (cents: number) => MONEY.format(cents / 100);
/** A day the database wrote with no hour, at noon so no time zone moves it. */
const date = (iso: string) => DAY.format(new Date(`${iso.slice(0, 10)}T12:00:00Z`));

/** The plan, what it costs, the time that matters and what the firm paid (parity OP-005). */
function moneyLine(firm: FirmRow): string {
  const paying = firm.value_cents !== null && firm.cycle !== null;
  return [
    firm.plan_name,
    paying ? t(`firms.price.${firm.cycle!}`, { value: reais(firm.value_cents!) }) : null,
    paying && firm.cancel_at
      ? t("firms.ending", { day: date(firm.cancel_at) })
      : paying && firm.paid_through
        ? t("firms.renews", { day: date(firm.paid_through) })
        : firm.valid_until
          ? t("firms.courtesy_until", { day: DAY.format(new Date(firm.valid_until)) })
          : null,
    firm.received_cents > 0 ? t("firms.received", { value: reais(firm.received_cents) }) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function Row({ firm }: { firm: FirmRow }) {
  const money = moneyLine(firm);
  return (
    <li className="border-grey-100 border-t first:border-t-0">
      <Link
        href={`/admin/escritorios/${firm.id}`}
        className="hover:bg-grey-25 text-text-primary hover:text-text-primary -mx-2 flex flex-col gap-1 rounded-md px-2 py-3 no-underline"
      >
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{firm.name}</span>
          {firm.source ? <Chip>{t(`source.${firm.source}`)}</Chip> : null}
          {firm.suspended ? <Chip tone="error">{t("firms.suspended")}</Chip> : null}
          {firm.past_due ? <Chip tone="error">{t("firms.past_due")}</Chip> : null}
          {firm.test ? <Chip tone="info">{t("firms.test")}</Chip> : null}
          {firm.stand_ins ? <Chip tone="neutral">{t("firms.stand_ins")}</Chip> : null}
          {firm.idle ? <Chip tone="warning">{t("firms.idle")}</Chip> : null}
        </span>
        <span className="text-text-secondary-dark text-sm">
          {firm.owner_name || firm.owner_email
            ? t("firms.owner", { name: [firm.owner_name, firm.owner_email].filter(Boolean).join(" · ") })
            : t("firms.no_owner")}
        </span>
        {money ? <span className="text-text-secondary-dark text-sm">{money}</span> : null}
        <span className="text-text-muted text-sm">
          {[
            firm.people === 1 ? t("firms.people_one") : t("firms.people", { count: firm.people }),
            t("firms.lawyers", { count: firm.lawyers }),
            firm.open_invitations === 1
              ? t("firms.invitations_one")
              : t("firms.invitations", { count: firm.open_invitations }),
            firm.last_sign_in_at
              ? t("firms.last", { day: DAY.format(new Date(firm.last_sign_in_at)) })
              : t("firms.never"),
          ].join(" · ")}
        </span>
      </Link>
    </li>
  );
}

export default async function AdminFirms({ searchParams }: { searchParams: Promise<Search> }) {
  const query = await searchParams;
  const filter = (FIRM_FILTERS as readonly string[]).includes(query.filtro ?? "")
    ? (query.filtro as FirmFilter)
    : "all";
  const search = await consoleSearch("escritorios", query.busca);
  const page = Math.max(1, Number.parseInt(query.pagina ?? "1", 10) || 1);
  const claims = await currentClaims();
  const read = claims ? await readFirms(claims, { filter, search, page }).catch(() => null) : null;
  const header = <PageHeader title={t("console.firms")} hint={t("firms.hint")} />;
  if (!read) {
    return (
      <>
        {header}
        <CardFailed title={t("console.firms")} what={t("firms.what")} />
      </>
    );
  }
  const { firms } = read;
  const pages = Math.max(1, Math.ceil(firms.matching / firms.size));
  return (
    <>
      {header}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {FIRM_FILTERS.map((key) => (
          <NumberCard
            key={key}
            title={t(`firms.filter.${key}`)}
            value={firms.totals[key]}
            href={address(key, search)}
            className={cn(key === filter && "border-primary")}
          />
        ))}
      </div>
      <Card>
        <form action={searchConsoleAction} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="console" value="escritorios" />
          {filter !== "all" ? <input type="hidden" name="filtro" value={filter} /> : null}
          <label className="flex min-w-60 flex-1 flex-col gap-1.5">
            <span className="text-text-primary text-sm font-semibold">{t("firms.search")}</span>
            <input
              name="busca"
              type="search"
              defaultValue={search}
              maxLength={CONSOLE_SEARCH_MAX}
              autoComplete="off"
              className="bg-background-paper text-text-primary border-grey-200 h-11 rounded-md border px-3 text-base"
            />
          </label>
          <button type="submit" className={buttonClass("primary", "md", "gap-2")}>
            <MagnifyingGlassIcon size={18} aria-hidden />
            {t("firms.search_go")}
          </button>
          {search ? (
            <ButtonLink href={address(filter, "")} variant="text">
              {t("firms.clear")}
            </ButtonLink>
          ) : null}
        </form>
        {firms.totals.all === 0 && !search ? (
          <EmptyState
            illustration="fila"
            title={t("firms.empty")}
            line={t("firms.empty_line")}
            action={
              <ButtonLink href="/admin/convites" variant="outline" size="sm">
                {t("console.invitations")}
              </ButtonLink>
            }
          />
        ) : firms.rows.length === 0 ? (
          <EmptyState
            illustration="fila"
            title={search ? t("firms.none_matching") : t("firms.none_in_view")}
            action={
              search ? (
                <ButtonLink href={address(filter, "")} variant="outline" size="sm">
                  {t("firms.clear")}
                </ButtonLink>
              ) : (
                <ButtonLink href={address("all", "")} variant="outline" size="sm">
                  {t("firms.show_all")}
                </ButtonLink>
              )
            }
          />
        ) : (
          <>
            <p className="text-text-muted text-sm">
              {firms.matching === 1 ? t("firms.matching_one") : t("firms.matching", { count: firms.matching })}
            </p>
            <ul className="flex flex-col">
              {firms.rows.map((firm) => (
                <Row key={firm.id} firm={firm} />
              ))}
            </ul>
            {pages > 1 ? (
              <div className="flex items-center justify-between gap-3">
                {page > 1 ? (
                  <ButtonLink href={address(filter, search, page - 1)} variant="outline" size="sm">
                    {t("firms.prev")}
                  </ButtonLink>
                ) : (
                  <span />
                )}
                <span className="text-text-muted text-sm">{t("firms.page", { page, pages })}</span>
                {page < pages ? (
                  <ButtonLink href={address(filter, search, page + 1)} variant="outline" size="sm">
                    {t("firms.next")}
                  </ButtonLink>
                ) : (
                  <span />
                )}
              </div>
            ) : null}
          </>
        )}
      </Card>
    </>
  );
}
