// The firm's people (parity CA-092; docs/PLANO.md 4.6: a table on the server): four cards of the funnel, each with its
// share of everybody in a ring beside its x/y (MK-021) and opening the list it counts, over the list they filter; a search by name, CPF or phone that
// never goes in the address; a page at a time (a page past the last one shows the last one). Each person shows their
// initials in the colour of their stage, the CPF by its middle, and one chip that says where they stand (a client says
// whether active, former or in default); on a phone each person is a block, nothing cut off. Beside the search, the
// list's other views in one menu (parity MK-021, MK-A11), each with how many it holds, in two groups whose titles are
// no choice of their own and each view named in full. After the list, who the firm serves in eight tiles, in one of its
// areas or in all (numbers.tsx). People come in as OneJur opens their cases: "Nova pessoa" is the exception, offered in
// the empty state while there is nobody.
import { CaretDownIcon, ListBulletsIcon, MagnifyingGlassIcon } from "@phosphor-icons/react/ssr";
import { cookies } from "next/headers";
import Link from "next/link";
import {
  FUNNEL_STAGES,
  PEOPLE_MENU,
  PEOPLE_VIEWS,
  casesCpfMiddle as cpfMiddle,
  casesPhone as phone,
  casesWords as t,
  readPeople,
  type PeopleCounts,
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
import { MenuButton } from "../../../../ui/menu-button.tsx";
import { liveWords } from "../../../../ui/live-words.ts";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { Ring } from "../../../../ui/ring.tsx";
import { DOT, TINT, type Tone } from "../../../../ui/tone.ts";
import { say } from "../../../../ui/words.ts";
import { searchPeopleAction } from "./actions.ts";
import { NUMBERS_ANCHOR, PeopleNumbersCard } from "./numbers.tsx";
import { PEOPLE_SEARCH_COOKIE, PEOPLE_SEARCH_MARK, PEOPLE_SEARCH_MAX } from "./search.ts";
import { STAGE_TONE } from "./stage.ts";

export const metadata = { title: say("frame.menu.pessoas") };

const SIZE = 25;

type Params = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

/** An area's id, as the address may carry it: anything else reads as every area. */
const AREA = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

type Current = { view: PeopleView; query: string | null; area: string | null };

function hrefOf(current: Current, change: Record<string, string | null>) {
  const next = new URLSearchParams();
  const merged: Record<string, string | null> = {
    ver: current.view === "todos" ? null : current.view,
    busca: current.query ? PEOPLE_SEARCH_MARK : null,
    area: current.area,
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

/** Where the person stands, in one chip: a client says whether active or former, the others their stage. */
function standing(row: PersonRow): { word: string; tone: Tone } {
  if (row.funnel_stage !== "client")
    return { word: t(`people.stage.${row.funnel_stage}`), tone: STAGE_TONE[row.funnel_stage] };
  // A client the books say owes a bill past its day is in default (FI-082), whatever their cases say; never the value.
  if (row.overdue) return { word: clientOverdueWords(null).chip, tone: "warning" };
  return row.open_cases > 0
    ? { word: t("people.state.active"), tone: STAGE_TONE.client }
    : { word: t("people.state.former"), tone: "neutral" };
}

function Standing({ row }: { row: PersonRow }) {
  const state = standing(row);
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Chip tone={state.tone}>{state.word}</Chip>
      {row.overdue && row.funnel_stage !== "client" ? (
        <Chip tone="warning">{clientOverdueWords(null).chip}</Chip>
      ) : null}
    </span>
  );
}

/** The person's cases: those in course, and the ended ones only when there are. */
function casesOf(row: PersonRow): string {
  const parts = [
    row.open_cases === 1
      ? t("people.cases_open_one")
      : row.open_cases > 1
        ? t("people.cases_open", { count: row.open_cases })
        : null,
    row.closed_cases === 1
      ? t("people.cases_closed_one")
      : row.closed_cases > 1
        ? t("people.cases_closed", { count: row.closed_cases })
        : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : t("people.cases_none");
}

const MENU_ITEM =
  "text-text-primary hover:bg-grey-25 hover:text-text-primary flex items-center justify-between gap-3 rounded-md px-3 py-2 text-sm no-underline";

/**
 * The list's other views (MK-021, MK-A11): a group's title is only a title, and a view is named in full and says how
 * many it holds; the one in force is marked and named on the button. Who is in default is offered only once the books
 * are open.
 */
function ViewsMenu({ current, counts }: { current: Current; counts: PeopleCounts }) {
  const inMenu = ([...PEOPLE_MENU.people, ...PEOPLE_MENU.clients] as readonly PeopleView[]).includes(current.view);
  return (
    <MenuButton
      trigger={
        <>
          <ListBulletsIcon size={18} aria-hidden />
          {inMenu && current.view !== "todos" ? t(`people.view.${current.view}`) : t("people.views_menu")}
          <CaretDownIcon size={14} aria-hidden />
        </>
      }
      buttonClassName="border-grey-200 bg-background-paper text-text-primary hover:bg-grey-25 h-11 gap-2 rounded-md border px-3 text-sm font-semibold"
      panelClassName="divide-grey-100 right-0 mt-1 w-64 divide-y p-1.5"
    >
      {(Object.keys(PEOPLE_MENU) as (keyof typeof PEOPLE_MENU)[]).map((group) => (
        <div
          key={group}
          role="group"
          aria-label={t(`people.views_group.${group}`)}
          className="flex flex-col py-1 first:pt-0 last:pb-0"
        >
          <span aria-hidden className="text-text-muted px-3 pt-1 pb-0.5 text-xs font-semibold">
            {t(`people.views_group.${group}`)}
          </span>
          {PEOPLE_MENU[group].map((v) => {
            const count = counts[v];
            if (count === null) return null;
            const chosen = current.view === v;
            return (
              <Link
                key={v}
                href={hrefOf(current, { ver: v === "todos" ? null : v, pagina: null })}
                aria-current={chosen ? "page" : undefined}
                className={cn(MENU_ITEM, chosen && "bg-primary-tint font-semibold")}
              >
                <span className="min-w-0">{t(`people.view.${v}`)}</span>
                <span className="text-text-muted tabular-nums">{count}</span>
              </Link>
            );
          })}
        </div>
      ))}
    </MenuButton>
  );
}

function Initials({ row }: { row: PersonRow }) {
  return (
    <span
      aria-hidden
      className={cn(
        "text-text-primary inline-flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-bold",
        TINT[STAGE_TONE[row.funnel_stage]],
      )}
    >
      {initials(row.full_name)}
    </span>
  );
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
  const area = AREA.test(one(params.area)) ? one(params.area) : null;
  const current: Current = { view, query, area };

  const newPerson = (
    <ButtonLink href="/pessoas/nova" variant="outline" size="sm">
      {t("people.new")}
    </ButtonLink>
  );
  const headerWith = (withNew: boolean) => (
    <PageHeader
      title={t("people.title")}
      hint={t("people.hint")}
      aside={
        <>
          <LiveLine words={liveWords()} />
          {withNew ? newPerson : null}
        </>
      }
    />
  );
  const header = headerWith(true);
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readPeople(claims, { view, query, page, size: SIZE, numbers: { area } }).catch(() => null);
  if (!read || !read.viewer.ok) {
    return (
      <>
        {header}
        <CardFailed what={t("people.what")} />
      </>
    );
  }
  const { rows, counts, numbers } = read;
  const total = Number(rows[0]?.total ?? 0);
  const pages = Math.max(1, Math.ceil(total / SIZE));
  // The database gives the last page for one past it; the page says the page it shows.
  const shown = Math.min(page, pages);
  const narrowed = view !== "todos";

  if (counts.todos === 0) {
    return (
      <>
        {headerWith(false)}
        <Card>
          <EmptyState
            illustration="equipe"
            title={t("people.empty_title")}
            line={t("people.empty_line")}
            action={newPerson}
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
              <span className="flex items-center justify-between gap-3">
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="text-text-primary-dark text-3xl font-extrabold tabular-nums">{counts[stage]}</span>
                  <span className="text-text-muted text-xs">
                    {counts.todos === 1 ? t("people.of_one") : t("people.of", { count: counts.todos })}
                  </span>
                </span>
                <Ring
                  part={counts[stage]}
                  whole={counts.todos}
                  tone={STAGE_TONE[stage]}
                  label={t("people.share", { share: share(counts[stage], counts.todos) })}
                />
              </span>
            </Link>
          );
        })}
      </nav>
      <div className="flex flex-wrap items-end gap-3">
        {/* At least 16rem, so on a phone the field keeps the row and "Visões" goes under it. */}
        <form action={searchPeopleAction} className="flex min-w-64 flex-1 flex-wrap items-end gap-3">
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
        <ViewsMenu current={current} counts={counts} />
      </div>
      <Card className="p-0">
        {rows.length === 0 ? (
          <div className="p-5">
            <EmptyState
              illustration="equipe"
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
          <>
            {/* On a phone each person is a block: the name, then where they stand, the WhatsApp and the cases. */}
            <ul className="flex flex-col md:hidden">
              {rows.map((row) => (
                <li key={row.id} className="border-grey-100 flex flex-col gap-2 border-t px-5 py-4 first:border-t-0">
                  <Link href={`/pessoas/${row.id}`} className="text-text-primary flex items-center gap-3 font-semibold">
                    <Initials row={row} />
                    {row.full_name}
                  </Link>
                  <Standing row={row} />
                  <span className="text-text-secondary-dark text-xs">
                    {[row.phone ? phone(row.phone) : null, casesOf(row)].filter(Boolean).join(" · ")}
                  </span>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto md:block">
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
                    return (
                      <tr key={row.id} className="border-grey-100 hover:bg-grey-25 border-t first:border-t-0">
                        <td className="px-5 py-3">
                          <Link
                            href={`/pessoas/${row.id}`}
                            className="text-text-primary flex items-center gap-3 font-semibold"
                          >
                            <Initials row={row} />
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
                          <Standing row={row} />
                        </td>
                        <td className="text-text-secondary-dark px-5 py-3">{casesOf(row)}</td>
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
        <nav className="flex items-center justify-between gap-3 text-sm">
          {shown > 1 ? (
            <ButtonLink href={hrefOf(current, { pagina: String(shown - 1) })} variant="text" size="sm">
              {t("cases.previous")}
            </ButtonLink>
          ) : (
            <span />
          )}
          <span className="text-text-muted">{t("cases.page", { page: shown, pages })}</span>
          {shown < pages ? (
            <ButtonLink href={hrefOf(current, { pagina: String(shown + 1) })} variant="text" size="sm">
              {t("cases.next")}
            </ButtonLink>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
      {numbers ? (
        <PeopleNumbersCard
          numbers={numbers}
          areaHref={(id) => `${hrefOf(current, { area: id, pagina: null })}#${NUMBERS_ANCHOR}`}
          viewHref={(v) => hrefOf(current, { ver: v, busca: null, pagina: null, area: null })}
        />
      ) : null}
      <LiveTopics topics={["pessoas", "casos"]} />
    </>
  );
}
