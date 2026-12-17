/**
 * The map of the firm's site: which pages it has, where each lives and what Google shows of each.
 *
 * Adapted from the site map of flyee.club's conversion-pages 1.8.0 (the type "institucional", D15 of flyee's
 * PLANO-JORNADA): the site starts from the map, every page carries the head of the map, and no title nor description
 * repeats in another page, because the search would show only one of them. A law firm speaks of areas, so an area's
 * page lives under /areas; the vacancies are "Trabalhe conosco" (M7, item L); and OneJur adds the privacy page.
 */

import type { SiteFacts, SitePage, SiteRole } from "@onejur/site/types";
import { PATH, fold } from "@onejur/site/slug";

/** What each place of the site is, said to OneJur's AI and to a person. */
export const ROLES: Record<SiteRole, string> = {
  inicio: "a página inicial",
  area: "a página de uma área do escritório",
  equipe: "a página da equipe",
  contato: "a página de contato",
  vagas: "a página Trabalhe conosco, com as vagas abertas",
  vaga: "a página de uma vaga",
  artigos: "a lista dos artigos",
  artigo: "um artigo",
  privacidade: "a página de privacidade",
};

/** The roles whose words OneJur's AI writes; the others are drawn from the firm's data alone. */
export const WRITTEN_ROLES: readonly SiteRole[] = ["inicio", "area", "equipe", "contato", "vagas", "artigos"];

/** The limits OneJur keeps a title and a description to. Google fixes none: a result cuts what does not fit. */
export const TITLE_MAX = 60;
export const DESCRIPTION_MAX = 155;

export interface WantedPage {
  key: string;
  role: SiteRole;
  ref: string | null;
  path: string;
}

/**
 * The pages the site has, in the order of its menu: the home, one page per area, the team when somebody agreed to
 * appear, the contact, "Trabalhe conosco" and a page per vacancy when one is open, the articles when one is
 * published, and the privacy page.
 */
export function wantedPages(facts: SiteFacts): WantedPage[] {
  const pages: WantedPage[] = [{ key: "inicio", role: "inicio", ref: null, path: "/" }];
  for (const area of facts.areas)
    pages.push({ key: `area-${area.id}`, role: "area", ref: area.id, path: `/areas/${area.slug}` });
  if (facts.team.length > 0) pages.push({ key: "equipe", role: "equipe", ref: null, path: "/equipe" });
  pages.push({ key: "contato", role: "contato", ref: null, path: "/contato" });
  if (facts.vacancies.length > 0) {
    pages.push({ key: "vagas", role: "vagas", ref: null, path: "/trabalhe-conosco" });
    for (const vacancy of facts.vacancies)
      pages.push({
        key: `vaga-${vacancy.id}`,
        role: "vaga",
        ref: vacancy.id,
        path: `/trabalhe-conosco/${vacancy.slug}`,
      });
  }
  if (facts.articles.length > 0) {
    pages.push({ key: "artigos", role: "artigos", ref: null, path: "/artigos" });
    for (const article of facts.articles)
      pages.push({ key: `artigo-${article.id}`, role: "artigo", ref: article.id, path: `/artigos/${article.slug}` });
  }
  pages.push({ key: "privacidade", role: "privacidade", ref: null, path: "/privacidade" });
  return pages;
}

const place = (facts: SiteFacts): string | null => facts.firm.city;

const cut = (text: string, max: number): string => {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const room = clean.slice(0, max);
  const space = room.lastIndexOf(" ");
  return (space > max * 0.6 ? room.slice(0, space) : room).replace(/[\s,;:.·]+$/, "");
};

/** "Direito do Consumidor em Goiânia · Prado Advocacia", shortened to fit, never past TITLE_MAX. */
function titled(subject: string, facts: SiteFacts): string {
  const city = place(facts);
  const firm = facts.firm.name;
  const full = city ? `${subject} em ${city} · ${firm}` : `${subject} · ${firm}`;
  if (full.length <= TITLE_MAX) return full;
  const short = `${subject} · ${firm}`;
  return short.length <= TITLE_MAX ? short : cut(subject, TITLE_MAX);
}

/**
 * The title OneJur proposes for a page from the firm's own facts. OneJur's AI may write a better one (the map task); a
 * person may write over either.
 */
export function proposedTitle(page: WantedPage, facts: SiteFacts): string {
  const firm = facts.firm.name;
  switch (page.role) {
    case "inicio": {
      const city = place(facts);
      return cut(city ? `${firm} · Advogados em ${city}` : `${firm} · Advogados`, TITLE_MAX);
    }
    case "area":
      return titled(facts.areas.find((area) => area.id === page.ref)?.name ?? "Área", facts);
    case "equipe":
      return cut(`Equipe · ${firm}`, TITLE_MAX);
    case "contato":
      return titled("Contato", facts);
    case "vagas":
      return cut(`Trabalhe conosco · ${firm}`, TITLE_MAX);
    case "vaga": {
      const vacancy = facts.vacancies.find((item) => item.id === page.ref);
      return cut(`${vacancy?.title ?? "Vaga"} · Trabalhe conosco · ${firm}`, TITLE_MAX);
    }
    case "artigos":
      return cut(`Artigos · ${firm}`, TITLE_MAX);
    case "artigo":
      return cut(facts.articles.find((item) => item.id === page.ref)?.title ?? "Artigo", TITLE_MAX);
    case "privacidade":
      return cut(`Privacidade · ${firm}`, TITLE_MAX);
  }
}

/** The description OneJur proposes from the facts alone, for the pages whose words come from data. */
export function proposedDescription(page: WantedPage, facts: SiteFacts): string {
  const firm = facts.firm.name;
  const city = place(facts);
  const areas = facts.areas.map((area) => area.name);
  switch (page.role) {
    case "inicio":
      return cut(
        `${firm}, escritório de advocacia${city ? ` em ${city}` : ""}${areas.length ? `: ${joinList(areas)}` : ""}. WhatsApp, telefone e endereço do escritório.`,
        DESCRIPTION_MAX,
      );
    case "area": {
      const name = facts.areas.find((area) => area.id === page.ref)?.name ?? "esta área";
      return cut(
        `Como o ${firm} atende em ${name}${city ? ` em ${city}` : ""}, do primeiro contato ao fim do caso.`,
        DESCRIPTION_MAX,
      );
    }
    case "equipe":
      return cut(`Os advogados do ${firm}, com a área e a inscrição na OAB de cada um.`, DESCRIPTION_MAX);
    case "contato":
      return cut(`WhatsApp, telefone, e-mail, endereço e horário de atendimento do ${firm}.`, DESCRIPTION_MAX);
    case "vagas":
      return cut(`As vagas abertas no ${firm} e como se candidatar.`, DESCRIPTION_MAX);
    case "vaga": {
      const vacancy = facts.vacancies.find((item) => item.id === page.ref);
      return cut(
        `${vacancy?.title ?? "Vaga"} no ${firm}${vacancy?.city ? `, em ${vacancy.city}` : ""}. Veja a vaga e candidate-se.`,
        DESCRIPTION_MAX,
      );
    }
    case "artigos":
      return cut(
        `Respostas às perguntas que mais chegam ao ${firm}, escritas pelos advogados do escritório.`,
        DESCRIPTION_MAX,
      );
    case "artigo":
      return cut(facts.articles.find((item) => item.id === page.ref)?.description ?? "", DESCRIPTION_MAX);
    case "privacidade":
      return cut(
        `Como o ${firm} trata os dados de quem fala com o escritório ou se candidata a uma vaga.`,
        DESCRIPTION_MAX,
      );
  }
}

/** "a, b e c". */
export function joinList(items: readonly string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} e ${items[items.length - 1]}`;
}

export type MapProblem =
  | { code: "title_missing" | "description_missing" | "path_invalid"; key: string }
  | { code: "title_too_long" | "description_too_long"; key: string; length: number }
  | { code: "title_repeated" | "description_repeated" | "path_repeated"; key: string; other: string };

/**
 * What is wrong with the map: an empty or too long title or description, an invalid path, and a title, a
 * description or a path another page also has. A page with nothing wrong is in no problem.
 */
export function reviewMap(pages: readonly SitePage[]): MapProblem[] {
  const problems: MapProblem[] = [];
  const seen = {
    title: new Map<string, string>(),
    description: new Map<string, string>(),
    path: new Map<string, string>(),
  };
  for (const page of pages) {
    const title = page.title.trim();
    const description = page.description.trim();
    if (!title) problems.push({ code: "title_missing", key: page.key });
    else if (title.length > TITLE_MAX) problems.push({ code: "title_too_long", key: page.key, length: title.length });
    if (!description) problems.push({ code: "description_missing", key: page.key });
    else if (description.length > DESCRIPTION_MAX)
      problems.push({ code: "description_too_long", key: page.key, length: description.length });
    if (!PATH.test(page.path)) problems.push({ code: "path_invalid", key: page.key });

    const titleKey = fold(title);
    const descriptionKey = fold(description);
    if (title && seen.title.has(titleKey))
      problems.push({ code: "title_repeated", key: page.key, other: seen.title.get(titleKey)! });
    else if (title) seen.title.set(titleKey, page.key);
    if (description && seen.description.has(descriptionKey))
      problems.push({ code: "description_repeated", key: page.key, other: seen.description.get(descriptionKey)! });
    else if (description) seen.description.set(descriptionKey, page.key);
    if (seen.path.has(page.path))
      problems.push({ code: "path_repeated", key: page.key, other: seen.path.get(page.path)! });
    else seen.path.set(page.path, page.key);
  }
  return problems;
}

/**
 * The map's pages with their titles and descriptions: what a person wrote first, then what OneJur's AI wrote, then what
 * OneJur proposes from the facts. A written title that would repeat another page's, or pass the limit, gives way to the
 * proposed one, so the map that comes out has no repetition the proposals themselves do not have.
 */
export function mapPages(
  facts: SiteFacts,
  written: ReadonlyMap<string, { title?: string | null; description?: string | null }> = new Map(),
): SitePage[] {
  const titles = new Set<string>();
  const descriptions = new Set<string>();
  return wantedPages(facts).map((page) => {
    const prior = written.get(page.key) ?? {};
    const pick = (candidate: string | null | undefined, fallback: string, max: number, used: Set<string>): string => {
      const clean = (candidate ?? "").replace(/\s+/g, " ").trim();
      const chosen = clean && clean.length <= max && !used.has(fold(clean)) ? clean : fallback;
      used.add(fold(chosen));
      return chosen;
    };
    return {
      ...page,
      title: pick(prior.title, proposedTitle(page, facts), TITLE_MAX, titles),
      description: pick(prior.description, proposedDescription(page, facts), DESCRIPTION_MAX, descriptions),
    };
  });
}
