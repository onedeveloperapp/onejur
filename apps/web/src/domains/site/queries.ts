// What the public site reads (docs/PLANO.md F8): the site is static, so each read runs at the build and again when an
// operator's command moves its tag (site:configuracao, site:artigos, site:termos), never on a visit. A read that fails
// while the site regenerates throws, so the last good page stays; at the build with no database it answers the safest
// defaults (no company line, the contact as the main action, no help or blog links).
import { unstable_cache } from "next/cache";
import { asServer, operatorRead, type Claims, type Viewer } from "../../infra/db.ts";
import {
  helpGroups,
  type ArticleKind,
  type ArticlesConsole,
  type ConsoleArticleFull,
  type HelpGroup,
  type PublicArticle,
  type PublicArticleItem,
  type PublishedArticle,
} from "./articles.ts";

export interface SiteFrame {
  company: { name?: string; cnpj?: string; city?: string };
  stage: "contact" | "signup";
  support: { whatsapp?: string; email?: string };
  help: boolean;
  blog: boolean;
}

const SAFE: SiteFrame = { company: {}, stage: "contact", support: {}, help: false, blog: false };

/**
 * The epoch of this build, in the key of every cached read of the site. The data cache outlives a build, and a tag
 * moved with "max" leaves its entries stale until a visit reads them again: a build after such a change, with no visit
 * between, would bake the stale words into pages it calls fresh for an hour. A new build reads with new keys.
 */
export const CACHE_EPOCH = process.env.SITE_CACHE_EPOCH ?? "local";

/** At `next build` a site with no database is built with the safest defaults; anywhere else a failure throws. */
export function building(): boolean {
  return process.env.NEXT_PHASE === "phase-production-build";
}

const frame = unstable_cache(
  async (): Promise<SiteFrame> => {
    const [row] = await asServer((tx) => tx<{ v: SiteFrame }[]>`select api.site_frame() as v`);
    return row?.v ?? SAFE;
  },
  ["site-frame", CACHE_EPOCH],
  { tags: ["site:configuracao", "site:artigos"], revalidate: 3600 },
);

export async function readSiteFrame(): Promise<SiteFrame> {
  try {
    return await frame();
  } catch (error) {
    if (building()) return SAFE;
    throw error;
  }
}

/** The contacts the site received, for the operator (SP-030). */
export interface SiteLeads {
  total: number;
  waiting: number;
  page: number;
  items: {
    id: string;
    name: string;
    email: string;
    message: string;
    state: "new" | "answered";
    created_at: string;
    answered_at: string | null;
    answered_by: string | null;
  }[];
}

export async function readSiteLeads(
  claims: Claims,
  page: number,
): Promise<{ viewer: Viewer; leads: SiteLeads | null }> {
  const { viewer, results } = await operatorRead(
    claims,
    (tx) => [tx<{ v: SiteLeads }[]>`select admin.site_leads(${page}) as v`] as const,
  );
  return { viewer, leads: results[0][0]?.v ?? null };
}

/** The site's settings, for the operator (SP-031). */
export interface SiteSettings {
  company: { name?: string; cnpj?: string; city?: string };
  stage: "contact" | "signup";
  updated_at: string | null;
}

export async function readSiteSettings(claims: Claims): Promise<{ viewer: Viewer; settings: SiteSettings | null }> {
  const { viewer, results } = await operatorRead(
    claims,
    (tx) => [tx<{ v: SiteSettings }[]>`select admin.site_settings() as v`] as const,
  );
  return { viewer, settings: results[0][0]?.v ?? null };
}

// The help and the blog (parity SP-007, SP-008, SP-A04; D13): read at the build and when the operator's command moves
// the tag site:artigos. A read that fails while a page regenerates throws, so the last good page stays; at the build
// with no database the lists answer null (the page says it could not read them, never an empty list) and the map none.
const ARTICLES = { tags: ["site:artigos"], revalidate: 3600 };

const helpCenter = unstable_cache(
  async (): Promise<HelpGroup[]> => {
    const [groups, articles] = await asServer((tx) =>
      Promise.all([
        tx<{ v: { slug: string; name: string }[] }[]>`select api.site_article_groups() as v`,
        tx<{ v: PublicArticleItem[] }[]>`select api.site_articles('help') as v`,
      ]),
    );
    return helpGroups(groups[0]?.v ?? [], articles[0]?.v ?? []);
  },
  ["site-help", CACHE_EPOCH],
  ARTICLES,
);

const blog = unstable_cache(
  async (): Promise<PublicArticleItem[]> => {
    const [row] = await asServer((tx) => tx<{ v: PublicArticleItem[] }[]>`select api.site_articles('blog') as v`);
    return row?.v ?? [];
  },
  ["site-blog", CACHE_EPOCH],
  ARTICLES,
);

const article = unstable_cache(
  async (kind: ArticleKind, slug: string): Promise<PublicArticle | null> => {
    const [row] = await asServer(
      (tx) => tx<{ v: PublicArticle | null }[]>`select api.site_article(${kind}, ${slug}) as v`,
    );
    return row?.v ?? null;
  },
  ["site-article", CACHE_EPOCH],
  ARTICLES,
);

const articleMap = unstable_cache(
  async (): Promise<PublishedArticle[]> => {
    const [row] = await asServer((tx) => tx<{ v: PublishedArticle[] }[]>`select api.site_article_map() as v`);
    return row?.v ?? [];
  },
  ["site-article-map", CACHE_EPOCH],
  ARTICLES,
);

/** The help's categories with their published articles; null only at a build with no database. */
export async function readHelpCenter(): Promise<HelpGroup[] | null> {
  try {
    return await helpCenter();
  } catch (error) {
    if (building()) return null;
    throw error;
  }
}

/** The blog's 50 newest posts; null only at a build with no database. */
export async function readBlog(): Promise<PublicArticleItem[] | null> {
  try {
    return await blog();
  } catch (error) {
    if (building()) return null;
    throw error;
  }
}

/** One published article with its text; null when none is published at that address (the page answers 404). */
export async function readArticle(kind: ArticleKind, slug: string): Promise<PublicArticle | null> {
  // An address the table could never hold is not looked for.
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(slug) || slug.length > 120) return null;
  return article(kind, slug);
}

/** Every published article of both kinds with its day, for the site's map; none at a build with no database. */
export async function readPublishedArticles(): Promise<PublishedArticle[]> {
  try {
    return await articleMap();
  } catch (error) {
    if (building()) return [];
    throw error;
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

/**
 * The operator's console of the articles (parity SP-028, SP-029): the help's categories and every article, drafts
 * included, and the one chosen to write again, with its text, in the same trip.
 */
export async function readArticlesConsole(
  claims: Claims,
  chosen: string | null,
): Promise<{ viewer: Viewer; console: ArticlesConsole | null; article: ConsoleArticleFull | null }> {
  const id = chosen && UUID.test(chosen) ? chosen : null;
  const { viewer, results } = await operatorRead(
    claims,
    (tx) =>
      [
        tx<{ v: ArticlesConsole }[]>`select admin.articles() as v`,
        tx<
          { v: ConsoleArticleFull | null }[]
        >`select case when ${id}::uuid is null then null else admin.article(${id}::uuid) end as v`,
      ] as const,
  );
  return { viewer, console: results[0][0]?.v ?? null, article: results[1][0]?.v ?? null };
}
