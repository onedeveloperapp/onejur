// The firm's cases (parity CA-017, CA-081, CA-083; docs/PLANO.md 4.6: a table on the server): the views by whom each
// case is with, each with its count from the same filters as its list (a view with no case is not offered, the one
// open always), the area (only what the firm has), a search by name, CPF or number that, in the default view, looks
// at the ended cases too, and a page at a time (a page past the last one shows the last one). Each row says with whom
// the case is and why, and its step with since when, as the case's own top says it; on a phone each row is a block,
// nothing cut off. OneJur opens the cases: opening one by hand and bringing a portfolio are the exceptions, in "Mais
// ações", and only where they can be done (an area to open in; who may bring a portfolio). A firm with no area reads
// that the areas come first, with the way to say them. A number of the control of the cases (/controladoria, TR-054)
// opens it with its cut (`?corte=`), said in a chip that takes it away, so the list is of the size the number said; a
// test case says "Teste" (TR-055).
import { BriefcaseIcon, DotsThreeIcon, MagnifyingGlassIcon } from "@phosphor-icons/react/ssr";
import { cookies } from "next/headers";
import Link from "next/link";
import { CASE_STEPS, type CaseStep } from "@onejur/rules/caso";
import { formatCnj } from "@onejur/rules/cnj";
import {
  CASE_MONTH,
  CASE_TAB_VIEWS,
  CASE_VIEWS,
  casesDay as day,
  casesHas,
  casesWords as t,
  readCases,
  type CaseRow,
  type CasosKey,
  type CaseView,
} from "../../../../domains/casos/index.ts";
import { cutLabel, cutOf, cutParam, gestaoSay, gestaoWords } from "../../../../domains/gestao/index.ts";
import { readHomeCases } from "../../../../domains/trabalho/index.ts";
import { LiveTopics } from "../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../infra/session.ts";
import { ActsMenu, type MenuLink } from "../../../../ui/acts-menu.tsx";
import { ButtonLink, buttonClass } from "../../../../ui/button.tsx";
import { Card } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { cn } from "../../../../ui/cn.ts";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { LiveLine } from "../../../../ui/live-line.tsx";
import { NumberCard } from "../../../../ui/number-card.tsx";
import { liveWords } from "../../../../ui/live-words.ts";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { ProgressBar } from "../../../../ui/progress-steps.tsx";
import type { Tone } from "../../../../ui/tone.ts";
import { renderedNow } from "../../../../ui/time.ts";
import { say } from "../../../../ui/words.ts";
import { searchCasesAction } from "./actions.ts";
import { managesFirm, NoAreaLine } from "./no-area.tsx";
import { SEARCH_COOKIE, SEARCH_MARK, SEARCH_MAX } from "./search.ts";

export const metadata = { title: say("frame.menu.casos") };

const SIZES = [25, 50, 100] as const;
const MONTH = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", month: "long" });
const DAY_MS = 86_400_000;
const MORE_ICON = <DotsThreeIcon size={22} weight="bold" aria-hidden />;

/** The name of the month before, in Brasília: what the month's numbers are compared with. */
function monthBefore(): string {
  const now = new Date();
  return MONTH.format(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 15)));
}
const HOLDER_TONE: Record<string, Tone> = {
  client: "info",
  firm: "warning",
  platform: "primary",
  court: "neutral",
  closed: "neutral",
};

type Params = Record<string, string | string[] | undefined>;
/** A row as the list reads it: the case's step and since when come with it (api.cases_list). */
type Row = CaseRow & { step?: string | null; step_since?: string | null };
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

/** The address of the list with one thing changed, the others kept. */
function hrefOf(
  current: {
    view: CaseView;
    area: string | null;
    type: string | null;
    query: string | null;
    size: number;
    cut: string | null;
  },
  change: Record<string, string | null>,
) {
  const next = new URLSearchParams();
  const merged: Record<string, string | null> = {
    ver: current.view === "abertos" ? null : current.view,
    area: current.area,
    tipo: current.type,
    busca: current.query ? SEARCH_MARK : null,
    por: current.size === SIZES[0] ? null : String(current.size),
    corte: current.cut,
    ...change,
  };
  for (const [key, value] of Object.entries(merged)) if (value) next.set(key, value);
  const text = next.toString();
  return text ? `/casos?${text}` : "/casos";
}

function holderOf(row: Row): { word: string; tone: Tone } {
  if (row.stage === "closed" || row.stage === "refused") return { word: t(`stage.${row.stage}`), tone: "neutral" };
  if (!row.holder) return { word: t("cases.updating"), tone: "primary" };
  return { word: t(`holder.${row.holder}`), tone: HOLDER_TONE[row.holder] ?? "neutral" };
}

/** Why the case is with whom it is, in the words of the case's top; a code with no words hides its line. */
function whyOf(row: Row): string | null {
  if (!row.why || row.stage === "closed" || row.stage === "refused") return null;
  const key = `line.${row.why.replace(/^wait:/u, "")}`;
  return casesHas(key) ? t(key as CasosKey) : null;
}

/** The step of the case and since when, as its top says it ("Documentos há 3 dias"). */
function stepOf(row: Row, now: number): string | null {
  if (!row.step || row.stage === "closed" || row.stage === "refused") return null;
  const key = `step.${row.step}`;
  if (!casesHas(key)) return null;
  const step = t(key as CasosKey);
  if (!row.step_since) return step;
  const days = Math.max(0, Math.floor((now - Date.parse(row.step_since)) / DAY_MS));
  if (days === 0) return t("cases.step_today", { step });
  return days === 1 ? t("cases.step_days_one", { step }) : t("cases.step_days", { step, days });
}

/** The path of the case in small under its step, as its top draws it ("Etapa 5 de 9: Distribuição"). */
function StepBar({ row }: { row: Row }) {
  const at = CASE_STEPS.indexOf(row.step as CaseStep);
  if (at < 0 || row.stage === "closed" || row.stage === "refused") return null;
  return (
    <ProgressBar
      steps={CASE_STEPS.length}
      reached={at}
      state="progress"
      label={t("case.steps_compact", {
        position: String(at + 1),
        total: String(CASE_STEPS.length),
        step: t(`step.${CASE_STEPS[at]!}`),
      })}
    />
  );
}

function Holder({ row }: { row: Row }) {
  const holder = holderOf(row);
  const why = whyOf(row);
  return (
    <span className="flex flex-col items-start gap-1">
      <span className="flex flex-wrap items-center gap-2">
        <Chip tone={holder.tone}>{holder.word}</Chip>
        {row.stagnant ? <Chip tone="warning">{t("cases.stagnant")}</Chip> : null}
        {row.is_test ? <Chip tone="neutral">{gestaoWords("ctl.test")}</Chip> : null}
      </span>
      {why ? <span className="text-text-secondary-dark text-xs">{why}</span> : null}
    </span>
  );
}

export default async function CasesPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const view = (CASE_VIEWS as readonly string[]).includes(one(params.ver)) ? (one(params.ver) as CaseView) : "abertos";
  const area = UUID.test(one(params.area)) ? one(params.area) : null;
  const searching = one(params.busca) === SEARCH_MARK;
  const query = searching
    ? ((await cookies()).get(SEARCH_COOKIE)?.value ?? "").trim().slice(0, SEARCH_MAX) || null
    : null;
  const page = Math.max(1, Number.parseInt(one(params.pagina), 10) || 1);
  const type = one(params.tipo).trim().slice(0, 80) || null;
  const size = SIZES.find((s) => String(s) === one(params.por)) ?? SIZES[0];
  const cut = cutOf(one(params.corte));
  const current = { view, area, type, query, size, cut: cutParam(cut) };

  const header = (
    <PageHeader title={t("cases.title")} hint={t("cases.hint")} aside={<LiveLine words={liveWords()} />} />
  );
  const claims = await currentClaims();
  if (!claims) return null;
  const [read, home] = await Promise.all([
    readCases(claims, { view, area, type, query, page, size, cut }).catch(() => null),
    readHomeCases(claims).catch(() => null),
  ]);
  if (!read || !read.viewer.ok) {
    return (
      <>
        {header}
        <CardFailed what={t("cases.what")} />
      </>
    );
  }
  const { counts, choices, types } = read;
  const rows = read.rows as Row[];
  const total = Number(rows[0]?.total ?? 0);
  const pages = Math.max(1, Math.ceil(total / size));
  // The database gives the last page for one past it; the page says the page it shows.
  const shown = Math.min(page, pages);
  const before = monthBefore();
  const now = renderedNow();
  const manages = managesFirm(read.viewer.role);
  const hasArea = choices.length > 0;
  // A search in the default view looks at every case, the ended ones too (api.cases_list).
  const searchAll = Boolean(query) && view === "abertos";
  // A view with no case is not offered; the one open always is, and so is the default.
  const tabs: readonly CaseView[] = (CASE_TAB_VIEWS as readonly CaseView[]).includes(view)
    ? CASE_TAB_VIEWS.filter((v) => v === view || v === "abertos" || counts[v] > 0)
    : [...CASE_TAB_VIEWS.filter((v) => v === "abertos" || counts[v] > 0), view];
  const firmHasNone = CASE_VIEWS.every((v) => counts[v] === 0) && !query;
  // What the list keeps out of sight: opening one by hand, where there is an area to open it in, and bringing a
  // portfolio, for who may (the import's own rule).
  const more: MenuLink[] = hasArea
    ? [
        { key: "open", label: t("cases.open_by_hand"), href: "/casos/novo" },
        ...(home?.can_import ? [{ key: "import", label: t("cases.import"), href: "/casos/importar" }] : []),
      ]
    : [];
  const moreMenu =
    more.length > 0 ? (
      <ActsMenu
        label={t("cases.more")}
        icon={MORE_ICON}
        acts={more}
        words={{
          back: t("person.open_back"),
          confirm: t("open.send"),
          save: t("open.send"),
          working: t("open.sending"),
          failed: t("error.failed"),
          errors: {},
        }}
      />
    ) : null;

  if (firmHasNone && area === null && type === null && cut === null) {
    return (
      <>
        {header}
        <Card>
          {hasArea ? (
            <EmptyState
              illustration="casos"
              title={t("cases.empty_title")}
              line={t(home && !home.whatsapp ? "cases.empty_line_no_channel" : "cases.empty_line")}
              action={
                <span className="flex flex-wrap gap-2">
                  {/* Empty, the portfolio is offered only to a firm that said it used another system (the home's rule). */}
                  {more
                    .filter((link) => link.key !== "import" || home?.portfolio_offer)
                    .map((link) => (
                      <ButtonLink key={link.key} href={link.href} variant="text" size="sm">
                        {link.label}
                      </ButtonLink>
                    ))}
                </span>
              }
            />
          ) : (
            <EmptyState illustration="casos" title={t("areas.none_title")} action={<NoAreaLine manages={manages} />} />
          )}
        </Card>
        <LiveTopics topics={["casos"]} />
      </>
    );
  }

  return (
    <>
      {header}
      <section aria-label={t("cases.month_title")} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {CASE_MONTH.map((v) => (
          <NumberCard
            key={v}
            title={t(`cases.month.${v}`)}
            value={counts[v]}
            href={hrefOf(current, { ver: v === "abertos" ? null : v, pagina: null })}
            line={
              v === "abertos"
                ? t("cases.month.before_open", { count: counts.before[v] })
                : t("cases.month.before", { count: counts.before[v], month: before })
            }
          />
        ))}
      </section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label={t("cases.views")} className="flex flex-wrap gap-2">
          {tabs.map((v) => (
            <Link
              key={v}
              href={hrefOf(current, { ver: v === "abertos" ? null : v, pagina: null })}
              aria-current={v === view && !searchAll ? "page" : undefined}
              className={cn(
                "inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-sm font-semibold no-underline",
                v === view && !searchAll
                  ? "border-primary bg-primary-tint text-text-primary"
                  : "border-grey-100 text-text-secondary-dark hover:bg-grey-25",
              )}
            >
              {t(`cases.view.${v}`)}
              <span className="text-text-muted font-normal">{counts[v]}</span>
            </Link>
          ))}
        </nav>
        {moreMenu}
      </div>
      {cut ? (
        <span className="flex flex-wrap items-center gap-2 text-sm">
          <Chip tone="primary" wrap>
            {cutLabel(cut, gestaoSay)}
          </Chip>
          <Link href={hrefOf(current, { corte: null, pagina: null })} className="text-primary">
            {gestaoWords("ctl.cut_clear")}
          </Link>
        </span>
      ) : null}
      {hasArea ? null : (
        <Card>
          <EmptyState
            icon={<BriefcaseIcon size={28} />}
            title={t("areas.none_title")}
            action={<NoAreaLine manages={manages} />}
          />
        </Card>
      )}
      <form action={searchCasesAction} className="flex flex-wrap items-end gap-3">
        {view === "abertos" ? null : <input type="hidden" name="ver" value={view} />}
        {size === SIZES[0] ? null : <input type="hidden" name="por" value={size} />}
        {choices.length > 1 ? (
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            {t("cases.area")}
            <select
              name="area"
              defaultValue={area ?? ""}
              className="border-grey-200 bg-background-paper h-11 rounded-md border px-3 text-base font-normal"
            >
              <option value="">{t("cases.area_all")}</option>
              {choices.map((c) => (
                <option key={c.area_id} value={c.area_id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {types.length > 0 ? (
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            {t("cases.type")}
            <select
              name="tipo"
              defaultValue={type ?? ""}
              className="border-grey-200 bg-background-paper h-11 max-w-60 rounded-md border px-3 text-base font-normal"
            >
              <option value="">{t("cases.type_all")}</option>
              {types.map((kind) => (
                <option key={kind.case_type} value={kind.case_type}>
                  {kind.case_type}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="flex min-w-56 flex-1 flex-col gap-1.5 text-sm font-semibold">
          {t("cases.search")}
          <input
            type="search"
            name="busca"
            defaultValue={query ?? ""}
            maxLength={SEARCH_MAX}
            className="border-grey-200 bg-background-paper h-11 rounded-md border px-3 text-base font-normal"
          />
        </label>
        <button type="submit" className={buttonClass("outline")}>
          <MagnifyingGlassIcon size={18} aria-hidden />
          {t("cases.search_go")}
        </button>
      </form>
      {searchAll ? <p className="text-text-muted -mt-2 text-sm">{t("cases.search_all")}</p> : null}
      <Card className="p-0">
        {rows.length === 0 ? (
          <div className="p-5">
            <EmptyState
              illustration="casos"
              title={query ? t("cases.empty_search") : t("cases.empty_view")}
              action={
                query ? (
                  <ButtonLink href={hrefOf(current, { busca: null })} variant="text" size="sm">
                    {t("cases.clear_search")}
                  </ButtonLink>
                ) : undefined
              }
            />
          </div>
        ) : (
          <>
            {/* On a phone each case is a block: what it is and for whom, then with whom it is and why. */}
            <ul className="flex flex-col md:hidden">
              {rows.map((row) => {
                const step = stepOf(row, now);
                return (
                  <li key={row.id} className="border-grey-100 flex flex-col gap-2 border-t px-5 py-4 first:border-t-0">
                    <Link href={`/casos/${row.id}`} className="text-text-primary font-semibold">
                      {[t("cases.number", { number: row.number }), row.people].filter(Boolean).join(" · ")}
                    </Link>
                    <Holder row={row} />
                    {step || row.lawsuit ? (
                      <span className="text-text-secondary-dark flex flex-col gap-0.5 text-xs">
                        {step ? <span>{step}</span> : null}
                        {step ? <StepBar row={row} /> : null}
                        {row.lawsuit ? (
                          <span className="tabular-nums">{formatCnj(row.lawsuit) ?? row.lawsuit}</span>
                        ) : null}
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[56rem] text-left text-sm">
                <thead className="text-text-muted border-grey-100 border-b text-xs">
                  <tr>
                    <th scope="col" className="px-5 py-3 font-semibold">
                      {t("cases.col.case")}
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      {t("cases.col.people")}
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      {t("cases.col.holder")}
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      {t("cases.col.lawsuit")}
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      {t("cases.col.area")}
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      {t("cases.col.responsible")}
                    </th>
                    <th scope="col" className="px-5 py-3 text-right font-semibold">
                      {t("cases.col.opened")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const step = stepOf(row, now);
                    return (
                      <tr key={row.id} className="border-grey-100 hover:bg-grey-25 border-t first:border-t-0">
                        <td className="px-5 py-3 align-top whitespace-nowrap">
                          <span className="flex flex-col gap-0.5">
                            <Link href={`/casos/${row.id}`} className="text-text-primary font-semibold">
                              {t("cases.number", { number: row.number })}
                            </Link>
                            {step ? <span className="text-text-muted text-xs">{step}</span> : null}
                            {step ? <StepBar row={row} /> : null}
                          </span>
                        </td>
                        <td className="text-text-primary px-3 py-3 align-top">{row.people ?? t("cases.no_people")}</td>
                        <td className="px-3 py-3 align-top">
                          <Holder row={row} />
                        </td>
                        <td className="text-text-secondary-dark px-3 py-3 align-top whitespace-nowrap tabular-nums">
                          {row.lawsuit ? (formatCnj(row.lawsuit) ?? row.lawsuit) : ""}
                        </td>
                        <td className="text-text-secondary-dark px-3 py-3 align-top">
                          <span className="flex flex-col">
                            <span>{row.area ?? ""}</span>
                            {row.case_type ? <span className="text-text-muted text-xs">{row.case_type}</span> : null}
                          </span>
                        </td>
                        <td className="text-text-secondary-dark px-3 py-3 align-top">{row.responsible ?? ""}</td>
                        <td className="text-text-secondary-dark px-5 py-3 text-right align-top">
                          {day(row.opened_at)}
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
      {total > SIZES[0] ? (
        <nav aria-label={t("cases.per_page")} className="text-text-muted flex items-center gap-2 text-sm">
          {t("cases.per_page")}
          {SIZES.map((s) => (
            <Link
              key={s}
              href={hrefOf(current, { por: s === SIZES[0] ? null : String(s), pagina: null })}
              aria-current={s === size ? "page" : undefined}
              className={cn(
                "rounded-md px-2 py-1 no-underline",
                s === size ? "bg-primary-tint text-text-primary font-semibold" : "text-primary",
              )}
            >
              {s}
            </Link>
          ))}
        </nav>
      ) : null}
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
      <LiveTopics topics={["casos"]} />
    </>
  );
}
