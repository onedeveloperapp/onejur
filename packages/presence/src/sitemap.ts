import { decodeEntities } from "@onejur/presence/html";

/**
 * Sitemaps as Google reads them (source `google-sitemap-build`): an XML
 * urlset, an XML index of sitemaps, or a text file with one address per line.
 * At most 50,000 addresses or 50 MB per file, every address complete. Ported
 * from flyee.club's search-presence (sitemap.mjs).
 */

export const SITEMAP_MAX_URLS = 50_000;

export type SitemapKind = "empty" | "index" | "urlset" | "text" | "html" | "unknown";

/** One file read: its kind, the page addresses, the nested sitemaps of an index, and what breaks Google's rules (pt-BR). */
export type ParsedSitemap = { kind: SitemapKind; urls: string[]; sitemaps: string[]; problems: string[] };

const NOT_A_SITEMAP = "o arquivo não é um sitemap que a conferência reconheça (urlset, índice de sitemaps ou texto)";

function locs(block: string): string[] {
  const out: string[] = [];
  for (const match of block.matchAll(/<(?:[\w-]+:)?loc\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?loc>/gi)) {
    const value = decodeEntities(match[1]!.replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, "")).trim();
    if (value) out.push(value);
  }
  return out;
}

function absoluteProblems(list: string[]): string[] {
  const relative = list.filter((loc) => !/^https?:\/\//i.test(loc));
  if (!relative.length) return [];
  const many = relative.length > 1;
  return [
    `${relative.length} endereço${many ? "s" : ""} sem o domínio (o Google pede o endereço completo), como ${relative[0]}`,
  ];
}

export function parseSitemap(text: string): ParsedSitemap {
  const body = String(text ?? "")
    .replace(/^\uFEFF/, "")
    .trim();
  const problems: string[] = [];
  if (!body) return { kind: "empty", urls: [], sitemaps: [], problems: ["o arquivo está vazio"] };
  if (body.startsWith("<")) {
    if (/<(?:[\w-]+:)?sitemapindex\b/i.test(body)) {
      const sitemaps: string[] = [];
      for (const match of body.matchAll(/<(?:[\w-]+:)?sitemap\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?sitemap>/gi))
        sitemaps.push(...locs(match[1]!));
      if (!sitemaps.length) problems.push("o índice de sitemaps não lista nenhum sitemap");
      return { kind: "index", urls: [], sitemaps, problems: [...problems, ...absoluteProblems(sitemaps)] };
    }
    if (/<(?:[\w-]+:)?urlset\b/i.test(body)) {
      const urls: string[] = [];
      for (const match of body.matchAll(/<(?:[\w-]+:)?url\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?url>/gi)) {
        const [loc] = locs(match[1]!);
        if (loc) urls.push(loc);
      }
      if (urls.length > SITEMAP_MAX_URLS)
        problems.push(`lista ${urls.length} endereços, acima do limite de ${SITEMAP_MAX_URLS} por arquivo`);
      return { kind: "urlset", urls, sitemaps: [], problems: [...problems, ...absoluteProblems(urls)] };
    }
    if (/^<!doctype html|<html\b/i.test(body))
      return { kind: "html", urls: [], sitemaps: [], problems: ["o endereço devolve uma página HTML, não um sitemap"] };
    return { kind: "unknown", urls: [], sitemaps: [], problems: [NOT_A_SITEMAP] };
  }
  const lines = body
    .split(/\r\n|\r|\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const urls = lines.filter((line) => /^https?:\/\//i.test(line));
  if (!urls.length) return { kind: "unknown", urls: [], sitemaps: [], problems: [NOT_A_SITEMAP] };
  if (urls.length < lines.length) problems.push(`${lines.length - urls.length} linhas não são endereços completos`);
  if (urls.length > SITEMAP_MAX_URLS)
    problems.push(`lista ${urls.length} endereços, acima do limite de ${SITEMAP_MAX_URLS} por arquivo`);
  return { kind: "text", urls, sitemaps: [], problems };
}
