// The one door of the public site's domain (docs/PLANO.md 5.1): another domain, a page or a route imports only this.
export { CONTACT_LIMITS, deleteLead, markLeadAnswered, networkOf, saveSiteSettings, sendContact } from "./commands.ts";
export {
  building,
  CACHE_EPOCH,
  readSiteFrame,
  readSiteLeads,
  readSiteSettings,
  type SiteFrame,
  type SiteLeads,
  type SiteSettings,
} from "./queries.ts";
export { primaryAction, SiteFooter, SiteHeader, SupportButton } from "./views/frame.tsx";
export { BreadcrumbJsonLd, JsonLd, SiteJsonLd } from "./views/json-ld.tsx";
export { Container, Section, SectionHeader } from "./views/layout.tsx";
export { absoluteUrl, pageMetadata, SITE_URL } from "./views/seo.ts";
export { has as siteHas, refusal as siteRefusal, t as siteWords, type SiteKey } from "./views/words.ts";
// The help and the blog as the operator's articles (parity SP-007, SP-008, SP-028, SP-029; D13).
export {
  deleteArticle,
  deleteArticleGroup,
  moveArticle,
  moveArticleGroup,
  publishArticle,
  saveArticle,
  saveArticleGroup,
} from "./commands.ts";
export { readArticle, readArticlesConsole, readBlog, readHelpCenter, readPublishedArticles } from "./queries.ts";
export {
  ARTICLE_LIMITS,
  articleDay,
  tagsOf,
  type ArticleKind,
  type ArticlesConsole,
  type ConsoleArticle,
  type ConsoleArticleFull,
  type ConsoleGroup,
  type HelpGroup,
  type PublicArticle,
  type PublicArticleItem,
  type PublishedArticle,
} from "./articles.ts";
export { ArticleJsonLd, ArticleView, ClosingBand, TagList } from "./views/article-parts.tsx";
// The islands a single page draws (the help's search, the console's forms) go through ./client.ts, never this door:
// the site's layout imports this one, and Next ships to a route every client component its server graph reaches.
// The home (parity SP-001, SP-015, SP-016, SP-A05).
export { HomeView } from "./views/home/home.tsx";
export type {
  HomeIslands,
  RadarItem,
  SourceRadarProps,
  StickyCtaProps,
  TypingLineProps,
} from "./views/home/islands.ts";
