// O site do escritório (docs/PLANO.md F12; parity MK-055 to MK-064, MK-066): the firm's public site, built by OneJur
// from what it already knows of the firm (its brand, areas, contacts, WhatsApp, the lawyers who said yes and the open
// vacancies), written page by page by its AI, checked by the OAB's rule and published by who manages the firm or a
// partner. The page is laid out by where the site stands: before it, "Montar o site" and the reading of the site the
// firm already has; while OneJur writes, the progress and the pages; assembled, the publication first; published, what
// changed, the firm's own domain and what the site brings. What only a person decides comes first (their yes to
// appear, an article to sign, a publication). A page and an article open their panels by the address (`?pagina=`,
// `?artigo=`, also from the bell). A read that failed is said, never drawn as empty. The page follows the firm's site
// by itself (the mark `site`).
import {
  ArrowSquareOutIcon,
  ArticleIcon,
  CaretRightIcon,
  ChatsCircleIcon,
  DotsThreeVerticalIcon,
  FilesIcon,
  GlobeIcon,
  HammerIcon,
  LinkIcon,
  MagnifyingGlassIcon,
  RocketLaunchIcon,
  SealCheckIcon,
  TrendUpIcon,
} from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  SiteArticlePanel,
  SiteBuildForm,
  SiteDiagnosisForm,
  SiteDomainForm,
  SitePagePanel,
  SiteTopicAsk,
} from "../../../../../domains/marketing/client.ts";
import {
  articleStanding,
  changesWaiting,
  diagnosisMeasures,
  latestDiagnosis,
  marketingHas,
  marketingIslandWords,
  marketingWords as t,
  measureText,
  pageStanding,
  previewHref,
  proposedSite,
  publishBlocker,
  publishing,
  readSiteBoard,
  shownPages,
  SITE_LIMITS,
  siteAddress,
  siteAddressOf,
  siteEntryName,
  siteHref,
  siteLabel,
  siteLive,
  siteStage,
  siteWaits,
  writtenPages,
  type DiagnosisGroup,
  type DiagnosisMeasure,
  type DiagnosisResult,
  type PageStanding,
  type SiteAddress,
  type SiteArticleRead,
  type SiteBoardRead,
  type SitePageRead,
} from "../../../../../domains/marketing/index.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../../infra/session.ts";
import { ActsMenu, ConfirmButton, type ActsWords, type MenuAct } from "../../../../../ui/acts-menu.tsx";
import { buttonClass, ButtonLink } from "../../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { cn } from "../../../../../ui/cn.ts";
import { EmptyState } from "../../../../../ui/empty-state.tsx";
import { InfoHint } from "../../../../../ui/info-hint.tsx";
import { LiveLine } from "../../../../../ui/live-line.tsx";
import { liveWords } from "../../../../../ui/live-words.ts";
import { Notice } from "../../../../../ui/notice.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { StateLine } from "../../../../../ui/state-line.tsx";
import type { Tone } from "../../../../../ui/tone.ts";
import { MarketingTabs } from "../marketing-tabs.tsx";
import {
  askArticleAction,
  askDiagnosisAction,
  articleAuthorAction,
  decideArticleAction,
  dismissTopicAction,
  publishSiteAction,
  removeDomainAction,
  rewritePageAction,
  savePageHeadAction,
  setDomainAction,
  setPageHiddenAction,
  startSiteAction,
  takeDownSiteAction,
  withdrawArticleAction,
} from "./actions.ts";

export const metadata = { title: t("site.title") };

const MENU = <DotsThreeVerticalIcon size={20} aria-hidden />;
const PAGE_HEADS = ["sitep.", "check.", "error."];
const ARTICLE_HEADS = ["sitea.", "check.", "error."];
/** Where a person answers whether they appear on the site: their own card of the professional settings. */
const MEMBER_HREF = "/settings/atuacao#site";
const DAY = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short" });
const MOMENT = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "short",
  timeStyle: "short",
});

/** A key built from data, said by the catalog; nothing when it has none. */
const say = (key: string, values?: Record<string, string | number>) => (marketingHas(key) ? t(key, values) : "");
const day = (iso: string | null) => (iso ? DAY.format(new Date(iso)) : "");
const moment = (iso: string | null) => (iso ? MOMENT.format(new Date(iso)) : "");
/** A count said with its noun: the catalog's line for one, else the line with the number. */
const counted = (key: string, count: number, values: Record<string, string | number> = {}) =>
  count === 1 ? say(`${key}_one`, values) : say(key, { ...values, count });

function actsWords(): ActsWords {
  const errors = marketingIslandWords(["error."]);
  return {
    back: t("site.act_back"),
    confirm: t("site.act_confirm"),
    save: t("site.act_confirm"),
    working: t("site.act_working"),
    failed: t("error.failed"),
    errors: Object.fromEntries(Object.entries(errors).map(([key, text]) => [key.slice("error.".length), text])),
  };
}

/** A fact under its name, in the card's grid. */
function Fact({ name, children, wide }: { name: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-0.5", wide && "sm:col-span-2")}>
      <dt className="text-text-muted text-xs">{name}</dt>
      <dd className="text-text-primary m-0 text-sm">{children}</dd>
    </div>
  );
}

type DotTone = "success" | "warning" | "primary" | "error" | "grey";
/** The dot of whose turn a line is: written out whole, so the stylesheet keeps each class. */
const DOTS: Record<DotTone, string> = {
  success: "bg-success",
  warning: "bg-warning",
  primary: "bg-primary",
  error: "bg-error",
  grey: "bg-grey-400",
};

/** One line of what is said in a card, its dot in the colour of whose it is. */
function Line({ tone, children }: { tone: DotTone; children: React.ReactNode }) {
  return (
    <p className="text-text-primary m-0 flex items-start gap-2 text-sm">
      <span aria-hidden className={cn("mt-1.5 size-2 shrink-0 rounded-full", DOTS[tone])} />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

/** A page in the person's words: Início, an area's name, Trabalhe conosco. */
const pageName = (page: SitePageRead) =>
  page.role === "area" ? (page.area_name ?? page.title) : say(`site.role_${page.role}`);

const STANDING_TONE: Record<PageStanding, DotTone> = {
  written: "success",
  findings: "warning",
  writing: "primary",
  rewriting: "primary",
  failed: "error",
  hidden: "grey",
  code: "grey",
};

/** Where the site stands, in one chip: the stage, or the publication on its way, or off the air. */
function stageChip(board: SiteBoardRead): { tone: Tone; text: string } {
  const stage = siteStage(board);
  if (stage === "first") return { tone: "neutral", text: t("site.chip_first") };
  if (stage === "writing") return { tone: "primary", text: t("site.chip_writing") };
  if (publishing(board)) return { tone: "primary", text: t("site.chip_going") };
  if (board.site?.taken_down_at) return { tone: "neutral", text: t("site.chip_down") };
  if (stage === "published") return { tone: "success", text: t("site.chip_live") };
  return { tone: "warning", text: t("site.chip_assembled") };
}

/** Where the site is: its address, its pages, its articles and its last publication, with its preview. */
function Where({ board, may }: { board: SiteBoardRead; may: boolean }) {
  const site = board.site;
  if (!site) return null;
  const chip = stageChip(board);
  const address = siteAddress(board);
  const live = siteLive(board);
  const articles = board.articles.filter((article) => article.published_version).length;
  const down: MenuAct | null =
    may && site.published_version > 0 && !site.taken_down_at
      ? {
          key: "tirar-do-ar",
          label: t("site.down"),
          title: t("site.down_title"),
          line: t("site.down_line"),
          confirm: t("site.down"),
          run: takeDownSiteAction,
        }
      : null;
  return (
    <Card>
      <CardTitle
        icon={<GlobeIcon size={22} aria-hidden />}
        aside={
          <span className="flex items-center gap-2">
            <Chip tone={chip.tone}>{chip.text}</Chip>
            {down ? <ActsMenu label={t("site.more")} icon={MENU} acts={[down]} words={actsWords()} /> : null}
          </span>
        }
      >
        {t("site.where_title")}
      </CardTitle>
      <dl className="m-0 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Fact name={t("site.fact_address")}>
          {address && live ? (
            <a href={address} target="_blank" rel="noopener" className="text-primary font-semibold break-all">
              {address.replace(/^https:\/\//u, "")}
            </a>
          ) : address ? (
            <span className="break-all">{address.replace(/^https:\/\//u, "")}</span>
          ) : (
            t("site.fact_address_soon")
          )}
        </Fact>
        <Fact name={t("site.fact_pages")}>{String(shownPages(board).length)}</Fact>
        <Fact name={t("site.fact_articles")}>{String(articles)}</Fact>
        <Fact name={t("site.fact_published")}>
          {site.published_at
            ? t("site.fact_published_on", { when: day(site.published_at), version: site.published_version })
            : t("site.fact_published_never")}
        </Fact>
      </dl>
      {site.taken_down_at ? (
        <Notice tone="info">{t("site.down_since", { when: day(site.taken_down_at) })}</Notice>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <a
          href={previewHref("/")}
          target="_blank"
          rel="noopener"
          className={buttonClass("outline", "sm", "no-underline")}
        >
          <ArrowSquareOutIcon size={16} aria-hidden />
          {t("site.preview_open")}
        </a>
        {address && live ? (
          <a href={address} target="_blank" rel="noopener" className={buttonClass("text", "sm", "no-underline")}>
            {t("site.open")}
          </a>
        ) : null}
      </div>
    </Card>
  );
}

/** What only this person decides, in the order of the work: their yes, an article to sign, a publication. */
function Waits({ board, address }: { board: SiteBoardRead; address: SiteAddress }) {
  const waits = siteWaits(board);
  const firstArticle = waits.articles[0];
  const lines: { key: string; text: string; href: string; action: string }[] = [];
  if (waits.member) {
    lines.push({ key: "member", text: t("site.wait_member"), href: MEMBER_HREF, action: t("site.wait_member_action") });
  }
  if (firstArticle) {
    lines.push({
      key: "article",
      text:
        waits.articles.length === 1
          ? t("site.wait_article_one", { title: firstArticle.title ?? firstArticle.question })
          : t("site.wait_article", { count: waits.articles.length }),
      href: siteHref({ ...address, article: firstArticle.id, page: null }),
      action: waits.articles.length === 1 ? t("site.wait_article_action") : t("site.wait_article_first"),
    });
  }
  if (waits.publish) {
    lines.push({
      key: "publish",
      text: siteStage(board) === "published" ? t("site.wait_changes") : t("site.wait_publish"),
      href: "#publicar",
      action: t("site.wait_publish_action"),
    });
  }
  if (waits.domainEntry && board.domain) {
    lines.push({
      key: "domain",
      text: t("site.wait_domain", { host: board.domain.host }),
      href: "#dominio",
      action: t("site.wait_domain_action"),
    });
  }
  if (lines.length === 0) return null;
  return (
    <Card>
      <CardTitle icon={<SealCheckIcon size={22} aria-hidden />}>{t("site.waits_title")}</CardTitle>
      <ul className="m-0 flex list-none flex-col p-0">
        {lines.map((line) => (
          <li
            key={line.key}
            className="border-grey-100 flex flex-wrap items-center justify-between gap-3 border-t py-3 first:border-t-0"
          >
            <span className="text-text-primary flex min-w-0 flex-1 basis-64 items-start gap-2 text-sm">
              <span aria-hidden className="bg-warning mt-1.5 size-2 shrink-0 rounded-full" />
              {line.text}
            </span>
            <ButtonLink href={line.href} variant="outline" size="sm" scroll={line.href.startsWith("#")}>
              {line.action}
            </ButtonLink>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** What OneJur builds the site from, and "Montar o site" (MK-056). */
function Build({ board, may, readOnly }: { board: SiteBoardRead; may: boolean; readOnly: boolean }) {
  const stage = siteStage(board);
  const facts = board.facts;
  const pages = writtenPages(board);
  const written = pages.filter((page) => page.content !== null).length;
  const chip =
    stage === "first"
      ? { tone: "neutral" as const, text: t("site.build_chip_first") }
      : stage === "writing"
        ? { tone: "primary" as const, text: t("site.build_chip_writing") }
        : { tone: "success" as const, text: t("site.build_chip_done") };
  const missing = facts
    ? [
        facts.address ? null : t("site.missing_address"),
        facts.phone ? null : t("site.missing_phone"),
        facts.email ? null : t("site.missing_email"),
        facts.registration ? null : t("site.missing_registration"),
      ].filter((one): one is string => one !== null)
    : [];
  const missingText =
    missing.length > 1 ? `${missing.slice(0, -1).join(", ")} ${t("site.and")} ${missing.at(-1)}` : (missing[0] ?? "");
  const agreed = board.members.filter((member) => member.answer === "yes").length;
  const waiting = board.members.filter((member) => member.answer === "none").map((member) => member.name);
  const proposal = board.site?.current_url ? null : proposedSite(board);
  return (
    <Card>
      <CardTitle
        icon={<HammerIcon size={22} aria-hidden />}
        hint={t("site.build_hint")}
        aside={<Chip tone={chip.tone}>{chip.text}</Chip>}
      >
        {t("site.build_title")}
      </CardTitle>
      {stage === "writing" ? (
        <StateLine
          doing={
            pages.length > 0 ? t("site.build_writing", { written, total: pages.length }) : t("site.build_writing_map")
          }
        />
      ) : null}
      {board.site?.note ? (
        <p className="text-text-secondary-dark m-0 text-sm">{t("site.build_note", { note: board.site.note })}</p>
      ) : null}
      {facts ? (
        <dl className="m-0 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Fact name={t("site.fact_brand")}>{facts.logo ? t("site.build_brand") : t("site.build_brand_no_logo")}</Fact>
          <Fact name={t("site.fact_areas")}>
            {facts.areas.length === 0
              ? t("site.build_no_areas")
              : counted("site.build_areas", facts.areas.length, { names: facts.areas.join(", ") })}
          </Fact>
          <Fact name={t("site.fact_contact")}>
            {missing.length === 0 ? (
              t("site.build_contact")
            ) : (
              <span className="flex flex-wrap items-center gap-x-2">
                {t("site.build_contact_missing", { missing: missingText })}
                {may ? (
                  <Link href="/settings/escritorio" className="text-primary font-semibold">
                    {t("site.build_contact_fix")}
                  </Link>
                ) : null}
              </span>
            )}
          </Fact>
          <Fact name={t("site.fact_whatsapp")}>
            {facts.whatsapp ? (
              facts.attendant ? (
                t("site.build_whatsapp_attendant", { attendant: facts.attendant })
              ) : (
                t("site.build_whatsapp")
              )
            ) : (
              <span className="flex flex-wrap items-center gap-x-2">
                {t("site.build_no_whatsapp")}
                {may ? (
                  <Link href="/settings/conexoes" className="text-primary font-semibold">
                    {t("site.build_whatsapp_connect")}
                  </Link>
                ) : null}
              </span>
            )}
          </Fact>
          <Fact name={t("site.fact_team")}>
            {stage === "first" || board.members.length === 0 ? (
              t("site.build_team_first")
            ) : (
              <span className="flex flex-col">
                {t("site.build_team", { agreed, total: board.members.length })}
                {waiting.length > 0 ? (
                  <span className="text-text-muted text-xs">
                    {t("site.build_team_waiting", { names: waiting.join(", ") })}
                  </span>
                ) : null}
              </span>
            )}
          </Fact>
          <Fact name={t("site.fact_vacancies")}>
            {facts.vacancies === 0 ? t("site.build_no_vacancies") : counted("site.build_vacancies", facts.vacancies)}
          </Fact>
        </dl>
      ) : null}
      {readOnly ? (
        <Notice tone="info">{t("site.visit")}</Notice>
      ) : may ? null : (
        <p className="text-text-secondary-dark m-0 text-sm">{t("site.who_publishes")}</p>
      )}
      {readOnly || !may || stage === "writing" ? null : (
        <>
          {stage === "first" ? <p className="text-text-secondary-dark m-0 text-sm">{t("site.build_after")}</p> : null}
          <SiteBuildForm
            again={stage !== "first"}
            note={board.site?.note ?? null}
            known={
              board.site?.current_url
                ? { url: board.site.current_url, from: board.site.current_from ?? "person" }
                : null
            }
            proposal={proposal}
            start={startSiteAction}
            limits={{ note: SITE_LIMITS.note, url: SITE_LIMITS.url }}
            words={marketingIslandWords(["sitef.", "error."])}
          />
        </>
      )}
    </Card>
  );
}

/** The pages of the site, each opening its panel, with where it stands. */
function Pages({ board, address }: { board: SiteBoardRead; address: SiteAddress }) {
  if (board.pages.length === 0) return null;
  const shown = shownPages(board).length;
  return (
    <Card>
      <CardTitle
        icon={<FilesIcon size={22} aria-hidden />}
        hint={t("site.pages_hint")}
        aside={counted("site.pages_count", shown)}
      >
        {t("site.pages_title")}
      </CardTitle>
      <ul className="m-0 flex list-none flex-col p-0">
        {board.pages.map((page) => {
          const standing = pageStanding(page);
          return (
            <li key={page.id} className="border-grey-100 border-t first:border-t-0">
              <Link
                href={siteHref({ ...address, page: page.key, article: null, domain: false })}
                scroll={false}
                aria-label={t("site.page_open", { page: pageName(page) })}
                className="hover:bg-grey-25 flex items-center gap-3 rounded-md px-1 py-3 no-underline"
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-text-primary truncate text-sm font-semibold">{pageName(page)}</span>
                  <span className="text-text-muted truncate text-xs">{page.path}</span>
                </span>
                <span className="text-text-primary flex shrink-0 items-center gap-2 text-sm">
                  <span aria-hidden className={cn("size-2 rounded-full", DOTS[STANDING_TONE[standing]])} />
                  {say(`site.standing_${standing}`)}
                </span>
                <CaretRightIcon size={16} aria-hidden className="text-text-muted shrink-0" />
              </Link>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** The publication (MK-060): what holds it, the OAB's rule, and the one act. */
function Publish({ board, may, address }: { board: SiteBoardRead; may: boolean; address: SiteAddress }) {
  const site = board.site;
  if (!site) return null;
  const stage = siteStage(board);
  const going = publishing(board);
  const changes = changesWaiting(board);
  const down = Boolean(site.taken_down_at);
  if (stage === "published" && !going && !changes) return null;
  if (stage !== "assembled" && stage !== "published") return null;
  const held = publishBlocker(board);
  const withFindings = shownPages(board).filter((page) => page.findings.length > 0);
  const firstFinding = withFindings[0];
  const title = site.published_version > 0 && !down ? t("site.publish_title_changes") : t("site.publish_title");
  const chip = going
    ? { tone: "primary" as const, text: t("site.chip_going") }
    : held
      ? { tone: "neutral" as const, text: t("site.publish_chip_held") }
      : changes
        ? { tone: "warning" as const, text: t("site.publish_chip_changes") }
        : { tone: "warning" as const, text: t("site.publish_chip_ready") };
  const where = (siteAddress(board) ?? "").replace(/^https:\/\//u, "");
  return (
    <Card id="publicar">
      <CardTitle
        icon={<RocketLaunchIcon size={22} aria-hidden />}
        hint={t("site.publish_hint")}
        aside={<Chip tone={chip.tone}>{chip.text}</Chip>}
      >
        {title}
      </CardTitle>
      {going ? (
        <StateLine
          doing={t("site.publishing_line", { version: Math.max(site.publish_asked_version, site.published_version) })}
        />
      ) : null}
      {held === "no_platform_domain" ? <Line tone="grey">{t("site.blocked_domain")}</Line> : null}
      {held === "not_ready" ? <Line tone="primary">{t("site.blocked_writing")}</Line> : null}
      {held === "findings" ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Line tone="warning">{counted("site.blocked_findings", withFindings.length)}</Line>
          {firstFinding ? (
            <ButtonLink
              href={siteHref({ ...address, page: firstFinding.key, article: null, domain: false })}
              variant="outline"
              size="sm"
              scroll={false}
            >
              {t("site.blocked_findings_action")}
            </ButtonLink>
          ) : null}
        </div>
      ) : null}
      {held !== "findings" && held !== "not_ready" ? (
        <>
          <Line tone="success">{t("site.oab_clean")}</Line>
          <p className="text-text-muted m-0 text-xs">{t("site.oab_words")}</p>
        </>
      ) : null}
      {changes && !going ? <p className="text-text-secondary-dark m-0 text-sm">{t("site.changes_line")}</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        {may && !held && !going ? (
          <ConfirmButton
            variant="primary"
            act={{
              key: "publicar",
              label: changes ? t("site.publish_changes") : t("site.publish"),
              title: t("site.publish_confirm_title"),
              line: t("site.publish_confirm_line", { address: where }),
              confirm: t("site.publish_confirm"),
              run: publishSiteAction,
            }}
            words={actsWords()}
          />
        ) : null}
        <a
          href={previewHref("/")}
          target="_blank"
          rel="noopener"
          className={buttonClass("outline", "md", "no-underline")}
        >
          <ArrowSquareOutIcon size={18} aria-hidden />
          {t("site.preview_open")}
        </a>
      </div>
    </Card>
  );
}

/** The firm's own domain (MK-061): the entry to create, where it stands, its e-mail watched. */
function Domain({
  board,
  may,
  readOnly,
  address,
}: {
  board: SiteBoardRead;
  may: boolean;
  readOnly: boolean;
  address: SiteAddress;
}) {
  const domain = board.domain;
  const stage = siteStage(board);
  if (!domain && (stage === "first" || stage === "writing")) return null;
  const label = siteLabel(board);
  /** The site answers at its label only once its version is on the server; before, the label is where it will be. */
  const ours = siteLive(board) && label !== null;
  const words = marketingIslandWords(["sitedom.", "error."]);
  const acts: MenuAct[] = [];
  if (domain && may) {
    acts.push({
      key: "tirar-dominio",
      label: t("site.domain_remove"),
      title: t("site.domain_remove_title"),
      line: t("site.domain_remove_line"),
      confirm: t("site.domain_remove"),
      run: removeDomainAction,
    });
  }
  const chip = domain
    ? domain.state === "live"
      ? { tone: "success" as const, text: t("site.domain_chip_live") }
      : domain.state === "pointing"
        ? { tone: "primary" as const, text: t("site.domain_chip_pointing") }
        : { tone: "warning" as const, text: t("site.domain_chip_waiting") }
    : null;
  const mailMoved =
    domain?.mx_before &&
    domain.mx_now &&
    JSON.stringify([...domain.mx_before].sort()) !== JSON.stringify([...domain.mx_now].sort());
  const changing = Boolean(domain) && address.domain && may;
  return (
    <Card id="dominio">
      <CardTitle
        icon={<LinkIcon size={22} aria-hidden />}
        hint={t("site.domain_hint")}
        aside={
          chip || acts.length > 0 ? (
            <span className="flex items-center gap-2">
              {chip ? <Chip tone={chip.tone}>{chip.text}</Chip> : null}
              {acts.length > 0 ? (
                <ActsMenu
                  label={t("site.domain_more")}
                  icon={MENU}
                  acts={[
                    {
                      key: "trocar",
                      label: t("site.domain_change"),
                      href: siteHref({ ...address, domain: true, page: null, article: null }) + "#dominio",
                    },
                    ...acts,
                  ]}
                  words={actsWords()}
                />
              ) : null}
            </span>
          ) : undefined
        }
      >
        {t("site.domain_title")}
      </CardTitle>
      {!domain ? (
        <>
          {ours ? (
            <p className="text-text-secondary-dark m-0 text-sm">{t("site.domain_on_ours", { address: label ?? "" })}</p>
          ) : board.platform_host ? null : (
            <p className="text-text-secondary-dark m-0 text-sm">{t("site.blocked_domain")}</p>
          )}
          {may && !readOnly ? (
            <SiteDomainForm initial="" save={setDomainAction} cancel={null} most={SITE_LIMITS.host} words={words} />
          ) : (
            <p className="text-text-muted m-0 text-xs">{t("site.domain_none")}</p>
          )}
        </>
      ) : changing ? (
        <SiteDomainForm
          initial={domain.host}
          save={setDomainAction}
          cancel={{ href: siteHref({ ...address, domain: false }), label: t("site.act_back") }}
          most={SITE_LIMITS.host}
          words={words}
        />
      ) : domain.state === "live" ? (
        <Line tone="success">
          <a href={`https://${domain.host}`} target="_blank" rel="noopener" className="text-primary font-semibold">
            {t("site.domain_live", { host: domain.host })}
          </a>
        </Line>
      ) : (
        <>
          <section className="flex flex-col gap-2">
            <h3 className="text-text-primary m-0 text-sm font-bold">
              {domain.dns_provider
                ? t("site.entry_title_at", { provider: domain.dns_provider })
                : t("site.entry_title")}
            </h3>
            <dl className="border-grey-100 m-0 grid grid-cols-1 gap-3 rounded-md border p-3 sm:grid-cols-[auto_auto_minmax(0,1fr)]">
              <Fact name={t("site.entry_type")}>
                <code>CNAME</code>
              </Fact>
              <Fact name={t("site.entry_name")}>
                <code>{siteEntryName(domain.host)}</code>
              </Fact>
              <Fact name={t("site.entry_data")}>
                {label ? <code className="break-all">{label}</code> : t("site.entry_data_soon")}
              </Fact>
            </dl>
            <p className="text-text-muted m-0 text-xs">{t("site.keep_ns")}</p>
          </section>
          {domain.problem === "elsewhere" && domain.seen ? (
            <Line tone="warning">{t("site.domain_elsewhere", { seen: domain.seen })}</Line>
          ) : null}
          {domain.problem === "no_answer" ? <Line tone="grey">{t("site.domain_no_answer")}</Line> : null}
          {domain.problem === "apex" ? <Line tone="warning">{t("site.domain_apex")}</Line> : null}
          {domain.state === "pointing" ? (
            <StateLine doing={t("site.domain_pointing_line")} />
          ) : label ? (
            <p className="text-text-secondary-dark m-0 text-sm">{t("site.domain_waiting_line")}</p>
          ) : null}
        </>
      )}
      {domain && !changing ? (
        <dl className="m-0 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Fact name={t("site.dns_where")}>{domain.dns_provider ?? t("site.dns_unknown")}</Fact>
          <Fact name={t("site.mail_title")}>
            {mailMoved ? (
              <span className="flex items-start gap-2">
                <span aria-hidden className="bg-warning mt-1.5 size-2 shrink-0 rounded-full" />
                {t("site.mail_moved")}
              </span>
            ) : (domain.mx_now ?? domain.mx_before ?? []).length === 0 ? (
              t("site.mail_none")
            ) : (
              t("site.mail_kept")
            )}
          </Fact>
          {domain.checked_at ? (
            <Fact name={t("site.dns_checked_title")}>
              {t("site.domain_checked", { when: moment(domain.checked_at) })}
            </Fact>
          ) : null}
        </dl>
      ) : null}
    </Card>
  );
}

/** What the site brought this month (MK-064): its conversations in the Funil, its open vacancies. */
function Reach({ board }: { board: SiteBoardRead }) {
  if (siteStage(board) !== "published") return null;
  const { contacts, vacancies } = board.reach;
  return (
    <Card>
      <CardTitle icon={<TrendUpIcon size={22} aria-hidden />} hint={t("site.reach_hint")}>
        {t("site.reach_title")}
      </CardTitle>
      <ul className="m-0 flex list-none flex-col p-0">
        <li className="border-grey-100 flex flex-wrap items-center justify-between gap-3 border-t py-3 first:border-t-0">
          <span className="text-text-primary text-sm">
            {contacts === 0 ? t("site.reach_leads_none") : counted("site.reach_leads", contacts)}
          </span>
          <Link href="/marketing/funil" className="text-primary text-sm font-semibold">
            {t("site.reach_funnel")}
          </Link>
        </li>
        <li className="border-grey-100 flex flex-wrap items-center justify-between gap-3 border-t py-3">
          <span className="text-text-primary text-sm">
            {vacancies === 0 ? t("site.reach_jobs_none") : counted("site.reach_jobs", vacancies)}
          </span>
          <Link href="/equipe/vagas" className="text-primary text-sm font-semibold">
            {t("site.reach_team")}
          </Link>
        </li>
      </ul>
    </Card>
  );
}

const SHOWN_GROUPS: readonly DiagnosisGroup[] = ["bloqueia", "corrigir", "melhorar"];

/** A site read as Google and the AI search engines read it (MK-055): the firm's own before, OneJur's once live. */
function Diagnosis({ board, may, readOnly }: { board: SiteBoardRead; may: boolean; readOnly: boolean }) {
  const ours = siteStage(board) === "published" && siteLive(board);
  const of = ours ? "onejur" : "current";
  const latest = latestDiagnosis(board, of);
  const result = latest?.state === "done" ? latest.result : null;
  const chip = !latest
    ? null
    : latest.state === "waiting"
      ? { tone: "primary" as const, text: t("site.diag_chip_reading") }
      : latest.state === "failed" || result?.verdict === "unreachable"
        ? {
            tone: "error" as const,
            text: latest.state === "failed" ? t("site.diag_chip_failed") : t("site.diag_chip_unreachable"),
          }
        : result?.verdict === "ready"
          ? { tone: "success" as const, text: t("site.diag_chip_ready") }
          : { tone: "warning" as const, text: t("site.diag_chip_not_ready") };
  const initial = ours
    ? (siteAddress(board) ?? "")
    : (latest?.url ?? board.site?.current_url ?? proposedSite(board)?.url ?? "");
  const asks = may && !readOnly && latest?.state !== "waiting";
  const form = asks ? (
    <SiteDiagnosisForm
      initial={initial.replace(/^https?:\/\//u, "")}
      ask={askDiagnosisAction}
      most={SITE_LIMITS.url}
      words={marketingIslandWords(["sitediag.", "error."])}
    />
  ) : null;
  return (
    <Card>
      <CardTitle
        icon={<MagnifyingGlassIcon size={22} aria-hidden />}
        hint={t("site.diag_hint")}
        aside={chip ? <Chip tone={chip.tone}>{chip.text}</Chip> : undefined}
      >
        {ours ? t("site.diag_title") : t("site.diag_title_current")}
      </CardTitle>
      {!latest ? (
        <>
          <EmptyState
            icon={<MagnifyingGlassIcon size={32} aria-hidden />}
            title={t("site.diag_empty_title")}
            line={t("site.diag_empty_line")}
          />
          {form}
        </>
      ) : (
        <>
          {latest.state === "waiting" ? <StateLine doing={t("site.diag_reading", { url: latest.url })} /> : null}
          {latest.state === "failed" || result?.verdict === "unreachable" ? (
            <Notice tone="warning">{t("site.diag_failed")}</Notice>
          ) : null}
          {result && result.verdict !== "unreachable" ? (
            <>
              <p className="text-text-muted m-0 text-xs">
                {t("site.diag_read", {
                  url: latest.url.replace(/^https?:\/\//u, ""),
                  pages: counted("site.diag_pages", result.pagesRead),
                  when: moment(latest.checked_at),
                })}
              </p>
              {result.counts.bloqueia + result.counts.corrigir === 0 ? (
                <Line tone="success">{t("site.diag_nothing")}</Line>
              ) : null}
              {SHOWN_GROUPS.map((group) => {
                const findings = result.findings.filter((finding) => finding.group === group);
                if (findings.length === 0) return null;
                const tone = group === "bloqueia" ? "error" : group === "corrigir" ? "warning" : "grey";
                return (
                  <section key={group} className="flex flex-col gap-1.5">
                    <h3 className="text-text-primary m-0 text-sm font-bold">{say(`site.diag_group_${group}`)}</h3>
                    {findings.slice(0, 3).map((finding) => (
                      <Line key={finding.id} tone={tone}>
                        {finding.title}
                      </Line>
                    ))}
                    {findings.length > 3 ? (
                      <p className="text-text-muted m-0 pl-4 text-xs">
                        {counted("site.diag_more", findings.length - 3)}
                      </p>
                    ) : null}
                  </section>
                );
              })}
              <DiagnosisMeasuresPart result={result} />
            </>
          ) : null}
          {ours ? <p className="text-text-muted m-0 text-xs">{t("site.diag_weekly")}</p> : null}
          {form}
        </>
      )}
    </Card>
  );
}

const VERDICT_TONE: Record<NonNullable<DiagnosisMeasure["verdict"]>, DotTone> = {
  good: "success",
  needs_improvement: "warning",
  poor: "error",
};

/** A line with its value on the right, or under it on a phone. */
function ValueLine({ tone, value, children }: { tone: DotTone; value: string; children: React.ReactNode }) {
  return (
    <p className="text-text-primary m-0 flex flex-wrap items-start gap-x-2 text-sm">
      <span aria-hidden className={cn("mt-1.5 size-2 shrink-0 rounded-full", DOTS[tone])} />
      <span className="min-w-0 flex-1">{children}</span>
      <span className="text-text-secondary-dark w-full pl-4 sm:w-auto sm:pl-0">{value}</span>
    </p>
  );
}

/**
 * What a reading says beyond its findings (MK-055): Google's three measures on a phone by Google's own limits, the
 * accessibility, the AI robots as the firm's choice, and what did not run. Never a score, never a zero for what
 * Google did not measure.
 */
function DiagnosisMeasuresPart({ result }: { result: DiagnosisResult }) {
  const read = diagnosisMeasures(result);
  return (
    <>
      <section className="flex flex-col gap-1.5">
        <div className="flex items-center gap-1">
          <h3 className="text-text-primary m-0 text-sm font-bold">{t("site.diag_speed_title")}</h3>
          <InfoHint
            text={t("site.diag_speed_limits")}
            openLabel={t("site.diag_speed_open")}
            closeLabel={t("site.diag_speed_close")}
          />
        </div>
        {read.metrics.length > 0 ? (
          <>
            {read.metrics.map((measure) => (
              <ValueLine
                key={measure.key}
                tone={measure.verdict ? VERDICT_TONE[measure.verdict] : "grey"}
                value={
                  measure.verdict
                    ? `${measureText(measure)} · ${t(`site.diag_verdict_${measure.verdict}`)}`
                    : measureText(measure)
                }
              >
                {t(`site.diag_metric_${measure.key}`)}
              </ValueLine>
            ))}
            <p className="text-text-muted m-0 pl-4 text-xs">
              {read.basis === "lab" ? t("site.diag_speed_lab") : t("site.diag_speed_field")}
            </p>
          </>
        ) : (
          <Line tone="grey">{read.speedLimited ? t("site.diag_speed_limit") : t("site.diag_speed_none")}</Line>
        )}
      </section>
      <section className="flex flex-col gap-1.5">
        <h3 className="text-text-primary m-0 text-sm font-bold">{t("site.diag_access_title")}</h3>
        {read.accessibility === null ? (
          <Line tone="grey">{t("site.diag_access_none")}</Line>
        ) : read.accessibility.length === 0 ? (
          <Line tone="success">{t("site.diag_access_clean")}</Line>
        ) : (
          <>
            {read.accessibility.slice(0, 5).map((audit) => (
              <ValueLine
                key={audit.title}
                tone="warning"
                value={audit.items > 0 ? counted("site.diag_access_items", audit.items) : ""}
              >
                {audit.title}
              </ValueLine>
            ))}
            {read.accessibility.length > 5 ? (
              <p className="text-text-muted m-0 pl-4 text-xs">
                {counted("site.diag_more", read.accessibility.length - 5)}
              </p>
            ) : null}
          </>
        )}
      </section>
      <Line tone="grey">{read.blocksAi ? t("site.diag_ai_blocked") : t("site.diag_ai_open")}</Line>
      {read.notChecked.length > 0 ? (
        <section className="flex flex-col gap-1.5">
          <h3 className="text-text-primary m-0 text-sm font-bold">{t("site.diag_unchecked_title")}</h3>
          {read.notChecked.slice(0, 5).map((item) => (
            <Line key={item.what} tone="grey">
              {t("site.diag_unchecked_line", { what: item.what, why: item.why })}
            </Line>
          ))}
        </section>
      ) : null}
    </>
  );
}

/** The articles (MK-059): each with where it stands for this person, and the subjects the attendance asked. */
function Articles({
  board,
  may,
  readOnly,
  address,
}: {
  board: SiteBoardRead;
  may: boolean;
  readOnly: boolean;
  address: SiteAddress;
}) {
  const stage = siteStage(board);
  if (stage === "first" || stage === "writing") return null;
  const authors = board.members
    .filter((member) => member.answer === "yes")
    .map((member) => ({ id: member.user_id, name: member.name }));
  const yours = board.articles.filter((article) => article.state === "waiting" && article.author_id === board.me);
  const topicWords = marketingIslandWords(["sitetop.", "error."]);
  return (
    <>
      <Card>
        <CardTitle
          icon={<ArticleIcon size={22} aria-hidden />}
          hint={t("site.articles_hint")}
          aside={
            yours.length > 0 ? (
              <Chip tone="warning">{counted("site.articles_chip_yours", yours.length)}</Chip>
            ) : undefined
          }
        >
          {t("site.articles_title")}
        </CardTitle>
        {board.articles.length === 0 ? (
          <EmptyState
            icon={<ArticleIcon size={32} aria-hidden />}
            title={t("site.articles_empty_title")}
            line={t("site.articles_empty_line")}
          />
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {board.articles.map((article) => (
              <ArticleRow
                key={article.id}
                article={article}
                board={board}
                may={may && !readOnly}
                address={address}
                authors={authors}
              />
            ))}
          </ul>
        )}
      </Card>
      <Card>
        <CardTitle icon={<ChatsCircleIcon size={22} aria-hidden />} hint={t("site.topics_hint")}>
          {t("site.topics_title")}
        </CardTitle>
        {board.topics.length === 0 ? (
          <EmptyState
            icon={<ChatsCircleIcon size={32} aria-hidden />}
            title={t("site.topics_empty_title")}
            line={t("site.topics_empty_line")}
          />
        ) : (
          <>
            {authors.length === 0 ? <Notice tone="info">{t("site.topics_no_author")}</Notice> : null}
            <ul className="m-0 flex list-none flex-col p-0">
              {board.topics.map((topic) => (
                <li
                  key={`${topic.area_id}-${topic.key}`}
                  className="border-grey-100 flex flex-wrap items-center justify-between gap-3 border-t py-3 first:border-t-0"
                >
                  <span className="flex min-w-0 flex-1 basis-64 flex-col">
                    <span className="text-text-primary text-sm font-semibold">{topic.title}</span>
                    <span className="text-text-muted text-xs">
                      {counted("site.topic_asked", topic.asked, { area: topic.area_name })}
                    </span>
                  </span>
                  {may && !readOnly ? (
                    <span className="flex flex-wrap items-center gap-2">
                      <SiteTopicAsk
                        label={topic.title}
                        authors={authors}
                        me={board.me}
                        ask={askArticleAction.bind(null, topic.area_id, topic.key)}
                        words={topicWords}
                      />
                      <ActsMenu
                        label={t("site.topic_more")}
                        icon={MENU}
                        acts={[
                          {
                            key: `deixar-${topic.key}`,
                            label: t("site.topic_dismiss"),
                            title: t("site.topic_dismiss_title"),
                            line: t("site.topic_dismiss_line"),
                            confirm: t("site.topic_dismiss"),
                            run: dismissTopicAction.bind(null, topic.area_id, topic.key),
                          },
                        ]}
                        words={actsWords()}
                      />
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
    </>
  );
}

function ArticleRow({
  article,
  board,
  may,
  address,
  authors,
}: {
  article: SiteArticleRead;
  board: SiteBoardRead;
  may: boolean;
  address: SiteAddress;
  authors: { id: string; name: string }[];
}) {
  const standing = articleStanding(article, board.me);
  const author = article.author_name ?? t("site.article_author_unknown");
  const tone: Record<typeof standing, DotTone> = {
    live: "success",
    next: "success",
    yours: "warning",
    waiting: "grey",
    failed: "error",
    writing: "primary",
  };
  const acts: MenuAct[] = [];
  if (may) {
    if (article.state !== "approved") {
      for (const other of authors.filter((one) => one.id !== article.author_id)) {
        acts.push({
          key: `passar-${other.id}`,
          label: t("site.article_give_to", { name: other.name }),
          title: t("site.article_give_title", { name: other.name }),
          line: t("site.article_give_line", { name: other.name }),
          confirm: t("site.act_confirm"),
          run: articleAuthorAction.bind(null, article.id, other.id),
        });
      }
    }
    const live = article.state === "approved";
    acts.push({
      key: "desistir",
      label: live ? t("site.article_withdraw_live") : t("site.article_withdraw"),
      title: live ? t("site.article_withdraw_live_title") : t("site.article_withdraw_title"),
      line: live ? t("site.article_withdraw_live_line") : t("site.article_withdraw_line"),
      confirm: live ? t("site.article_withdraw_live") : t("site.article_withdraw"),
      run: withdrawArticleAction.bind(null, article.id),
    });
  }
  return (
    <li className="border-grey-100 flex items-center gap-2 border-t first:border-t-0">
      <Link
        href={siteHref({ ...address, article: article.id, page: null, domain: false })}
        scroll={false}
        className="hover:bg-grey-25 flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 rounded-md px-1 py-3 no-underline"
      >
        <span className="flex min-w-0 flex-1 basis-56 flex-col">
          <span className="text-text-primary text-sm font-semibold">{article.title ?? article.question}</span>
          <span className="text-text-muted text-xs">{[article.area_name, author].filter(Boolean).join(" · ")}</span>
        </span>
        <span className="text-text-primary flex shrink-0 items-center gap-2 text-sm">
          <span aria-hidden className={cn("size-2 rounded-full", DOTS[tone[standing]])} />
          {say(`site.article_state_${standing}`, { author })}
        </span>
      </Link>
      {acts.length > 0 ? <ActsMenu label={t("site.article_more")} icon={MENU} acts={acts} words={actsWords()} /> : null}
    </li>
  );
}

export default async function SitePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const address = siteAddressOf(await searchParams);
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readSiteBoard(claims).catch(() => null);
  const header = <PageHeader title={t("site.title")} hint={t("site.hint")} aside={<LiveLine words={liveWords()} />} />;
  const tabs = <MarketingTabs current="site" area={null} month={null} />;
  if (!read?.viewer.ok || !read.board) {
    return (
      <>
        {header}
        {tabs}
        <CardFailed what={t("site.what")} />
      </>
    );
  }
  const board = read.board;
  const readOnly = Boolean(read.viewer.visit);
  const may = board.may.publish && !readOnly;
  const stage = siteStage(board);
  const closeHref = siteHref({ ...address, page: null, article: null });
  const openedPage = address.page ? (board.pages.find((page) => page.key === address.page) ?? null) : null;
  const openedArticle = address.article
    ? (board.articles.find((article) => article.id === address.article) ?? null)
    : null;
  const early = stage === "first" || stage === "writing";

  return (
    <>
      {header}
      {tabs}
      {readOnly ? null : <Waits board={board} address={address} />}
      {early ? (
        <>
          <Build board={board} may={may} readOnly={readOnly} />
          {stage === "writing" ? <Pages board={board} address={address} /> : null}
          <Diagnosis board={board} may={may} readOnly={readOnly} />
        </>
      ) : (
        <>
          <Where board={board} may={may} />
          <Publish board={board} may={may} address={address} />
          {stage === "published" ? <Domain board={board} may={may} readOnly={readOnly} address={address} /> : null}
          {stage === "published" ? <Reach board={board} /> : null}
          <Pages board={board} address={address} />
          <Articles board={board} may={may} readOnly={readOnly} address={address} />
          {stage === "assembled" ? <Domain board={board} may={may} readOnly={readOnly} address={address} /> : null}
          <Diagnosis board={board} may={may} readOnly={readOnly} />
          <Build board={board} may={may} readOnly={readOnly} />
        </>
      )}
      {openedPage ? (
        <SitePagePanel
          key={`${openedPage.id}-${openedPage.written_at ?? ""}-${openedPage.rewrite_at ?? ""}-${openedPage.title}`}
          page={openedPage}
          name={pageName(openedPage)}
          may={may}
          previewHref={previewHref(openedPage.path)}
          closeHref={closeHref}
          actions={{
            head: savePageHeadAction.bind(null, openedPage.id),
            hidden: setPageHiddenAction.bind(null, openedPage.id),
            rewrite: rewritePageAction.bind(null, openedPage.id),
          }}
          limits={{ title: SITE_LIMITS.title, description: SITE_LIMITS.description, request: SITE_LIMITS.request }}
          words={marketingIslandWords(PAGE_HEADS)}
        />
      ) : null}
      {openedArticle ? (
        <SiteArticlePanel
          key={`${openedArticle.id}-${openedArticle.state}-${openedArticle.hash ?? ""}`}
          article={openedArticle}
          mine={openedArticle.author_id === board.me && board.may.sign && !readOnly}
          authorName={openedArticle.author_name ?? t("site.article_author_unknown")}
          approvedOn={openedArticle.approved_at ? day(openedArticle.approved_at) : null}
          closeHref={closeHref}
          decide={decideArticleAction.bind(null, openedArticle.id)}
          limits={SITE_LIMITS.returnNote}
          words={marketingIslandWords(ARTICLE_HEADS)}
        />
      ) : null}
      <LiveTopics topics={["site"]} />
    </>
  );
}
