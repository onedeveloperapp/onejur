// The help and the blog as the operator's articles (docs/PLANO.md F8; parity SP-007, SP-008, SP-028, SP-029; D13):
// their shapes as the database answers them, their limits declared once for the form, the command and the table
// (0120), and the pure rules the pages and the console share: the address made from a title, the help's categories
// with their articles, and the search over the list already brought. No import of the server here: the search box
// and the console's form run in the browser.
import { LOCALE } from "@onejur/content";

export type ArticleKind = "help" | "blog";

const DAY = new Intl.DateTimeFormat(LOCALE, {
  timeZone: "America/Sao_Paulo",
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** The day of an instant as a reader says it, in Brasília: "14 de dezembro de 2026". */
export function articleDay(instant: string): string {
  return DAY.format(new Date(instant));
}

/** The limits of an article and a category (0120's constraints), for the form, the command and the table. */
export const ARTICLE_LIMITS = {
  slug: 120,
  title: { min: 3, max: 140 },
  description: { min: 20, max: 200 },
  body: 60_000,
  author: { min: 2, max: 80 },
  tags: 8,
  tag: 40,
  groupSlug: 80,
  groupName: { min: 2, max: 80 },
} as const;

/** A published article in a list of the site: no text, its category (help), author and tags (blog). */
export interface PublicArticleItem {
  slug: string;
  title: string;
  description: string;
  group: string | null;
  group_name: string | null;
  author: string | null;
  tags: string[];
  published_at: string;
  /** The later of its last edit and its publication. */
  updated_at: string;
}

/** A published article whole, with up to four neighbours of its category (help). */
export interface PublicArticle extends PublicArticleItem {
  body: string;
  neighbours: { slug: string; title: string; description: string }[];
}

/** A category of the help with its published articles, in their order. */
export interface HelpGroup {
  slug: string;
  name: string;
  articles: PublicArticleItem[];
}

/** One line of the site's map. */
export interface PublishedArticle {
  kind: ArticleKind;
  slug: string;
  updated_at: string;
}

/** A category in the operator's console, with how many articles it holds and how many are published. */
export interface ConsoleGroup {
  id: string;
  slug: string;
  name: string;
  position: number;
  articles: number;
  published: number;
}

/** An article in the operator's console, drafts included, without its text. */
export interface ConsoleArticle {
  id: string;
  kind: ArticleKind;
  slug: string;
  title: string;
  description: string;
  group_id: string | null;
  author: string | null;
  tags: string[];
  position: number;
  state: "draft" | "published";
  published_at: string | null;
  updated_at: string;
  created_at: string;
  /** Whether it has no text yet (then it is not published). */
  empty: boolean;
}

/** An article with its text, for the operator to write it again. */
export interface ConsoleArticleFull extends Omit<ConsoleArticle, "created_at" | "empty"> {
  body: string;
}

export interface ArticlesConsole {
  groups: ConsoleGroup[];
  articles: ConsoleArticle[];
}

/**
 * The address of an article or a category made from its title: lower case, no accents, words joined by "-", what is
 * not a letter or a digit dropped, cut at a whole word within the limit. "Como entrar no OneJur?" is "como-entrar-no-onejur".
 */
export function articleSlug(title: string, max: number = ARTICLE_LIMITS.slug): string {
  const words = title
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
  let slug = "";
  for (const word of words) {
    const next = slug ? `${slug}-${word}` : word;
    if (next.length > max) break;
    slug = next;
  }
  return slug || (words[0] ?? "").slice(0, max);
}

/** Whether an address is one the table takes. */
export function isArticleSlug(slug: string, max: number = ARTICLE_LIMITS.slug): boolean {
  return slug.length <= max && /^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(slug);
}

/** The help's categories, in the order the database gave, each with its articles in theirs. */
export function helpGroups(
  groups: readonly { slug: string; name: string }[],
  articles: readonly PublicArticleItem[],
): HelpGroup[] {
  return groups
    .map((group) => ({ ...group, articles: articles.filter((article) => article.group === group.slug) }))
    .filter((group) => group.articles.length > 0);
}

/** A text compared with no accents and no case: "Procuração" is found by "procuracao". */
const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/**
 * The help's search over the list already brought (parity SP-007): every word typed is in the title, the description
 * or the category, the title's matches first, at most `max`. An empty search finds nothing, so the list stays.
 */
export function searchHelp<T extends { title: string; description: string; group_name: string | null }>(
  articles: readonly T[],
  query: string,
  max = 8,
): T[] {
  const words = plain(query).split(/\s+/u).filter(Boolean);
  if (words.length === 0) return [];
  const scored = articles.flatMap((article) => {
    const title = plain(article.title);
    const all = `${title} ${plain(article.description)} ${plain(article.group_name ?? "")}`;
    if (!words.every((word) => all.includes(word))) return [];
    return [{ article, score: words.filter((word) => title.includes(word)).length }];
  });
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .map(({ article }) => article);
}

/** The tags as typed in one line, separated by commas: each once, the blank ones dropped. */
export function tagsOf(line: string): string[] {
  return [
    ...new Set(
      line
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
    ),
  ];
}
