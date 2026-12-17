/**
 * The files of the published site: an index.html per page at its path, the page of a missing address, the sitemap,
 * robots.txt and the images the pages show (the logo, the photos of who agreed to show one), each at the address the
 * pages point to. The server serves them as they are; nothing is computed when a person opens a page.
 *
 * Adapted from flyee.club's conversion-pages 1.8.0 (`sitemapXml`, `robotsTxt`).
 */

import { escapeHtml, urlOf } from "@onejur/site/head";
import { renderNotFound, renderPage, type SiteInput } from "@onejur/site/render";
import type { SiteFile, SitePage } from "@onejur/site/types";
import { WRITTEN_ROLES } from "@onejur/site/map";

/** The file of a page: "/" is index.html, "/areas/x" is areas/x/index.html. */
export const fileOf = (path: string): string =>
  path === "/" ? "index.html" : `${path.replace(/^\/+|\/+$/g, "")}/index.html`;

/** The keys of the map's pages whose words OneJur's AI has not written yet; the site is not published while any is left. */
export function missingContent(input: Pick<SiteInput, "pages" | "contents">): string[] {
  return input.pages
    .filter((page) => WRITTEN_ROLES.includes(page.role) && !input.contents.has(page.key))
    .map((page) => page.key);
}

/** The day each page last changed, for the sitemap: an article's own day, else the day the site was built. */
function lastModified(page: SitePage, input: SiteInput, builtOn: string): string {
  if (page.role === "artigo")
    return input.facts.articles.find((article) => article.id === page.ref)?.updated ?? builtOn;
  if (page.role === "vaga") return input.facts.vacancies.find((vacancy) => vacancy.id === page.ref)?.posted ?? builtOn;
  return builtOn;
}

export function sitemapXml(input: SiteInput, origin: string, builtOn: string): string {
  const urls = input.pages
    .map(
      (page) =>
        `  <url><loc>${escapeHtml(urlOf(origin, page.path))}</loc><lastmod>${lastModified(page, input, builtOn)}</lastmod></url>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export const robotsTxt = (origin: string): string =>
  `User-agent: *\nAllow: /\n\nSitemap: ${urlOf(origin, "/sitemap.xml")}\n`;

export interface BuildOptions {
  origin: string;
  /** The day of the build, YYYY-MM-DD. */
  builtOn: string;
  /** The images, already read: each at the path the facts point to (brand.logoPath, a member's photoPath). */
  images: readonly SiteFile[];
}

/** Every file of the site, ready to be served. */
export function buildSite(input: SiteInput, options: BuildOptions): SiteFile[] {
  const html = "text/html; charset=utf-8";
  const files: SiteFile[] = input.pages.map((page) => ({
    path: fileOf(page.path),
    contentType: html,
    body: renderPage(page, input, { origin: options.origin }),
    encoding: "utf8",
  }));
  files.push(
    { path: "404.html", contentType: html, body: renderNotFound(input), encoding: "utf8" },
    {
      path: "sitemap.xml",
      contentType: "application/xml; charset=utf-8",
      body: sitemapXml(input, options.origin, options.builtOn),
      encoding: "utf8",
    },
    { path: "robots.txt", contentType: "text/plain; charset=utf-8", body: robotsTxt(options.origin), encoding: "utf8" },
  );
  const wanted = new Set(
    [input.facts.brand.logoPath, ...input.facts.team.map((member) => member.photoPath)].filter((path): path is string =>
      Boolean(path),
    ),
  );
  for (const image of options.images) {
    const path = `/${image.path.replace(/^\/+/, "")}`;
    if (wanted.has(path)) files.push({ ...image, path: path.slice(1) });
  }
  return files;
}
