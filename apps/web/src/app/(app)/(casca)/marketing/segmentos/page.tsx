// The Segments (docs/PLANO.md F12; parity MK-029 to MK-031): the groups of people a firm takes to its own tools of
// marketing, OneJur never sending a campaign. For any person of the firm (a support visit only reads), the numbers
// first: who may enter a segment, who refused marketing, the minors, always left out. Then the marketing term: until a
// partner (who decides for the firm) accepts the version in force, no segment is made, counted or exported, and the
// term comes first with its one button (`?termo=1`). The segments themselves are for who makes them (a partner or the
// controladoria): each with how many people it holds now, counted again on every visit, its filters and its acts
// (export in Excel, change, archive with a reason); a new one or a change in its panel (`?segmento=`), the spreadsheet
// in its own (`?exportar=`), the archived ones apart with the way back. A read that failed is said, never drawn as
// empty.
import {
  ArchiveIcon,
  DotsThreeIcon,
  SealCheckIcon,
  UsersThreeIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { MarketingTermPanel, SegmentExportPanel, SegmentPanel } from "../../../../../domains/marketing/client.ts";
import {
  filtersCount,
  filtersOf,
  marketingIslandWords,
  marketingRefusal,
  marketingWords as t,
  readSegments,
  segmentsAddressOf,
  segmentsHref,
  type SegmentRead,
  type SegmentsAddress,
  type SegmentsPageRead,
} from "../../../../../domains/marketing/index.ts";
import { currentClaims } from "../../../../../infra/session.ts";
import { ActsMenu, type ActsWords, type MenuAct, type MenuLink } from "../../../../../ui/acts-menu.tsx";
import { ButtonLink } from "../../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { EmptyState } from "../../../../../ui/empty-state.tsx";
import { NumberCard } from "../../../../../ui/number-card.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { Prose } from "../../../../../ui/prose.tsx";
import { MarketingTabs } from "../marketing-tabs.tsx";
import { acceptTermAction, archiveSegmentAction, restoreSegmentAction, saveSegmentAction } from "./actions.ts";

export const metadata = { title: t("seg.title") };

const PANEL_HEADS = ["segp.", "error.", "origin.", "segorigin.", "outcome."];
const EXPORT_HEADS = ["exp.", "col.", "error.", "seg.people"];
const TERM_HEADS = ["term.", "error."];
const ACT_ERRORS = [
  "not_allowed",
  "not_in_visit",
  "segment_not_found",
  "name_taken",
  "term_missing",
  "archive_reason",
  "failed",
];

const DAY = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short" });
const day = (at: string) => DAY.format(new Date(at));

function actsWords(confirm: string): ActsWords {
  return {
    back: t("act.back"),
    confirm,
    save: confirm,
    working: t("act.working"),
    failed: t("error.failed"),
    errors: Object.fromEntries(ACT_ERRORS.map((code) => [code, marketingRefusal(code)])),
  };
}

/** How many people a segment holds now, or why it waits to be counted (a segment that fits no more says so apart). */
function countWords(segment: SegmentRead, accepted: boolean): string {
  if (segment.count === null) return !segment.fits || accepted ? "" : t("seg.waits_term");
  if (segment.count === 0) return t("seg.people_none");
  if (segment.count === 1) return t("seg.people_one");
  return t("seg.people", { count: segment.count.toLocaleString("pt-BR") });
}

/** The line under a segment's name: its area and how many filters. */
function filtersWords(segment: SegmentRead, page: SegmentsPageRead): string {
  const filters = filtersOf(segment.filters);
  const area = filters.area ? (page.areas.find((one) => one.id === filters.area)?.name ?? null) : t("seg.area_all");
  const count = filtersCount(filters);
  const many = count === 0 ? t("seg.filters_none") : count === 1 ? t("seg.filters_one") : t("seg.filters", { count });
  return [area, many].filter(Boolean).join(" · ");
}

function Numbers({ page }: { page: SegmentsPageRead }) {
  const n = page.numbers;
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      <NumberCard
        title={t("seg.reachable")}
        value={n.reachable.toLocaleString("pt-BR")}
        line={t("seg.reachable_line")}
      />
      <NumberCard title={t("seg.refused")} value={n.refused.toLocaleString("pt-BR")} line={t("seg.refused_line")} />
      <NumberCard title={t("seg.minors")} value={n.minors.toLocaleString("pt-BR")} line={t("seg.minors_line")} />
    </div>
  );
}

/** What is owed of the term, said in its card and its panel: a partner accepts; none once accepted. */
function termLine(page: SegmentsPageRead, accepts: boolean): string | null {
  const term = page.term;
  if (!term.published || term.accepted) return null;
  if (!accepts) return t("term.others");
  return term.acceptedBefore ? t("term.ask_again") : t("term.ask");
}

/**
 * The term, first on the page only while segments wait for it (a new version came): what is owed and its one button.
 * With no segment yet, the term asks for itself only when somebody wants one ("Novo segmento" opens it).
 */
function TermOwed({ page, address, accepts }: { page: SegmentsPageRead; address: SegmentsAddress; accepts: boolean }) {
  const read = segmentsHref(address, { segment: null, export: null, term: true });
  return (
    <Card>
      <CardTitle
        icon={<SealCheckIcon size={22} aria-hidden />}
        hint={t("term.hint")}
        aside={<Chip tone="warning">{t("term.missing")}</Chip>}
      >
        {t("term.title")}
      </CardTitle>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-text-primary min-w-0 flex-1 basis-64 text-sm">{termLine(page, accepts)}</span>
        <ButtonLink href={read} variant={accepts ? "primary" : "text"} size="sm" scroll={false}>
          {accepts ? t("term.read_accept") : t("term.read")}
        </ButtonLink>
      </div>
    </Card>
  );
}

/** The segments in use: each by its name (which opens its change), how many it holds, its filters, its acts. */
function Segments({
  page,
  segments,
  address,
  acts,
}: {
  page: SegmentsPageRead;
  segments: SegmentRead[];
  address: SegmentsAddress;
  acts: boolean;
}) {
  const term = page.term;
  const accepted = term.accepted;
  // "Novo segmento" while the term waits opens the term first (the page draws its panel in the new segment's place).
  const creates = acts && term.published;
  const fresh = segmentsHref(address, { segment: "novo", export: null, term: false });
  return (
    <Card>
      <CardTitle
        icon={<UsersThreeIcon size={22} aria-hidden />}
        hint={t("seg.list_hint")}
        aside={
          creates && accepted && segments.length > 0 ? (
            <ButtonLink href={fresh} variant="outline" size="sm" scroll={false}>
              {t("seg.new")}
            </ButtonLink>
          ) : null
        }
      >
        {t("seg.list_title")}
      </CardTitle>
      {segments.length === 0 ? (
        <EmptyState
          icon={<UsersThreeIcon size={32} />}
          title={t("seg.empty_title")}
          line={term.published ? t("seg.empty_line") : t("term.unpublished")}
          action={
            creates ? (
              <ButtonLink href={fresh} variant="outline" size="sm" scroll={false}>
                {t("seg.new")}
              </ButtonLink>
            ) : null
          }
        />
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {term.published ? null : <li className="text-text-secondary-dark pb-3 text-sm">{t("term.unpublished")}</li>}
          {segments.map((segment) => {
            const count = countWords(segment, accepted);
            const change = segmentsHref(address, { segment: segment.id, export: null, term: false });
            const menu: (MenuAct | MenuLink)[] = acts
              ? [
                  ...(accepted && segment.fits && (segment.count ?? 0) > 0
                    ? [
                        {
                          key: `x-${segment.id}`,
                          label: t("seg.export"),
                          href: segmentsHref(address, { segment: null, export: segment.id, term: false }),
                        },
                      ]
                    : []),
                  ...(accepted ? [{ key: `c-${segment.id}`, label: t("seg.change"), href: change }] : []),
                  {
                    key: `a-${segment.id}`,
                    label: t("seg.archive"),
                    title: t("seg.archive_title", { name: segment.name }),
                    line: t("seg.archive_line"),
                    confirm: t("seg.archive_confirm"),
                    note: { label: t("seg.archive_reason"), minLength: 3, maxLength: 300 },
                    run: archiveSegmentAction.bind(null, segment.id),
                  },
                ]
              : [];
            return (
              <li
                key={segment.id}
                className="border-grey-100 flex items-start justify-between gap-3 border-t py-3 first:border-t-0"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  {acts && accepted ? (
                    <Link className="text-text-primary min-w-0 font-semibold" href={change} scroll={false}>
                      {segment.name}
                    </Link>
                  ) : (
                    <span className="text-text-primary min-w-0 font-semibold">{segment.name}</span>
                  )}
                  <span className="text-text-secondary-dark text-sm">{filtersWords(segment, page)}</span>
                  {segment.fits ? null : (
                    <span className="text-text-primary flex items-start gap-1.5 text-sm">
                      <WarningCircleIcon size={18} aria-hidden className="text-warning-dark mt-0.5 shrink-0" />
                      {t("seg.unfit")}
                    </span>
                  )}
                  <span className="text-text-muted text-xs">
                    {segment.by
                      ? t("seg.by", { who: segment.by, day: day(segment.at) })
                      : t("seg.by_none", { day: day(segment.at) })}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  {count ? (
                    <span className="text-text-primary text-right text-sm font-semibold tabular-nums">{count}</span>
                  ) : null}
                  {menu.length > 0 ? (
                    <ActsMenu
                      label={t("seg.acts", { name: segment.name })}
                      icon={<DotsThreeIcon size={22} aria-hidden />}
                      acts={menu}
                      words={actsWords(t("seg.archive_confirm"))}
                    />
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {accepted && term.acceptedAt ? (
        <div className="border-grey-100 flex flex-wrap items-center justify-between gap-3 border-t pt-3">
          <span className="text-text-secondary-dark flex min-w-0 items-center gap-1.5 text-sm">
            <SealCheckIcon size={18} aria-hidden className="text-success shrink-0" />
            {term.acceptedBy
              ? t("term.accepted_line", { who: term.acceptedBy, day: day(term.acceptedAt) })
              : t("term.accepted_line_none", { day: day(term.acceptedAt) })}
          </span>
          <ButtonLink
            href={segmentsHref(address, { segment: null, export: null, term: true })}
            variant="text"
            size="sm"
            scroll={false}
          >
            {t("term.read")}
          </ButtonLink>
        </div>
      ) : null}
    </Card>
  );
}

/** The archived segments, apart: why each left, and the way back. */
function Archived({ segments, acts }: { segments: SegmentRead[]; acts: boolean }) {
  return (
    <Card>
      <CardTitle icon={<ArchiveIcon size={22} aria-hidden />}>{t("seg.archived_title")}</CardTitle>
      <ul className="m-0 flex list-none flex-col p-0">
        {segments.map((segment) => (
          <li
            key={segment.id}
            className="border-grey-100 flex items-start justify-between gap-3 border-t py-3 first:border-t-0"
          >
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-text-primary font-semibold">{segment.name}</span>
              {segment.archivedReason ? (
                <span className="text-text-secondary-dark text-sm">
                  {t("seg.archived_line", { reason: segment.archivedReason })}
                </span>
              ) : null}
            </span>
            {acts ? (
              <ActsMenu
                label={t("seg.acts", { name: segment.name })}
                icon={<DotsThreeIcon size={22} aria-hidden />}
                acts={[
                  {
                    key: `r-${segment.id}`,
                    label: t("seg.restore"),
                    title: t("seg.restore_title", { name: segment.name }),
                    line: t("seg.restore_line"),
                    confirm: t("seg.restore"),
                    run: restoreSegmentAction.bind(null, segment.id),
                  },
                ]}
                words={actsWords(t("seg.restore"))}
              />
            ) : null}
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default async function SegmentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const address = segmentsAddressOf(await searchParams);
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readSegments(claims).catch(() => null);
  const header = <PageHeader title={t("seg.title")} hint={t("seg.hint")} />;
  const tabs = <MarketingTabs current="segmentos" area={address.area} month={address.month} />;
  if (!read?.viewer.ok || !read.page) {
    return (
      <>
        {header}
        {tabs}
        <CardFailed what={t("seg.what")} />
      </>
    );
  }
  const page = read.page;
  const readOnly = Boolean(read.viewer.visit);
  const acts = page.may.manage && !readOnly;
  const accepts = page.may.accept && !readOnly;
  const term = page.term;
  const all = page.segments ?? [];
  const active = all.filter((segment) => !segment.archivedAt);
  const archived = all.filter((segment) => segment.archivedAt);
  const close = segmentsHref(address, { segment: null, export: null, term: false });
  // A new segment asked while the firm has not accepted the term in force: the term opens in its place.
  const termFirst = acts && address.segment === "novo" && term.published && !term.accepted;

  const opened =
    acts && term.accepted && address.segment
      ? address.segment === "novo"
        ? { id: null, name: "", filters: {} }
        : (() => {
            const segment = active.find((one) => one.id === address.segment);
            return segment ? { id: segment.id, name: segment.name, filters: filtersOf(segment.filters) } : null;
          })()
      : null;
  const exported =
    acts && term.accepted && address.export
      ? active.find((one) => one.id === address.export && one.fits && (one.count ?? 0) > 0)
      : undefined;

  return (
    <>
      {header}
      {tabs}
      <Numbers page={page} />
      {/* Segments waiting for a new version of the term: what the firm owes comes first. */}
      {acts && term.published && !term.accepted && active.length > 0 ? (
        <TermOwed page={page} address={address} accepts={accepts} />
      ) : null}
      {page.segments === null ? (
        <Card>
          <CardTitle icon={<UsersThreeIcon size={22} aria-hidden />}>{t("seg.list_title")}</CardTitle>
          <p className="text-text-secondary-dark m-0 text-sm">{t("seg.only_managers")}</p>
        </Card>
      ) : (
        <Segments page={page} segments={active} address={address} acts={acts} />
      )}
      {archived.length > 0 ? <Archived segments={archived} acts={acts && term.accepted} /> : null}
      {opened ? (
        <SegmentPanel
          segment={opened}
          areas={page.areas}
          options={page.options}
          countUrl="/marketing/segmentos/contagem"
          closeHref={close}
          save={saveSegmentAction}
          words={marketingIslandWords(PANEL_HEADS)}
        />
      ) : null}
      {exported ? (
        <SegmentExportPanel
          segment={{ id: exported.id, name: exported.name, count: exported.count }}
          fileUrl="/marketing/segmentos/planilha"
          closeHref={close}
          words={marketingIslandWords(EXPORT_HEADS)}
        />
      ) : null}
      {(address.term || termFirst) && term.published && term.id ? (
        <MarketingTermPanel
          term={term.id}
          version={t("term.version", {
            version: term.version ?? 1,
            day: term.publishedAt ? day(term.publishedAt) : "",
          })}
          acceptable={accepts && !term.accepted}
          line={termLine(page, accepts)}
          closeHref={close}
          doneHref={termFirst ? segmentsHref(address, { segment: "novo" }) : undefined}
          accept={acceptTermAction}
          words={marketingIslandWords(TERM_HEADS)}
        >
          <Prose text={term.body ?? ""} />
        </MarketingTermPanel>
      ) : null}
    </>
  );
}
