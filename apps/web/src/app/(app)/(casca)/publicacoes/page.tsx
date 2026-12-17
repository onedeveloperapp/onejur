// The firm's publications (parity TB-023, TB-024, TB-031, TB-043; docs/PLANO.md F6), as a work list read in the order
// of the work: first the DJEN's reading, one card closed with where it stands on its head (open by itself only when a
// reading stopped), each registration with the day it was read through, its last reading and, when it stopped, when
// OneJur tries again, and "Ler o DJEN agora" inside it; then the views with how many each holds, the search by the
// lawsuit's number (posted, kept in a cookie, never in the address), and the list: what nobody triaged first, oldest
// first, each with the court's words read as words, what OneJur read (which may err) and the six answers a click away.
// A firm where nobody gave a registration at the bar is told so where the list would be, with the way to give one. A
// list that holds more than it shows says so and shows more, up to what a page reads.
import { MagnifyingGlassIcon, NewspaperIcon } from "@phosphor-icons/react/ssr";
import { cookies } from "next/headers";
import Link from "next/link";
import {
  courtDay,
  PUBLICATIONS_MOST,
  readFirmPublications,
  tribunaisWords as t,
  type DjenReading,
  type FirmPublications,
  type PublicationView,
  type TribunaisKey,
} from "../../../../domains/tribunais/index.ts";
import { LiveTopics } from "../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../infra/session.ts";
import { Button, ButtonLink } from "../../../../ui/button.tsx";
import { cn } from "../../../../ui/cn.ts";
import { Card } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { clock, renderedNow, shownDay } from "../../../../ui/time.ts";
import type { Tone } from "../../../../ui/tone.ts";
import { searchPublicationsAction } from "./actions.ts";
import { ReadNow } from "./publication-acts.tsx";
import { PublicationItem, publicationActsWords } from "./publication-item.tsx";
import { SEARCH_COOKIE, SEARCH_LEAST, SEARCH_MARK, SEARCH_MAX } from "./search.ts";

export const metadata = { title: t("publications.title") };

const VIEWS: readonly PublicationView[] = ["triar", "ciencia", "sem_prazo", "lendo", "triadas", "canceladas"];
/** A page reads this many more each time the person asks for more. */
const STEP = 50;

const countOf = (p: FirmPublications, view: PublicationView): number | null =>
  view === "todas" ? null : (p.counts[view] ?? 0);

/** Where the reading of the DJEN stands, said on its card's head: stopped, off here, never read, or up to date. */
function readingState(reading: readonly DjenReading[]): { key: string; tone: Tone } {
  if (reading.some((r) => r.failed)) return { key: "failed", tone: "warning" };
  if (reading.every((r) => r.last_code === "djen_off")) return { key: "off", tone: "neutral" };
  if (reading.every((r) => !r.through)) return { key: "never", tone: "neutral" };
  return { key: "ok", tone: "success" };
}

/** One registration's reading: the day it was read through, its last reading, and when OneJur tries again. */
function ReadingLine({ r, now }: { r: DjenReading; now: number }) {
  const retry =
    Date.parse(r.next_at) > now
      ? t("publications.reading_retry", { day: shownDay(r.next_at), time: clock(r.next_at) })
      : t("publications.reading_retry_soon");
  return (
    <li className="border-grey-100 flex flex-col gap-1 border-t py-3 text-sm first:border-t-0">
      <span className="text-text-primary font-semibold">
        {[r.person, `OAB/${r.uf} ${r.number}`].filter(Boolean).join(", ")}
      </span>
      <span className="text-text-secondary-dark flex flex-wrap gap-x-4 gap-y-1">
        <span>
          {r.through
            ? t("publications.reading_through", { day: courtDay(r.through) })
            : t("publications.reading_never")}
        </span>
        {r.last_at && !r.failed ? (
          <span>{t("publications.reading_last", { day: shownDay(r.last_at), time: clock(r.last_at) })}</span>
        ) : null}
      </span>
      {r.failed ? (
        <span className="text-text-primary flex items-center gap-2">
          <span aria-hidden className="bg-warning size-2 shrink-0 rounded-full" />
          {retry}
        </span>
      ) : null}
      {r.last_code === "djen_off" ? (
        <span className="text-text-muted text-xs">{t("publications.reading_off")}</span>
      ) : null}
      {r.left_out > 0 ? (
        <span className="text-text-muted text-xs">{t("publications.reading_left_out", { count: r.left_out })}</span>
      ) : null}
    </li>
  );
}

/** The DJEN's reading, first and closed, with where it stands on its head; open by itself when a reading stopped. */
function Reading({ p }: { p: FirmPublications }) {
  const state = readingState(p.reading);
  const now = renderedNow();
  return (
    <Card id="leitura" className="gap-0 py-0">
      <details open={state.key === "failed"} className="group">
        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-x-3 gap-y-2 py-5 [&::-webkit-details-marker]:hidden">
          <span className="flex min-w-0 items-center gap-2.5">
            <span className="text-primary flex shrink-0 items-center">
              <NewspaperIcon size={22} aria-hidden />
            </span>
            <span className="text-text-primary text-lg font-bold">{t("publications.reading_title")}</span>
          </span>
          <span className="flex items-center gap-2">
            <Chip tone={state.tone}>{t(`publications.reading_state.${state.key}` as TribunaisKey)}</Chip>
            <span aria-hidden className="text-text-muted text-sm transition-transform group-open:rotate-90">
              ›
            </span>
          </span>
        </summary>
        <div className="flex flex-col gap-3 pb-5">
          <p className="text-text-secondary-dark m-0 text-sm">{t("publications.reading_hint")}</p>
          <ul className="flex flex-col">
            {p.reading.map((r) => (
              <ReadingLine key={r.registration} r={r} now={now} />
            ))}
          </ul>
          {p.can_triage ? (
            <ReadNow
              words={{
                read: t("publications.read_now"),
                done: t("publications.read_now_done", { count: "{count}" }),
                working: t("publications.reading_asking"),
                failed: t("error.failed"),
              }}
            />
          ) : null}
        </div>
      </details>
    </Card>
  );
}

/** Nobody of the firm gave a registration at the bar: no publication nor deadline of the DJEN comes, and why. */
function NoRegistration({ lawyer, manages }: { lawyer: boolean; manages: boolean }) {
  return (
    <EmptyState
      icon={<NewspaperIcon size={32} />}
      title={t("publications.no_oab_title")}
      line={t("publications.no_oab_line")}
      action={
        lawyer || manages ? (
          <span className="flex flex-wrap gap-2">
            {lawyer ? (
              <ButtonLink href="/settings/atuacao/incluir" variant="outline" size="sm">
                {t("publications.no_oab_give")}
              </ButtonLink>
            ) : null}
            {manages ? (
              <ButtonLink href="/equipe" variant={lawyer ? "text" : "outline"} size="sm">
                {t("publications.no_oab_team")}
              </ButtonLink>
            ) : null}
          </span>
        ) : undefined
      }
    />
  );
}

export default async function PublicationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const view = VIEWS.find((v) => v === params.ver) ?? "triar";
  const searching = params.busca === SEARCH_MARK;
  const cookie = searching ? ((await cookies()).get(SEARCH_COOKIE)?.value ?? "") : "";
  const search = cookie.replace(/\D/gu, "").slice(0, SEARCH_MAX);
  const searched = search.length >= SEARCH_LEAST;
  const asked = Number.parseInt(typeof params.ate === "string" ? params.ate : "", 10);
  const limit = Number.isInteger(asked) ? Math.min(Math.max(asked, STEP), PUBLICATIONS_MOST) : STEP;
  const header = <PageHeader title={t("publications.title")} hint={t("publications.hint")} />;
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readFirmPublications(claims, view, searched ? search : null, limit).catch(() => null);
  const p = read?.publications;
  if (!read || !read.viewer.ok || !p) {
    return (
      <>
        {header}
        <CardFailed what={t("publications.title")} />
      </>
    );
  }
  const words = publicationActsWords();
  const viewer = read.viewer;
  const lawyer = viewer.firm_function === "socio" || viewer.firm_function === "advogado";
  const manages = viewer.role === "owner" || viewer.role === "admin" || viewer.firm_function === "socio";
  const noRegistration = p.reading.length === 0;
  const total = Object.values(p.counts).reduce((sum, n) => sum + n, 0);
  const viewCount = countOf(p, view);
  const more = !searched && viewCount !== null && p.items.length < viewCount;
  const hrefOf = (next: { ver?: PublicationView; ate?: number }) => {
    const query = new URLSearchParams();
    const v = next.ver ?? view;
    if (v !== "triar") query.set("ver", v);
    if (searched && !next.ver) query.set("busca", SEARCH_MARK);
    if (next.ate) query.set("ate", String(next.ate));
    const address = query.toString();
    return address ? `/publicacoes?${address}` : "/publicacoes";
  };
  const empty = searched
    ? { title: t("publications.empty_search_title"), line: t("publications.empty_search_line") }
    : view === "triar" || view === "ciencia" || view === "sem_prazo"
      ? {
          title: t(`publications.empty_${view}_title` as TribunaisKey),
          line: t(`publications.empty_${view}_line` as TribunaisKey),
        }
      : { title: t("publications.empty_other_title"), line: t("publications.empty_other_line") };
  return (
    <>
      {header}
      {noRegistration ? null : <Reading p={p} />}
      <nav aria-label={t("publications.title")} className="flex flex-wrap gap-2">
        {VIEWS.map((v) => {
          const n = countOf(p, v);
          return (
            <Link
              key={v}
              href={hrefOf({ ver: v })}
              aria-current={v === view ? "page" : undefined}
              className={cn(
                "inline-flex min-h-9 items-center gap-2 rounded-full border px-3.5 py-1 text-sm font-semibold no-underline",
                v === view
                  ? "border-primary bg-primary-tint text-text-primary"
                  : "border-grey-100 text-text-secondary-dark hover:bg-grey-25",
              )}
            >
              {t(`publications.view.${v}` as TribunaisKey)}
              {n !== null ? <span className="text-text-muted font-normal">{n}</span> : null}
            </Link>
          );
        })}
      </nav>
      {noRegistration ? null : (
        <form action={searchPublicationsAction} className="flex flex-wrap items-end gap-3" role="search">
          {view !== "triar" ? <input type="hidden" name="ver" value={view} /> : null}
          <label className="flex min-w-56 flex-col gap-1.5 text-sm font-semibold">
            {t("publications.search")}
            <input
              type="search"
              name="numero"
              inputMode="numeric"
              autoComplete="off"
              aria-describedby="publicacoes-busca-dica"
              defaultValue={search}
              maxLength={25}
              className="border-grey-200 bg-background-paper h-11 rounded-md border px-3 text-base font-normal"
            />
          </label>
          <Button type="submit" variant="outline">
            <MagnifyingGlassIcon size={18} aria-hidden />
            {t("publications.search_go")}
          </Button>
          {searched ? (
            <Button type="submit" name="limpar" value="1" variant="text">
              {t("publications.search_clear")}
            </Button>
          ) : null}
          <span id="publicacoes-busca-dica" className="text-text-muted basis-full text-xs">
            {searched ? t("publications.search_on", { number: search }) : t("publications.search_hint")}
          </span>
        </form>
      )}
      <Card>
        {noRegistration ? (
          <NoRegistration lawyer={lawyer} manages={manages} />
        ) : p.items.length === 0 ? (
          total === 0 && p.reading.every((r) => !r.through) ? (
            <EmptyState
              icon={<NewspaperIcon size={32} />}
              title={t("publications.none_title")}
              line={t("publications.none_line")}
            />
          ) : (
            <EmptyState icon={<NewspaperIcon size={32} />} title={empty.title} line={empty.line} />
          )
        ) : (
          <>
            {more ? (
              <p className="text-text-muted m-0 text-sm">
                {t("publications.showing", { shown: p.items.length, total: viewCount ?? 0 })}
              </p>
            ) : null}
            <ul className="flex flex-col">
              {p.items.map((item) => (
                <PublicationItem key={item.id} p={item} canTriage={p.can_triage} words={words} />
              ))}
            </ul>
            {more ? (
              limit < PUBLICATIONS_MOST ? (
                <span>
                  <ButtonLink href={hrefOf({ ate: limit + STEP })} variant="outline" size="sm" scroll={false}>
                    {t("publications.more", { count: Math.min(STEP, (viewCount ?? 0) - p.items.length) })}
                  </ButtonLink>
                </span>
              ) : (
                <p className="text-text-muted m-0 text-sm">
                  {t("publications.showing_most", { shown: p.items.length, total: viewCount ?? 0 })}
                </p>
              )
            ) : null}
          </>
        )}
      </Card>
      <LiveTopics topics={["publicacoes", "prazos"]} />
    </>
  );
}
