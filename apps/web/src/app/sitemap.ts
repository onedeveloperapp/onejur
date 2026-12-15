// The site's map (parity SP-018): the indexed pages and the published articles, each with its day; regenerated with the
// articles' tag, never re-read by the hour. The pages by link and the logged area stay out (their metadata says
// noindex): /entrar, /cadastro, /convite, /c, /parar-email, /verificar, the app's every page.
import type { MetadataRoute } from "next";
import { absoluteUrl, readPublishedArticles } from "../domains/site/index.ts";

export const revalidate = 3600;

const PAGES = ["/", "/contato", "/legal/termos", "/legal/privacidade", "/legal/cookies"] as const;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const articles = await readPublishedArticles().catch(() => []);
  const help = articles.filter((a) => a.kind === "help");
  const blog = articles.filter((a) => a.kind === "blog");
  return [
    ...PAGES.map((path) => ({ url: absoluteUrl(path) })),
    ...(help.length > 0 ? [{ url: absoluteUrl("/ajuda") }] : []),
    ...(blog.length > 0 ? [{ url: absoluteUrl("/blog") }] : []),
    ...help.map((a) => ({ url: absoluteUrl(`/ajuda/${a.slug}`), lastModified: new Date(a.updated_at) })),
    ...blog.map((a) => ({ url: absoluteUrl(`/blog/${a.slug}`), lastModified: new Date(a.updated_at) })),
  ];
}
