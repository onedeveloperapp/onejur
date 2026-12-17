// The work of the firm's site (docs/PLANO.md 4.5, F12; parity MK-055 to MK-061): the map kept in step with the facts,
// each page and article written by OneJur's AI and checked by the OAB's rule, the version a person published built
// into one ZIP of the firm, written to the edge's folder where the server has one, the site read as Google reads it,
// the firm's own domain read in the DNS, and the site's week. Each reads its target, works outside any transaction
// and keeps what it did in the transaction that ends the job.
import { diagnoseSite } from "@onejur/presence/diagnose";
import type { DiagnosisReport, DnsReader, PageFetcher } from "@onejur/presence/types";
import { zipFiles } from "@onejur/documents/zip";
import { measureFile } from "@onejur/documents/measure";
import type { CopyFinding } from "@onejur/site/copy";
import { buildSite } from "@onejur/site/files";
import { mapPages, WRITTEN_ROLES } from "@onejur/site/map";
import type { SiteInput } from "@onejur/site/render";
import type { PageContent, SiteFile, SitePage, SiteRole } from "@onejur/site/types";
import type { ObjectReader } from "@onejur/storage";
import type { TransactionSql } from "postgres";
import { runForJob } from "../../../infra/ai.ts";
import { presenceReaders } from "../../../infra/presence.ts";
import { objectReader } from "../../../infra/storage.ts";
import type { Handler, JobContext } from "../../../infra/worker/types.ts";
import { baseOf, dnsProviderOf, domainState } from "../views/site-domain.ts";
import { keptPages, type ReadFacts, readSiteFacts, type SiteImage, writtenHeads } from "../views/site-facts.ts";
import { syncSitesToDisk, type SyncRow } from "./site-disk.ts";
import {
  ARTICLE_TASK,
  type ArticleFields,
  articleAsk,
  articleFindings,
  COPY_PASSES,
  PAGE_TASK,
  pageAsk,
  pageFindings,
  readArticleOutput,
  readPageOutput,
  readSectionOutput,
  replaceBlock,
  rewriteNote,
  SECTION_TASK,
  sectionAsk,
} from "./site-writing.ts";

type Json = Parameters<TransactionSql["json"]>[0];

/** A vacancy's own page in OneJur, where the application is: only where OneJur knows its address. */
export function applyUrlOf(origin: string | null): (token: string) => string | null {
  return (token) => (origin ? `${origin}/vaga/${encodeURIComponent(token)}` : null);
}

const appAddress = () => process.env.APP_ORIGIN?.trim().replace(/\/+$/u, "") || null;

const factsOf = (answer: unknown): ReadFacts | null => readSiteFacts(answer, applyUrlOf(appAddress()));

/** A page as the database keeps it. */
interface StoredRow {
  key: string;
  role: SiteRole;
  ref: string | null;
  path: string;
  title: string;
  description: string;
  head_by?: "onejur" | "person";
  gone?: boolean;
  content?: PageContent | null;
}

// ---------- The map (site.map_sync) ----------

interface MapTarget {
  org_id: string;
  facts: unknown;
  facts_hash: string;
  pages: StoredRow[];
}

/** The map as @onejur/site draws it from the facts, the heads already kept staying where they still fit. */
export function siteMap(read: ReadFacts, stored: readonly StoredRow[]): SitePage[] {
  return mapPages(read.facts, writtenHeads(stored.filter((page) => !page.gone)));
}

async function mapSync(ctx: JobContext) {
  const firm = ctx.job.key;
  const [row] = await ctx.sql<{ t: MapTarget | null }[]>`select worker.site_map_target(${firm}::uuid) as t`;
  const target = row?.t;
  if (!target) return;
  const read = factsOf(target.facts);
  if (!read) return;
  const pages = keptPages(siteMap(read, target.pages));
  return async (tx: TransactionSql) => {
    const [done] = await tx<{ r: string }[]>`
      select worker.site_map_saved(${firm}::uuid, ${tx.json(pages as unknown as Json)}::jsonb,
                                   ${target.facts_hash}) as r`;
    ctx.log("site_map", { firm, pages: pages.length, outcome: done?.r });
  };
}

// ---------- A page (site.page_write) ----------

interface PageTarget {
  org_id: string;
  id: string;
  key: string;
  role: SiteRole;
  ref: string | null;
  path: string;
  title: string;
  description: string;
  head_by: "onejur" | "person";
  content: PageContent | null;
  asked_at: string | null;
  rewrite_block: string | null;
  rewrite_request: string | null;
  rewrite_at: string | null;
  note: string | null;
  facts: unknown;
}

const tries = (ctx: JobContext, most: number) => ctx.job.attempts >= most;

/** One AI answer for the work of a job: null when it did not come (refused, waiting for a person, or failed). */
async function answerOf(
  ctx: JobContext,
  orgId: string,
  task: string,
  content: string,
  subject: { type: string; id: string },
  lastTry: boolean,
  step: string,
): Promise<{ output: unknown; runId: string } | null> {
  const result = await runForJob(ctx, {
    orgId,
    task,
    input: { pedido: content, tentativa: `${ctx.job.attempts}:${step}` },
    messages: [{ role: "user", content }],
    subjectType: subject.type,
    subjectId: subject.id,
    requestedBy: null,
  });
  if (result.kind === "failed") {
    if (result.retry && !lastTry) throw new Error(`site_${result.code}`.slice(0, 60));
    return null;
  }
  if (result.kind !== "finished" || result.approval || result.shadow) return null;
  return { output: result.output, runId: result.runId };
}

/**
 * A page written whole, or one of its blocks rewritten as a person asked (parity MK-056, MK-057), with the OAB's rule
 * read after each version and the version written again with what it found, twice at most; kept with what it still
 * finds. A head a person wrote is never changed; OneJur's is kept only when the AI's fits.
 */
async function pageWrite(ctx: JobContext) {
  const id = ctx.job.key;
  const [row] = await ctx.sql<{ t: PageTarget | null }[]>`select worker.site_page_target(${id}::uuid) as t`;
  const target = row?.t;
  if (!target) return;
  const finish = (output: Record<string, unknown> | null, runId: string | null) => async (tx: TransactionSql) => {
    const json = output === null ? null : tx.json(output as Json);
    const [done] = await tx<{ r: string }[]>`
      select worker.site_page_written(${id}::uuid, ${target.asked_at}::timestamptz,
                                      ${target.rewrite_at}::timestamptz, ${json}::jsonb, ${runId}::uuid) as r`;
    ctx.log("site_page_written", { page: id, outcome: done?.r });
  };
  const read = factsOf(target.facts);
  const lastTry = tries(ctx, 3);
  if (!read) return finish(null, null);

  const subject = { type: "site_page", id };
  const block = target.rewrite_block && target.content ? target.rewrite_block : null;
  let content: PageContent | null = null;
  let head: { title: string | null; description: string | null } = { title: null, description: null };
  let findings: CopyFinding[] = [];
  let runId: string | null = null;
  for (let pass = 0; pass <= COPY_PASSES; pass += 1) {
    if (block && target.content) {
      const ask = sectionAsk(read.facts, target.content, block, target.rewrite_request ?? "", findings);
      const answer = await answerOf(ctx, target.org_id, SECTION_TASK, ask, subject, lastTry, `secao:${pass}`);
      const rewritten = answer ? readSectionOutput(answer.output, block) : null;
      if (!answer || !rewritten) break;
      runId = answer.runId;
      content = replaceBlock(content ?? target.content, rewritten);
    } else {
      const note = rewriteNote(target.note, target.rewrite_request);
      const ask = pageAsk(target, read.facts, note, findings);
      const answer = await answerOf(ctx, target.org_id, PAGE_TASK, ask, subject, lastTry, `pagina:${pass}`);
      const written = answer ? readPageOutput(answer.output) : null;
      if (!answer || !written) break;
      runId = answer.runId;
      content = written.content;
      head = target.head_by === "person" ? { title: null, description: null } : written.head;
    }
    findings = pageFindings(
      { title: head.title ?? target.title, description: head.description ?? target.description },
      content,
    );
    if (findings.length === 0) break;
  }
  if (!content) {
    if (!lastTry) throw new Error("site_page_not_written");
    return finish(null, null);
  }
  return finish({ content, findings: findings.slice(0, 40), title: head.title, description: head.description }, runId);
}

// ---------- An article (site.article_write) ----------

interface ArticleTarget {
  org_id: string;
  id: string;
  question: string;
  asked: number;
  asked_at: string;
  area: string | null;
  examples: unknown[];
  author: { name: string | null; registration: string | null };
  return_note: string | null;
  previous: ArticleFields | null;
  firm: { name: string; city: string | null; state: string | null } | null;
}

/** An article written, or written again as its lawyer asked (parity MK-059), checked like a page. */
async function articleWrite(ctx: JobContext) {
  const id = ctx.job.key;
  const [row] = await ctx.sql<{ t: ArticleTarget | null }[]>`select worker.site_article_target(${id}::uuid) as t`;
  const target = row?.t;
  if (!target) return;
  const finish = (output: Record<string, unknown> | null, runId: string | null) => async (tx: TransactionSql) => {
    const json = output === null ? null : tx.json(output as Json);
    const [done] = await tx<{ r: string }[]>`
      select worker.site_article_written(${id}::uuid, ${target.asked_at}::timestamptz, ${json}::jsonb,
                                         ${runId}::uuid) as r`;
    ctx.log("site_article_written", { article: id, outcome: done?.r });
  };
  const author = target.author.name?.trim();
  const lastTry = tries(ctx, 3);
  if (!author) return finish(null, null);
  const examples = target.examples.filter((item): item is string => typeof item === "string" && item.trim() !== "");
  let fields: ArticleFields | null = null;
  let findings: CopyFinding[] = [];
  let runId: string | null = null;
  for (let pass = 0; pass <= COPY_PASSES; pass += 1) {
    const ask = articleAsk({
      question: target.question,
      examples,
      area: target.area,
      city: target.firm?.city ?? null,
      author: target.author.registration ? `${author}, ${target.author.registration}` : author,
      returnNote: target.return_note,
      previous: target.previous,
      findings,
    });
    const subject = { type: "site_article", id };
    const answer = await answerOf(ctx, target.org_id, ARTICLE_TASK, ask, subject, lastTry, `artigo:${pass}`);
    const written = answer ? readArticleOutput(answer.output) : null;
    if (!answer || !written) break;
    runId = answer.runId;
    fields = written;
    findings = articleFindings(written);
    if (findings.length === 0) break;
  }
  if (!fields) {
    if (!lastTry) throw new Error("site_article_not_written");
    return finish(null, null);
  }
  return finish({ ...fields, findings: findings.slice(0, 40) }, runId);
}

// ---------- The build (site.build) ----------

interface BuildTarget {
  org_id: string;
  version: number;
  origin: string;
  facts: unknown;
  pages: StoredRow[];
  read_at: string;
}

/** The most an image of the site may weigh: a heavier logo or photo stays out, and the page shows the name. */
export const IMAGE_MOST = 2 * 1024 * 1024;

/** The bytes of the site's images, read from the firm's own files alone: never an address from the outside. */
async function readImages(store: ObjectReader, images: readonly SiteImage[], signal: AbortSignal) {
  const files: SiteFile[] = [];
  for (const image of images) {
    const read = await store.read(image.storagePath, signal).catch(() => null);
    if (!read?.ok || read.bytes.byteLength === 0 || read.bytes.byteLength > IMAGE_MOST) continue;
    files.push({
      path: image.path.replace(/^\/+/u, ""),
      contentType: image.contentType,
      body: Buffer.from(read.bytes).toString("base64"),
      encoding: "base64",
    });
  }
  return files;
}

/** The facts with only the images that were read: a logo or a photo that failed is not pointed to. */
export function withImages(read: ReadFacts, images: readonly SiteFile[]): ReadFacts["facts"] {
  const have = new Set(images.map((image) => `/${image.path}`));
  return {
    ...read.facts,
    brand:
      read.facts.brand.logoPath && !have.has(read.facts.brand.logoPath)
        ? { ...read.facts.brand, logoPath: null, logoSize: null }
        : read.facts.brand,
    team: read.facts.team.map((member) =>
      member.photoPath && !have.has(member.photoPath) ? { ...member, photoPath: null } : member,
    ),
  };
}

/**
 * What a version of the site is made of: the map drawn from the facts with the heads kept, and the words of each page.
 * A page whose words OneJur still writes (an area added after the publication was asked) stays out of this version,
 * and the menu with it; it goes in the next one, which the site asks for once it is written.
 */
export function siteInput(facts: ReadFacts["facts"], stored: readonly StoredRow[]): SiteInput {
  const contents = new Map<string, PageContent>();
  for (const page of stored) if (page.content) contents.set(page.key, page.content);
  const pages = mapPages(facts, writtenHeads(stored)).filter(
    (page) => !WRITTEN_ROLES.includes(page.role) || contents.has(page.key),
  );
  return { facts, pages, contents };
}

/** The day of a build in Brasília, YYYY-MM-DD. */
export const builtOnOf = (now: Date): string => now.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

/** The files of a version as one ZIP, compressed, and its manifest. */
export function siteZip(files: readonly SiteFile[]): {
  zip: Uint8Array;
  manifest: { path: string; type: string; bytes: number }[];
} {
  const entries = files.map((file) => ({
    name: file.path,
    bytes: file.encoding === "base64" ? new Uint8Array(Buffer.from(file.body, "base64")) : Buffer.from(file.body),
  }));
  return {
    zip: zipFiles(entries, { level: 6 }),
    manifest: files.map((file, index) => ({
      path: file.path,
      type: file.contentType,
      bytes: entries[index]!.bytes.byteLength,
    })),
  };
}

/** The version a person published, built and kept as a file of the firm (parity MK-060). */
async function build(ctx: JobContext) {
  const firm = ctx.job.key;
  const [row] = await ctx.sql<{ t: BuildTarget | null }[]>`select worker.site_build_target(${firm}::uuid) as t`;
  const target = row?.t;
  if (!target) return;
  const read = factsOf(target.facts);
  if (!read) return;
  const store = objectReader();
  const images = await readImages(store, read.images, ctx.signal);
  const input = siteInput(withImages(read, images), target.pages);
  const files = buildSite(input, { origin: target.origin, builtOn: builtOnOf(new Date()), images });
  const { zip, manifest } = siteZip(files);

  const [place] = await ctx.sql<{ file_id: string; path: string }[]>`
    select * from worker.site_build_file_reserve(${firm}::uuid, ${target.version}, ${zip.byteLength})`;
  if (!place) {
    ctx.log("site_build_stale", { firm, version: target.version });
    return;
  }
  const wrote = await store.write(place.path, zip, "application/zip", ctx.signal);
  if (!wrote.ok) throw new Error(`storage_${wrote.code}`);
  const measure = await measureFile(zip);
  return async (tx: TransactionSql) => {
    await tx`select worker.file_measured(${place.file_id}::uuid, ${measure.sha256}, ${measure.bytes},
      ${measure.detectedMime}, ${measure.pages})`;
    const [done] = await tx<{ r: string }[]>`
      select worker.site_built(${firm}::uuid, ${target.version}, ${place.file_id}::uuid, ${target.origin},
                               ${tx.json(manifest as unknown as Json)}::jsonb, ${zip.byteLength},
                               ${target.read_at}::timestamptz) as r`;
    ctx.log("site_built", {
      firm,
      version: target.version,
      files: files.length,
      bytes: zip.byteLength,
      outcome: done?.r,
    });
  };
}

// ---------- The disk (site.sync_disk) ----------

/** Every published site on the edge's folder, where this server has one (SITES_ROOT). */
async function syncDisk(ctx: JobContext) {
  const root = process.env.SITES_ROOT?.trim();
  if (!root) {
    ctx.log("site_disk_skipped", { why: "no_root" });
    return;
  }
  const [row] = await ctx.sql<{ l: SyncRow[] }[]>`select worker.site_sync_list() as l`;
  const counts = await syncSitesToDisk(row?.l ?? [], root, objectReader(), ctx.signal);
  return async (tx: TransactionSql) => {
    const [done] = await tx<{ n: number }[]>`
      select worker.site_synced(${tx.json(counts.served as unknown as Json)}::jsonb) as n`;
    ctx.log("site_disk", { ...counts, served: counts.served.length, marked: done?.n });
  };
}

// ---------- The reading of a site (site.diagnose) ----------

/** What a reading keeps of a report: everything the screen shows, the pages read as their count. */
export function keptReport(report: DiagnosisReport): Record<string, unknown> {
  return {
    url: report.url,
    origin: report.origin,
    checkedAt: report.checkedAt,
    verdict: report.verdict,
    counts: report.counts,
    findings: report.findings.slice(0, 60),
    speed: report.speed,
    accessibility: report.accessibility,
    crawlers: report.crawlers,
    pagesRead: report.pages.length,
    notChecked: report.notChecked,
  };
}

async function diagnose(ctx: JobContext) {
  const firm = ctx.job.key;
  const [row] = await ctx.sql<{ t: { id: string; url: string } | null }[]>`
    select worker.site_diagnose_target(${firm}::uuid) as t`;
  const target = row?.t;
  if (!target) return;
  const { fetcher, speed } = presenceReaders();
  let result: Record<string, unknown> | null = null;
  try {
    const report = await diagnoseSite(target.url, { fetcher, speed, maxPages: 10 });
    result = keptReport(report);
  } catch (error) {
    if (ctx.job.attempts < 3) throw new Error("site_not_read", { cause: error });
  }
  return async (tx: TransactionSql) => {
    const json = result === null ? null : tx.json(result as Json);
    const [done] = await tx<{ r: string }[]>`
      select worker.site_diagnosed(${target.id}::uuid, ${json}::jsonb, ${result === null ? "unreadable" : null}) as r`;
    ctx.log("site_diagnosed", { firm, outcome: done?.r });
  };
}

// ---------- The firm's own domain (site.domain_check) ----------

interface DomainTarget {
  id: string;
  org_id: string;
  host: string;
  state: "waiting" | "pointing" | "live";
  mx_before: string[] | null;
  target: string | null;
  published: boolean;
}

/** What a reading of the domain says, for worker.site_domain_checked. */
export async function readDomain(
  target: Pick<DomainTarget, "host" | "target">,
  dns: DnsReader,
  fetcher: PageFetcher,
): Promise<Record<string, unknown>> {
  const base = baseOf(target.host);
  const [cnames, nameServers, mail] = await Promise.all([dns.cname(target.host), dns.ns(base), dns.mx(base)]);
  let state = domainState({ cnames, homeStatus: null }, target.target);
  if (state.state === "pointing") {
    const home = await fetcher.fetch(`https://${target.host}/`, { maxRedirects: 2 }).catch(() => null);
    state = domainState({ cnames, homeStatus: home && !home.error ? home.status : null }, target.target);
  }
  return {
    provider: dnsProviderOf(nameServers),
    mx: mail.slice(0, 20),
    seen: state.seen,
    problem: state.problem,
    pointing: state.state !== "waiting",
    live: state.state === "live",
  };
}

async function domainCheck(ctx: JobContext) {
  const id = ctx.job.key;
  const [row] = await ctx.sql<{ t: DomainTarget | null }[]>`select worker.site_domain_target(${id}::uuid) as t`;
  const target = row?.t;
  if (!target) return;
  let result: Record<string, unknown>;
  try {
    const { dns, fetcher } = presenceReaders();
    result = await readDomain(target, dns, fetcher);
  } catch (error) {
    if (ctx.job.attempts < 3) throw new Error("site_domain_not_read", { cause: error });
    // The resolvers did not answer three times: where it stands is kept, and it is read again at its next time.
    result = { pointing: target.state !== "waiting", live: target.state === "live" };
  }
  return async (tx: TransactionSql) => {
    const [done] = await tx<{ r: string }[]>`
      select worker.site_domain_checked(${id}::uuid, ${tx.json(result as Json)}::jsonb) as r`;
    ctx.log("site_domain_checked", { domain: id, state: done?.r });
  };
}

// ---------- The week (site.weekly) ----------

async function weekly(ctx: JobContext) {
  const firm = ctx.job.key;
  return async (tx: TransactionSql) => {
    const [done] = await tx<{ r: string }[]>`select worker.site_weekly(${firm}::uuid) as r`;
    ctx.log("site_weekly", { firm, outcome: done?.r });
  };
}

export const siteHandlers: Record<string, Handler> = {
  "site.map_sync": mapSync,
  "site.page_write": pageWrite,
  "site.article_write": articleWrite,
  "site.build": build,
  "site.sync_disk": syncDisk,
  "site.diagnose": diagnose,
  "site.domain_check": domainCheck,
  "site.weekly": weekly,
};
