/**
 * The firm's public site (M7, item E): what OneJur knows of the firm, the pages of its map and what each page says.
 *
 * Everything here is data OneJur already holds (the firm's record, its areas, the team members who agreed to appear, its
 * open vacancies, the articles its lawyers approved) or text OneJur's AI wrote and the bar's check passed. Nothing is
 * read from the network and nothing is decided here: the map, the head and the pages are computed from these facts.
 */

/** Where a page stands in the site. */
export type SiteRole =
  "inicio" | "area" | "equipe" | "contato" | "vagas" | "vaga" | "artigos" | "artigo" | "privacidade";

export interface SiteFirm {
  name: string;
  /** The city and the state of the firm's address, for the titles and the structured data. */
  city: string | null;
  state: string | null;
  /** The address as one line, as the firm's papers write it. */
  address: string | null;
  postalCode: string | null;
  phone: string | null;
  email: string | null;
  /** The society's registration at the bar, as written ("OAB/GO 1.234"), when the firm is a society. */
  registration: string | null;
  cnpj: string | null;
  /** The hours the firm attends, as the firm wrote them, if it did. */
  hours: string | null;
}

export interface SiteBrand {
  /** The address of the logo inside the site (the build copies the file to it), or null when the firm has none. */
  logoPath: string | null;
  /** The logo's size in pixels, so the page keeps its room before it loads. */
  logoSize: { width: number; height: number } | null;
  /** The firm's main colour, "#rrggbb". */
  colour: string;
}

export interface SiteArea {
  id: string;
  name: string;
  slug: string;
}

export interface SiteMember {
  id: string;
  name: string;
  /** The person's function in the firm, as the site says it ("Sócia", "Advogado"). */
  title: string;
  /** Registrations at the bar, as written ("OAB/GO 12.345"). */
  registrations: string[];
  /** The names of the areas the person works in, when known. */
  areas: string[];
  /** The address of the photo inside the site, only when the person agreed to show it. */
  photoPath: string | null;
}

export interface SiteVacancy {
  id: string;
  slug: string;
  title: string;
  city: string | null;
  /** "presencial", "remoto" or "híbrido", as the vacancy says. */
  mode: string | null;
  description: string;
  /** The day it was opened, YYYY-MM-DD. */
  posted: string;
  /** The day it closes, YYYY-MM-DD, when it has one. */
  validThrough: string | null;
  /** The vacancy's own page in OneJur, where the application, its acceptance and the talent bank are. */
  applyUrl: string;
}

export interface SiteArticleSource {
  name: string;
  /** The date of the source as the article cites it, YYYY-MM-DD. */
  date: string;
  url: string | null;
}

export interface SiteArticle {
  id: string;
  slug: string;
  title: string;
  description: string;
  areaId: string | null;
  author: { name: string; registration: string | null };
  /** YYYY-MM-DD. */
  published: string;
  updated: string;
  /** The direct answer, right below the title. */
  answer: string;
  /** The questions that come next, each with its answer below. */
  sections: { question: string; answer: string }[];
  sources: SiteArticleSource[];
}

export interface SiteFacts {
  firm: SiteFirm;
  brand: SiteBrand;
  /** The firm's WhatsApp number in digits with the country code, and the attendant's name. */
  whatsapp: { number: string | null; attendant: string | null };
  areas: SiteArea[];
  /** Only the members who agreed to appear on the site. */
  team: SiteMember[];
  /** Only the open vacancies. */
  vacancies: SiteVacancy[];
  /** Only the articles their author approved. */
  articles: SiteArticle[];
}

/** One page of the map: where it is, what it is, and what Google shows of it. */
export interface SitePage {
  key: string;
  role: SiteRole;
  /** The area, vacancy or article the page is of. */
  ref: string | null;
  path: string;
  title: string;
  description: string;
}

/** A block of a page that OneJur's AI wrote. Each has a key, so a person can ask OneJur to rewrite that block alone. */
export type ContentBlock =
  | { key: string; kind: "text"; heading: string | null; paragraphs: string[] }
  | { key: string; kind: "steps"; heading: string; steps: { title: string; text: string }[] }
  | { key: string; kind: "questions"; heading: string; items: { question: string; answer: string }[] };

/** What OneJur's AI wrote for a page: its title on the page, the sentence under it, its blocks and its line in a list. */
export interface PageContent {
  /** The page's one h1. */
  heading: string;
  lead: string;
  blocks: ContentBlock[];
  /** One sentence that stands for the page where another page lists it (an area's card on the home). */
  summary: string | null;
}

/** A file of the published site, at its path under the site's root. */
export interface SiteFile {
  path: string;
  contentType: string;
  /** Text for the pages and the two files of the root; base64 for an image. */
  body: string;
  encoding: "utf8" | "base64";
}
