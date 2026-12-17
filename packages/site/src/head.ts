/**
 * The head of each page and what it tells a search engine of the firm.
 *
 * Adapted from flyee.club's conversion-pages 1.8.0 (`headSnippet` and `pageData`): the title, the description, the
 * canonical address and the link's preview (Open Graph) on every page, and the structured data of schema.org that fits
 * the page: the firm (LegalService) and the site (WebSite) on the home, an Article on each article, a JobPosting on
 * each vacancy and a BreadcrumbList on every inner page. Nothing of a person is told that the person did not agree to
 * show: the team page lists only who said yes.
 */

import type { SiteFacts, SitePage } from "@onejur/site/types";

export const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/** The page's absolute address: the site's origin, without a trailing bar, and the path. */
export const urlOf = (origin: string, path: string): string =>
  `${origin.replace(/\/+$/, "")}${path === "/" ? "/" : path}`;

/** The id the structured data gives the firm, so every page points to the same one. */
export const firmId = (origin: string): string => `${urlOf(origin, "/")}#escritorio`;

export interface HeadOptions {
  /** The address the site is published at, "https://…". */
  origin: string;
  /** A preview that no search engine may index. */
  noindex?: boolean;
}

/** The tags of the page's head, from the title to the structured data. */
export function headTags(page: SitePage, facts: SiteFacts, options: HeadOptions): string {
  const url = urlOf(options.origin, page.path);
  const image =
    facts.brand.logoPath && /\.(png|jpe?g|webp)$/i.test(facts.brand.logoPath)
      ? urlOf(options.origin, facts.brand.logoPath)
      : null;
  const tags = [
    `<title>${escapeHtml(page.title)}</title>`,
    `<meta name="description" content="${escapeHtml(page.description)}">`,
    options.noindex
      ? `<meta name="robots" content="noindex, nofollow">`
      : `<link rel="canonical" href="${escapeHtml(url)}">`,
    `<meta property="og:type" content="${page.role === "artigo" ? "article" : "website"}">`,
    `<meta property="og:locale" content="pt_BR">`,
    `<meta property="og:site_name" content="${escapeHtml(facts.firm.name)}">`,
    `<meta property="og:title" content="${escapeHtml(page.title)}">`,
    `<meta property="og:description" content="${escapeHtml(page.description)}">`,
    `<meta property="og:url" content="${escapeHtml(url)}">`,
    image ? `<meta property="og:image" content="${escapeHtml(image)}">` : "",
    `<meta name="twitter:card" content="summary">`,
    ...structuredData(page, facts, options.origin).map(
      (data) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`,
    ),
  ];
  return tags.filter(Boolean).join("\n");
}

type Json = Record<string, unknown>;

function postalAddress(facts: SiteFacts): Json | null {
  const { address, city, state, postalCode } = facts.firm;
  if (!address && !city) return null;
  return clean({
    "@type": "PostalAddress",
    streetAddress: address,
    addressLocality: city,
    addressRegion: state,
    postalCode,
    addressCountry: "BR",
  });
}

/** An object without the keys whose value is null, undefined or an empty list. */
function clean(value: Json): Json {
  return Object.fromEntries(
    Object.entries(value).filter(([, v]) => v !== null && v !== undefined && !(Array.isArray(v) && v.length === 0)),
  );
}

const firmData = (facts: SiteFacts, origin: string): Json =>
  clean({
    "@context": "https://schema.org",
    "@type": "LegalService",
    "@id": firmId(origin),
    name: facts.firm.name,
    url: urlOf(origin, "/"),
    logo: facts.brand.logoPath ? urlOf(origin, facts.brand.logoPath) : null,
    telephone: facts.firm.phone,
    email: facts.firm.email,
    address: postalAddress(facts),
    areaServed: facts.firm.city ? { "@type": "City", name: facts.firm.city } : null,
    knowsAbout: facts.areas.map((area) => area.name),
    taxID: facts.firm.cnpj,
  });

function breadcrumbs(page: SitePage, facts: SiteFacts, origin: string): Json {
  const items: { name: string; path: string }[] = [{ name: "Início", path: "/" }];
  if (page.role === "vaga") items.push({ name: "Trabalhe conosco", path: "/trabalhe-conosco" });
  if (page.role === "artigo") items.push({ name: "Artigos", path: "/artigos" });
  items.push({ name: crumbName(page, facts), path: page.path });
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: urlOf(origin, item.path),
    })),
  };
}

/** The short name of a page where it is one link among others (the trail, the menu). */
export function crumbName(page: SitePage, facts: SiteFacts): string {
  switch (page.role) {
    case "inicio":
      return "Início";
    case "area":
      return facts.areas.find((area) => area.id === page.ref)?.name ?? "Área";
    case "equipe":
      return "Equipe";
    case "contato":
      return "Contato";
    case "vagas":
      return "Trabalhe conosco";
    case "vaga":
      return facts.vacancies.find((vacancy) => vacancy.id === page.ref)?.title ?? "Vaga";
    case "artigos":
      return "Artigos";
    case "artigo":
      return facts.articles.find((article) => article.id === page.ref)?.title ?? "Artigo";
    case "privacidade":
      return "Privacidade";
  }
}

/** The structured data of a page, as schema.org describes each kind. */
export function structuredData(page: SitePage, facts: SiteFacts, origin: string): Json[] {
  if (page.role === "inicio")
    return [
      firmData(facts, origin),
      {
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: facts.firm.name,
        url: urlOf(origin, "/"),
        inLanguage: "pt-BR",
        publisher: { "@id": firmId(origin) },
      },
    ];
  const data: Json[] = [breadcrumbs(page, facts, origin)];
  if (page.role === "area") {
    const area = facts.areas.find((item) => item.id === page.ref);
    if (area)
      data.push(
        clean({
          "@context": "https://schema.org",
          "@type": "Service",
          name: area.name,
          serviceType: area.name,
          provider: { "@id": firmId(origin) },
          areaServed: facts.firm.city ? { "@type": "City", name: facts.firm.city } : null,
          url: urlOf(origin, page.path),
        }),
      );
  }
  if (page.role === "equipe")
    for (const member of facts.team)
      data.push(
        clean({
          "@context": "https://schema.org",
          "@type": "Person",
          name: member.name,
          jobTitle: member.title,
          image: member.photoPath ? urlOf(origin, member.photoPath) : null,
          knowsAbout: member.areas,
          worksFor: { "@id": firmId(origin) },
        }),
      );
  if (page.role === "artigo") {
    const article = facts.articles.find((item) => item.id === page.ref);
    if (article)
      data.push(
        clean({
          "@context": "https://schema.org",
          "@type": "Article",
          headline: article.title,
          description: article.description,
          inLanguage: "pt-BR",
          datePublished: article.published,
          dateModified: article.updated,
          author: { "@type": "Person", name: article.author.name },
          publisher: { "@id": firmId(origin) },
          mainEntityOfPage: urlOf(origin, page.path),
        }),
      );
  }
  if (page.role === "vaga") {
    const vacancy = facts.vacancies.find((item) => item.id === page.ref);
    if (vacancy) {
      const remote = vacancy.mode !== null && /remot/i.test(vacancy.mode);
      data.push(
        clean({
          "@context": "https://schema.org",
          "@type": "JobPosting",
          title: vacancy.title,
          description: vacancy.description,
          datePosted: vacancy.posted,
          validThrough: vacancy.validThrough,
          directApply: false,
          hiringOrganization: clean({ "@type": "Organization", name: facts.firm.name, sameAs: urlOf(origin, "/") }),
          jobLocationType: remote ? "TELECOMMUTE" : null,
          applicantLocationRequirements: remote ? { "@type": "Country", name: "Brasil" } : null,
          jobLocation: remote
            ? null
            : {
                "@type": "Place",
                address: clean({
                  "@type": "PostalAddress",
                  addressLocality: vacancy.city ?? facts.firm.city,
                  addressRegion: facts.firm.state,
                  addressCountry: "BR",
                }),
              },
        }),
      );
    }
  }
  return data;
}
