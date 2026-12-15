// The firm's people (parity CA-092; docs/PLANO.md 4.6: a table on the server): four cards of the funnel, each with its
// share of the total and opening the list it counts, over the list they filter; a search by name, CPF or phone that
// never goes in the address; a page at a time. Each person shows their initials in the colour of their stage, the
// CPF by its middle, and whether a client is active or a former one. People come in as OneJur opens their cases.
import { AddressBookIcon, MagnifyingGlassIcon } from "@phosphor-icons/react/ssr";
import { cookies } from "next/headers";
import Link from "next/link";
import {
  FUNNEL_STAGES,
  PEOPLE_VIEWS,
  casesCpfMiddle as cpfMiddle,
  casesPhone as phone,
  casesWords as t,
  readPeople,
  type PeopleView,
  type PersonRow,
} from "../../../../domains/casos/index.ts";
import { clientOverdueWords } from "../../../../domains/financeiro/index.ts";
import { LiveTopics } from "../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../infra/session.ts";
import { initials } from "../../../../ui/avatar.tsx";
import { ButtonLink, buttonClass } from "../../../../ui/button.tsx";
import { Card } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { cn } from "../../../../ui/cn.ts";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { LiveLine } from "../../../../ui/live-line.tsx";
import { liveWords } from "../../../../ui/live-words.ts";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { DOT, TINT } from "../../../../ui/tone.ts";
import { say } from "../../../../ui/words.ts";
import { searchPeopleAction } from "./actions.ts";
import { PEOPLE_SEARCH_COOKIE, PEOPLE_SEARCH_MARK, PEOPLE_SEARCH_MAX } from "./search.ts";
import { STAGE_TONE } from "./stage.ts";

export const metadata = { title: say("frame.menu.pessoas") };

const SIZE = 25;

type Params = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

function hrefOf(current: { view: PeopleView; query: string | null }, change: Record<string, string | null>) {
  const next = new URLSearchParams();
  const merged: Record<string, string | null> = {
    ver: current.view === "todos" ? null : current.view,
    busca: current.query ? PEOPLE_SEARCH_MARK : null,
    ...change,
  };
  for (const [key, value] of Object.entries(merged)) if (value) next.set(key, value);
  const text = next.toString();
  return text ? `/pessoas?${text}` : "/pessoas";
}

function share(part: number, total: number): string {
  if (total === 0) return "0%";
  return `${Math.round((part / total) * 100)}%`;
}

function standing(row: PersonRow): string | null {
  // A client the books say owes a bill past its day is in default (FI-082), whatever their cases say; never the value.
  if (row.overdue) return clientOverdueWords(null).chip;
  if (row.funnel_stage !== "client") return null;
  return row.open_cases > 0 ? t("people.state.active") : t("people.state.former");
}

export default async function PeoplePage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const view = (PEOPLE_VIEWS as readonly string[]).includes(one(params.ver))
    ? (one(params.ver) as PeopleView)
    : "todos";
  const searching = one(params.busca) === PEOPLE_SEARCH_MARK;
  const query = searching
    ? ((await cookies()).get(PEOPLE_SEARCH_COOKIE)?.value ?? "").trim().slice(0, PEOPLE_SEARCH_MAX) || null
    : null;
  const page = Math.max(1, Number.parseInt(one(params.pagina), 10) || 1);
  const current = { view, query };

  const newPerson = (
    <ButtonLink href="/pessoas/nova" variant="outline" size="sm">
      {t("people.new")}
    </ButtonLink>
  );
  const header = (
    <PageHeader
      title={t("people.title")}
      hint={t("people.hint")}
      aside={
        <>
          <LiveLine words={liveWords()} />
          {newPerson}
        </>
      }
    />
  );
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readPeople(claims, { view, query, page, size: SIZE }).catch(() => null);
  if (!read || !read.viewer.ok) {
    return (
      <>
        {header}
        <CardFailed what={t("people.what")} />
      </>
    );
  }
  const { rows, counts } = read;
  const total = Number(rows[0]?.total ?? 0);
  const pages = Math.max(1, Math.ceil(total / SIZE));
  const narrowed = view !== "todos";

  if (counts.todos === 0) {
    return (
      <>
        {header}
        <Card>
          <EmptyState
            icon={<AddressBookIcon size={32} />}
            title={t("people.empty_title")}
            line={t("people.empty_line")}
          />
        </Card>
        <LiveTopics topics={["pessoas"]} />
      </>
    );
  }

  return (
    <>
      {header}
      <nav aria-label={t("people.views")} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {FUNNEL_STAGES.map((stage) => {
          const chosen = view === stage;
          return (
            <Link
              key={stage}
              href={hrefOf(current, { ver: chosen ? null : stage, pagina: null })}
              aria-current={chosen ? "page" : undefined}
              className={cn(
                "bg-background-paper text-text-primary hover:text-text-primary flex flex-col gap-2 rounded-xl border p-4 no-underline",
                chosen ? "border-primary" : "border-grey-100 hover:border-grey-300",
              )}
            >
              <span className="flex items-center gap-2 text-sm font-bold">
                <span aria-hidden className={cn("size-2.5 shrink-0 rounded-full", DOT[STAGE_TONE[stage]])} />
                {t(`people.view.${stage}`)}
              </span>
              <span className="text-text-primary-dark text-3xl font-extrabold tabular-nums">{counts[stage]}</span>
              <span aria-hidden className="bg-grey-50 h-1.5 overflow-hidden rounded-full">
                <span
                  className={cn("block h-full rounded-full", DOT[STAGE_TONE[stage]])}
                  style={{ width: share(counts[stage], counts.todos) }}
                />
              </span>
              <span className="text-text-muted text-xs">
                {t("people.share", { share: share(counts[stage], counts.todos) })}
              </span>
            </Link>
          );
        })}
      </nav>
      <form action={searchPeopleAction} className="flex flex-wrap items-end gap-3">
        {view === "todos" ? null : <input type="hidden" name="ver" value={view} />}
        <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm font-semibold">
          {t("people.search")}
          <input
            type="search"
            name="busca"
            defaultValue={query ?? ""}
            maxLength={PEOPLE_SEARCH_MAX}
            className="border-grey-200 bg-background-paper h-11 rounded-md border px-3 text-base font-normal"
          />
        </label>
        <button type="submit" className={buttonClass("outline")}>
          <MagnifyingGlassIcon size={18} aria-hidden />
          {t("people.search_go")}
        </button>
      </form>
      <Card className="p-0">
        {rows.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={<AddressBookIcon size={28} />}
              title={query ? t("people.empty_search") : t("people.empty_view")}
              action={
                query ? (
                  <ButtonLink href={hrefOf(current, { busca: null })} variant="text" size="sm">
                    {t("cases.clear_search")}
                  </ButtonLink>
                ) : narrowed ? (
                  <ButtonLink href={hrefOf(current, { ver: null })} variant="text" size="sm">
                    {t("people.view.todos")}
                  </ButtonLink>
                ) : undefined
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[44rem] text-left text-sm">
              <thead className="text-text-muted border-grey-100 border-b text-xs">
                <tr>
                  <th scope="col" className="px-5 py-3 font-semibold">
                    {t("people.col.person")}
                  </th>
                  <th scope="col" className="px-3 py-3 font-semibold">
                    {t("people.col.cpf")}
                  </th>
                  <th scope="col" className="px-3 py-3 font-semibold">
                    {t("people.col.phone")}
                  </th>
                  <th scope="col" className="px-3 py-3 font-semibold">
                    {t("people.col.stage")}
                  </th>
                  <th scope="col" className="px-5 py-3 font-semibold">
                    {t("people.col.cases")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const state = standing(row);
                  return (
                    <tr key={row.id} className="border-grey-100 hover:bg-grey-25 border-t first:border-t-0">
                      <td className="px-5 py-3">
                        <Link
                          href={`/pessoas/${row.id}`}
                          className="text-text-primary flex items-center gap-3 font-semibold"
                        >
                          <span
                            aria-hidden
                            className={cn(
                              "text-text-primary inline-flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                              TINT[STAGE_TONE[row.funnel_stage]],
                            )}
                          >
                            {initials(row.full_name)}
                          </span>
                          {row.full_name}
                        </Link>
                      </td>
                      <td className="text-text-secondary-dark px-3 py-3 whitespace-nowrap tabular-nums">
                        {row.cpf ? cpfMiddle(row.cpf) : ""}
                      </td>
                      <td className="text-text-secondary-dark px-3 py-3 whitespace-nowrap tabular-nums">
                        {row.phone ? phone(row.phone) : ""}
                      </td>
                      <td className="px-3 py-3">
                        <span className="flex flex-wrap items-center gap-2">
                          <Chip tone={STAGE_TONE[row.funnel_stage]}>{t(`people.stage.${row.funnel_stage}`)}</Chip>
                          {state && row.overdue ? (
                            <Chip tone="warning">{state}</Chip>
                          ) : state ? (
                            <span className="text-text-muted text-xs">{state}</span>
                          ) : null}
                        </span>
                      </td>
                      <td className="text-text-secondary-dark px-5 py-3">
                        {row.open_cases + row.closed_cases === 0
                          ? t("people.cases_none")
                          : t("people.cases", { open: row.open_cases, closed: row.closed_cases })}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {pages > 1 ? (
        <nav className="flex items-center justify-between gap-3 text-sm">
          {page > 1 ? (
            <ButtonLink href={hrefOf(current, { pagina: String(page - 1) })} variant="text" size="sm">
              {t("cases.previous")}
            </ButtonLink>
          ) : (
            <span />
          )}
          <span className="text-text-muted">{t("cases.page", { page, pages })}</span>
          {page < pages ? (
            <ButtonLink href={hrefOf(current, { pagina: String(page + 1) })} variant="text" size="sm">
              {t("cases.next")}
            </ButtonLink>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
      <LiveTopics topics={["pessoas", "casos"]} />
    </>
  );
}
