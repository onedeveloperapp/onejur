// The firm's site as its screen reads it (parity MK-055 to MK-064): api.site_board's answer, and the rules the screen
// shows by. Pure, so the page, its tests and the islands say the same: where the site stands, what holds a publication,
// what waits for this person and in what order, where each page and article stands, and the address of each panel.
import { PUBLICITY_LINES, type PublicityCode } from "@onejur/rules/publicity";

export type SiteStage = "first" | "writing" | "assembled" | "published";
export type SitePageRole = "inicio" | "area" | "equipe" | "contato" | "vagas" | "artigos" | "privacidade";
export type SiteBlock =
  | { key: string; kind: "text"; heading: string | null; paragraphs: string[] }
  | { key: string; kind: "steps"; heading: string; steps: { title: string; text: string }[] }
  | { key: string; kind: "questions"; heading: string; items: { question: string; answer: string }[] };
/** What the OAB's rule found in a page or an article (@onejur/site's CopyFinding): the code, its article, the words. */
export interface SiteFinding {
  code: PublicityCode;
  article: string;
  excerpt: string;
  /** The part it was found in: title, description, heading, lead, a block's key, a section. */
  where: string;
}

export interface SitePageRead {
  id: string;
  key: string;
  role: SitePageRole;
  ref: string | null;
  path: string;
  title: string;
  description: string;
  head_by: "onejur" | "person";
  hidden: boolean;
  content: { heading: string; lead: string; blocks: SiteBlock[]; summary: string | null } | null;
  state: "waiting" | "written" | "failed";
  findings: SiteFinding[];
  written_at: string | null;
  rewrite_block: string | null;
  rewrite_request: string | null;
  rewrite_at: string | null;
  area_name: string | null;
}

export interface SiteMemberRead {
  user_id: string;
  name: string;
  function: "socio" | "advogado";
  oab: string | null;
  answer: "yes" | "no" | "none";
  title: string | null;
  show_photo: boolean;
  asked_at: string | null;
}

export interface SiteArticleRead {
  id: string;
  state: "writing" | "waiting" | "approved" | "failed";
  area_id: string | null;
  area_name: string | null;
  question: string;
  asked: number;
  author_id: string;
  author_name: string | null;
  slug: string | null;
  title: string | null;
  description: string | null;
  answer: string | null;
  sections: { question: string; answer: string }[];
  sources: { name: string; date: string }[];
  findings: SiteFinding[];
  return_note: string | null;
  written_at: string | null;
  approved_at: string | null;
  published_version: number | null;
  hash: string | null;
}

export interface SiteTopicRead {
  area_id: string;
  area_name: string;
  key: string;
  title: string;
  asked: number;
  examples: string[];
  read_to: string;
}

export interface SiteDomainRead {
  id: string;
  host: string;
  state: "waiting" | "pointing" | "live";
  dns_provider: string | null;
  mx_before: string[] | null;
  mx_now: string[] | null;
  seen: string | null;
  problem: "elsewhere" | "apex" | "no_answer" | null;
  checked_at: string | null;
  next_check_at: string | null;
  pointing_at: string | null;
  live_at: string | null;
  created_at: string;
}

export type DiagnosisGroup = "bloqueia" | "corrigir" | "melhorar" | "escolha";
export interface DiagnosisFinding {
  id: string;
  group: DiagnosisGroup;
  title: string;
  why?: string;
  fix?: string;
  occurrences?: { page: string | null; url: string | null; evidence: string }[];
}
export interface DiagnosisMetric {
  value: number | null;
  verdict: "good" | "needs_improvement" | "poor" | null;
}
export interface DiagnosisResult {
  url: string;
  origin: string | null;
  checkedAt: string;
  verdict: "ready" | "not_ready" | "unreachable";
  counts: Record<DiagnosisGroup, number>;
  findings: DiagnosisFinding[];
  speed: unknown[];
  accessibility: unknown[];
  crawlers: unknown[];
  pagesRead: number;
  notChecked?: unknown[];
}
export interface SiteDiagnosisRead {
  id: string;
  url: string;
  of: "current" | "onejur";
  state: "waiting" | "done" | "failed";
  result: DiagnosisResult | null;
  problem: string | null;
  checked_at: string | null;
  created_at: string;
}

export interface SiteBoardRead {
  site: {
    stage: SiteStage;
    subdomain: string;
    note: string | null;
    current_url: string | null;
    current_from: "profile" | "email" | "person" | null;
    build_asked_at: string | null;
    publish_asked_version: number;
    published_version: number;
    published_at: string | null;
    synced_version: number;
    synced_at: string | null;
    changed_at: string | null;
    taken_down_at: string | null;
  } | null;
  may: { publish: boolean; sign: boolean };
  me: string;
  platform_host: string | null;
  proposal: { profile: string | null; email_domains: string[] };
  pages: SitePageRead[];
  members: SiteMemberRead[];
  articles: SiteArticleRead[];
  topics: SiteTopicRead[];
  domain: SiteDomainRead | null;
  diagnoses: SiteDiagnosisRead[];
  facts: {
    logo: boolean;
    address: boolean;
    phone: boolean;
    email: boolean;
    registration: string | null;
    whatsapp: boolean;
    attendant: string | null;
    areas: string[];
    team: number;
    vacancies: number;
  } | null;
  reach: { contacts: number; vacancies: number };
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The board as the database answered it, or null when there is none (no firm, or not the reader's). */
export function siteBoardOf(raw: unknown): SiteBoardRead | null {
  if (!isObject(raw) || !isObject(raw.may) || !Array.isArray(raw.pages)) return null;
  return raw as unknown as SiteBoardRead;
}

/** Where the site stands; before the first ask, "first". */
export const siteStage = (board: SiteBoardRead): SiteStage => board.site?.stage ?? "first";

/**
 * Whether the site is still in its first steps: nothing asked, or OneJur writing a site that was never on the air. A
 * site that was published keeps where it is, its publication and its domain in sight while OneJur writes a page (one
 * added after it, or the pages of a site taken down), so the person still reads that it is off the air and publishes.
 */
export function siteEarly(board: SiteBoardRead): boolean {
  const stage = siteStage(board);
  return stage === "first" || (stage === "writing" && (board.site?.published_version ?? 0) === 0);
}

/** The address the site answers at once published: the firm's domain when live, else its label on the platform's. */
export function siteAddress(board: SiteBoardRead): string | null {
  if (board.domain?.state === "live") return `https://${board.domain.host}`;
  if (!board.site || !board.platform_host) return null;
  return `https://${board.site.subdomain}.${board.platform_host}`;
}

/** The site's label on the platform's domain, the name the firm's www points to. */
export const siteLabel = (board: SiteBoardRead): string | null =>
  board.site && board.platform_host ? `${board.site.subdomain}.${board.platform_host}` : null;

/** Whether the version published is on the server's disk and answers. */
export const siteLive = (board: SiteBoardRead): boolean =>
  Boolean(
    board.site &&
    board.site.published_version > 0 &&
    !board.site.taken_down_at &&
    board.site.synced_version === board.site.published_version,
  );

/** The pages a visitor sees, OneJur's words or the code's. */
export const shownPages = (board: SiteBoardRead): SitePageRead[] => board.pages.filter((page) => !page.hidden);

/** The pages OneJur writes (the privacy page is the code's), shown on the site. */
export const writtenPages = (board: SiteBoardRead): SitePageRead[] =>
  shownPages(board).filter((page) => page.role !== "privacidade");

export type PublishBlocker = "no_platform_domain" | "not_ready" | "findings" | null;

/** What holds a publication, in the database's order (api.site_publish): the same words before the press as after. */
export function publishBlocker(board: SiteBoardRead): PublishBlocker {
  if (!board.platform_host) return "no_platform_domain";
  const pages = writtenPages(board);
  if (pages.length === 0 || pages.some((page) => page.content === null)) return "not_ready";
  if (shownPages(board).some((page) => page.findings.length > 0)) return "findings";
  return null;
}

/** Whether a change made after the last publication waits for one. */
export const changesWaiting = (board: SiteBoardRead): boolean =>
  Boolean(board.site && board.site.published_version > 0 && board.site.changed_at && !board.site.taken_down_at);

/** Whether a publication is on its way: asked, not built or not yet on the server. */
export const publishing = (board: SiteBoardRead): boolean =>
  Boolean(
    board.site &&
    !board.site.taken_down_at &&
    (board.site.publish_asked_version > board.site.published_version ||
      (board.site.published_version > 0 && board.site.synced_version < board.site.published_version)),
  );

export type PageStanding = "hidden" | "code" | "failed" | "rewriting" | "writing" | "findings" | "written";

/** Where one page stands, for its line. */
export function pageStanding(page: SitePageRead): PageStanding {
  if (page.hidden) return "hidden";
  if (page.role === "privacidade") return "code";
  if (page.rewrite_request) return "rewriting";
  if (page.state === "failed") return "failed";
  if (page.content === null) return "writing";
  if (page.findings.length > 0) return "findings";
  return "written";
}

export type ArticleStanding = "writing" | "failed" | "yours" | "waiting" | "next" | "live";

/** Where one article stands for this person. */
export function articleStanding(article: SiteArticleRead, me: string): ArticleStanding {
  if (article.state === "writing") return "writing";
  if (article.state === "failed") return "failed";
  if (article.state === "waiting") return article.author_id === me ? "yours" : "waiting";
  return article.published_version ? "live" : "next";
}

/** The findings by the line of the check a lawyer reads (the catalog's check.<key>), in its order: the words found. */
export function findingLines(
  findings: readonly SiteFinding[],
): { key: string; article: string; found: { excerpt: string; where: string }[] }[] {
  return PUBLICITY_LINES.map((line) => ({
    key: line.key,
    article: line.article,
    found: findings
      .filter((finding) => line.codes.includes(finding.code))
      .map((finding) => ({ excerpt: finding.excerpt, where: finding.where })),
  })).filter((line) => line.found.length > 0);
}

/** The mail providers whose domain is never a firm's site, though the team's e-mail is there. */
const MAIL_PROVIDERS = new Set([
  "gmail.com",
  "googlemail.com",
  "hotmail.com",
  "hotmail.com.br",
  "outlook.com",
  "outlook.com.br",
  "live.com",
  "msn.com",
  "yahoo.com",
  "yahoo.com.br",
  "icloud.com",
  "me.com",
  "uol.com.br",
  "bol.com.br",
  "terra.com.br",
  "ig.com.br",
  "proton.me",
  "protonmail.com",
]);

/**
 * The site OneJur takes for the firm's own, as a question: the one in the firm's record, else the domain of the team's
 * e-mail when it is the firm's own (never a mail provider's, never a reserved one). Null when it knows none.
 */
export function proposedSite(board: SiteBoardRead): { url: string; from: "profile" | "email" } | null {
  const profile = board.proposal.profile?.trim();
  if (profile) return { url: /^https?:\/\//iu.test(profile) ? profile : `https://${profile}`, from: "profile" };
  const domain = board.proposal.email_domains.find(
    (one) => one && !MAIL_PROVIDERS.has(one) && !/\.(?:test|example|invalid|localhost)$/u.test(one),
  );
  return domain ? { url: `https://www.${domain.replace(/^www\./u, "")}`, from: "email" } : null;
}

/** The latest reading of a site: the one waiting first, else the latest done or failed. */
export function latestDiagnosis(board: SiteBoardRead, of: "current" | "onejur"): SiteDiagnosisRead | null {
  const mine = board.diagnoses.filter((one) => one.of === of);
  return mine.find((one) => one.state === "waiting") ?? mine[0] ?? null;
}

/** A source's date as people read it: 22/12/2014, 12/2014 or 2014; what is not a date stays as written. */
export function sourceDate(date: string): string {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(date.trim());
  if (day) return `${day[3]}/${day[2]}/${day[1]}`;
  const month = /^(\d{4})-(\d{2})$/u.exec(date.trim());
  if (month) return `${month[2]}/${month[1]}`;
  return date.trim();
}

/** One of Google's three measures on a phone, judged by Google's own limits. */
export interface DiagnosisMeasure {
  key: "lcp" | "inp" | "cls";
  value: number;
  verdict: DiagnosisMetric["verdict"];
}

/** What a reading says beyond its findings: Google's measures, the accessibility, the AI robots, what did not run. */
export interface DiagnosisMeasures {
  /** The phone's measures: the real visits of 28 days when Google has them, else its lab test (no touch there). */
  metrics: DiagnosisMeasure[];
  basis: "page" | "origin" | "lab" | null;
  /** Google refused the test by its quota: the next reading may measure. */
  speedLimited: boolean;
  /** Null when Google did not read the accessibility: never a zero. */
  accessibility: { title: string; items: number }[] | null;
  /** A robot of an AI search is kept out: the firm's choice, never an error. */
  blocksAi: boolean;
  notChecked: { what: string; why: string }[];
}

const objectOf = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const numberOf = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const textOf = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value : null);
const VERDICTS = new Set(["good", "needs_improvement", "poor"]);

/**
 * The measures of a reading as the screen says them (MK-055): never a score from 0 to 100, and nothing drawn of what
 * Google did not measure. The phone's report comes first; a desktop one only stands in when there is no phone's.
 */
export function diagnosisMeasures(result: DiagnosisResult): DiagnosisMeasures {
  const speeds = listOf(result.speed).map(objectOf);
  const phone = speeds.find((one) => one.strategy === "mobile") ?? speeds[0] ?? {};
  const basis = phone.basis === "page" || phone.basis === "origin" || phone.basis === "lab" ? phone.basis : null;
  const metrics: DiagnosisMeasure[] = [];
  const add = (key: DiagnosisMeasure["key"], raw: unknown) => {
    const read = objectOf(raw);
    const value = numberOf(read.value);
    if (value === null) return;
    const verdict = VERDICTS.has(read.verdict as string) ? (read.verdict as DiagnosisMeasure["verdict"]) : null;
    metrics.push({ key, value, verdict });
  };
  const field = objectOf(phone.field);
  const lab = objectOf(phone.lab);
  if (basis === "page" || basis === "origin") {
    add("lcp", field.lcp);
    add("inp", field.inp);
    add("cls", field.cls);
  } else if (basis === "lab") {
    add("lcp", lab.lcp);
    add("cls", lab.cls);
  }
  const audits = listOf(result.accessibility).map(objectOf);
  const phoneAudit = audits.find((one) => one.strategy === "mobile") ?? audits[0] ?? null;
  const accessibility =
    phoneAudit === null
      ? null
      : listOf(phoneAudit.failed).flatMap((raw) => {
          const audit = objectOf(raw);
          const title = textOf(audit.title);
          return title ? [{ title, items: Math.max(0, Math.trunc(numberOf(audit.items) ?? 0)) }] : [];
        });
  const blocksAi = listOf(result.crawlers).some((raw) => {
    const crawler = objectOf(raw);
    return ["search", "user", "training"].includes(crawler.purpose as string) && crawler.choice === "blocked";
  });
  const notChecked = listOf(result.notChecked).flatMap((raw) => {
    const item = objectOf(raw);
    const what = textOf(item.what);
    const why = textOf(item.why);
    return what && why ? [{ what, why }] : [];
  });
  return {
    metrics,
    basis: metrics.length > 0 ? basis : null,
    speedLimited: metrics.length === 0 && phone.outcome === "limit",
    accessibility,
    blocksAi,
    notChecked,
  };
}

/** A measure in the units people read: seconds for the screen, milliseconds for a touch, the stability bare. */
export function measureText(measure: DiagnosisMeasure): string {
  if (measure.key === "cls") return measure.value.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  if (measure.key === "inp") return `${Math.round(measure.value)} ms`;
  return `${(measure.value / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} s`;
}

/** What waits for this person, in the order of the work: their yes to appear, an article to sign, a publication. */
export interface SiteWaits {
  member: boolean;
  articles: SiteArticleRead[];
  publish: boolean;
  domainEntry: boolean;
}

export function siteWaits(board: SiteBoardRead): SiteWaits {
  const stage = siteStage(board);
  const me = board.members.find((member) => member.user_id === board.me);
  return {
    member: stage !== "first" && me?.answer === "none",
    articles: board.articles.filter((article) => article.state === "waiting" && article.author_id === board.me),
    publish:
      board.may.publish &&
      ((stage === "assembled" && publishBlocker(board) !== "not_ready") ||
        (stage === "published" && changesWaiting(board))),
    domainEntry: board.may.publish && board.domain?.state === "waiting" && Boolean(board.platform_host),
  };
}

// ---------- The address of the screen ----------

export interface SiteAddress {
  /** A page's panel open, by its key. */
  page: string | null;
  /** An article's panel open, by its id. */
  article: string | null;
  /** The form of the firm's own domain open, to change it. */
  domain: boolean;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const KEY = /^[a-z0-9-]{1,80}$/u;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? null;

export function siteAddressOf(params: Record<string, string | string[] | undefined>): SiteAddress {
  const page = one(params.pagina);
  const article = one(params.artigo);
  return {
    page: page && KEY.test(page) ? page : null,
    article: article && UUID.test(article) ? article : null,
    domain: one(params.dominio) === "1",
  };
}

export function siteHref(change: Partial<SiteAddress> = {}): string {
  const query = new URLSearchParams();
  if (change.page) query.set("pagina", change.page);
  if (change.article) query.set("artigo", change.article);
  if (change.domain) query.set("dominio", "1");
  return query.size > 0 ? `/marketing/site?${query.toString()}` : "/marketing/site";
}

/** The site's own addresses kept inside the preview: "/areas/x" opens "<prefix>/areas/x"; another site's stays. */
export const insidePreview = (html: string, prefix: string): string =>
  html.replace(/(\s(?:href|src)=")\/(?!\/)/gu, `$1${prefix}/`);

/** The preview's address of a page of the site. */
export const previewHref = (path: string): string => `/marketing/site/previa${path === "/" ? "" : path}`;

/** The limits of what a person writes, the database's (api.site_*): the forms say the same numbers. */
export const SITE_LIMITS = {
  note: 1000,
  title: 60,
  description: 155,
  request: { min: 3, max: 600 },
  returnNote: { min: 3, max: 600 },
  memberTitle: { min: 2, max: 40 },
  host: 253,
  url: 300,
} as const;

// ---------- A lawyer's own card (/settings/atuacao, MK-058) ----------

export interface SiteMemberCard {
  /** Whether the firm asked OneJur for its site: before that, the card is not drawn. */
  asked: boolean;
  answer: "yes" | "no" | "none";
  title: string | null;
  show_photo: boolean;
  area_ids: string[];
  agreed_at: string | null;
  withdrawn_at: string | null;
  function: "socio" | "advogado";
  has_photo: boolean;
  has_bar: boolean;
  visit: boolean;
  areas: { id: string; name: string }[];
}

export function siteMemberOf(raw: unknown): SiteMemberCard | null {
  if (!isObject(raw) || typeof raw.answer !== "string" || !Array.isArray(raw.areas)) return null;
  return raw as unknown as SiteMemberCard;
}
