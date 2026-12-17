// The firm's site (parity MK-056, MK-060, MK-062): what private.site_facts answers, read into the facts @onejur/site
// builds from. Pure: the database already chose what the site may show (the areas a person did not take out, who of the
// team said yes, the open vacancies, the approved articles); here each is shaped, given its address in the site and,
// for an image, the file of the firm the build reads its bytes from. The worker builds with it and the preview shows it.
import { mapPages, WRITTEN_ROLES } from "@onejur/site/map";
import type { SiteInput } from "@onejur/site/render";
import { slugOf, uniqueSlug } from "@onejur/site/slug";
import type {
  PageContent,
  SiteArticle,
  SiteFacts,
  SiteMember,
  SitePage,
  SiteRole,
  SiteVacancy,
} from "@onejur/site/types";

/** The colour of a site whose firm chose none: the package's own. */
export const DEFAULT_COLOUR = "#1f5f4a";

/** An image the build copies into the site: the firm's logo or a member's photo, both files of the firm. */
export interface SiteImage {
  fileId: string;
  /** Where its bytes are kept (docs.files.path). */
  storagePath: string;
  /** Where the site's pages point to it. */
  path: string;
  contentType: string;
}

/** Where the site answers: its label on the platform's domain, and the firm's own domain once OneJur saw it live. */
export interface SitePlace {
  subdomain: string;
  platformHost: string | null;
  customHost: string | null;
  publishedVersion: number;
}

export interface ReadFacts {
  facts: SiteFacts;
  images: SiteImage[];
  place: SitePlace | null;
  /** What the firm said the site should say, when it said something. */
  note: string | null;
}

type Json = Record<string, unknown>;

const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);
const obj = (value: unknown): Json =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Json) : {};
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const day = (value: unknown): string | null => {
  const found = text(value);
  return found && /^\d{4}-\d{2}-\d{2}$/u.test(found) ? found : null;
};
const digits = (value: unknown): string | null => {
  const found = (text(value) ?? "").replace(/\D/gu, "");
  return found.length >= 8 ? found : null;
};

/** The images a page may draw, by their declared type: the extension the site gives them. */
const IMAGE_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/svg+xml": "svg",
};

/** The file of an image as the facts give it ({file_id, path, mime}), at the site's address `base.<ext>`. */
function imageOf(value: unknown, base: string): SiteImage | null {
  const file = obj(value);
  const fileId = text(file.file_id);
  const storagePath = text(file.path);
  const contentType = text(file.mime)?.toLowerCase() ?? "";
  const ext = IMAGE_TYPES[contentType];
  if (!fileId || !storagePath || !ext) return null;
  return { fileId, storagePath, path: `${base}.${ext}`, contentType };
}

/**
 * The facts of a site from the database's answer, or null when there is none. `applyUrl` gives a vacancy's own page in
 * OneJur from its token, or null where OneJur has no address to give (the vacancy then stays out of the site).
 */
export function readSiteFacts(answer: unknown, applyUrl: (token: string) => string | null): ReadFacts | null {
  const root = obj(answer);
  const firm = obj(root.firm);
  const name = text(firm.name);
  if (!name) return null;
  const brand = obj(root.brand);
  const images: SiteImage[] = [];

  const logo = imageOf(brand.logo, "/marca/logo");
  if (logo) images.push(logo);
  const logoFile = obj(brand.logo);
  const logoWidth = Number(logoFile.width);
  const logoHeight = Number(logoFile.height);
  const colour = text(brand.color);

  const areaSlugs = new Set<string>();
  const areas = list(root.areas).flatMap((item) => {
    const area = obj(item);
    const id = text(area.id);
    const areaName = text(area.name);
    if (!id || !areaName) return [];
    const slug = uniqueSlug(slugOf(areaName), areaSlugs);
    areaSlugs.add(slug);
    return [{ id, name: areaName, slug }];
  });

  const team = list(root.team).flatMap((item): SiteMember[] => {
    const member = obj(item);
    const id = text(member.id);
    const memberName = text(member.name);
    const title = text(member.title);
    if (!id || !memberName || !title) return [];
    const photo = imageOf(member.photo, `/equipe/${id}`);
    if (photo) images.push(photo);
    return [
      {
        id,
        name: memberName,
        title,
        registrations: list(member.registrations)
          .map(text)
          .filter((value): value is string => Boolean(value)),
        areas: list(member.areas)
          .map(text)
          .filter((value): value is string => Boolean(value)),
        photoPath: photo?.path ?? null,
      },
    ];
  });

  const city = text(firm.city);
  const vacancySlugs = new Set<string>();
  const vacancies = list(root.vacancies).flatMap((item): SiteVacancy[] => {
    const vacancy = obj(item);
    const id = text(vacancy.id);
    const title = text(vacancy.title);
    const token = text(vacancy.token);
    const posted = day(vacancy.posted);
    const url = token ? applyUrl(token) : null;
    if (!id || !title || !url || !posted) return [];
    const slug = uniqueSlug(slugOf(title), vacancySlugs);
    vacancySlugs.add(slug);
    return [
      {
        id,
        slug,
        title,
        city,
        mode: null,
        description: text(vacancy.about) ?? title,
        posted,
        validThrough: null,
        applyUrl: url,
      },
    ];
  });

  const articles = list(root.articles).flatMap((item): SiteArticle[] => {
    const article = obj(item);
    const id = text(article.id);
    const slug = text(article.slug);
    const title = text(article.title);
    const description = text(article.description);
    const answerText = text(article.answer);
    const published = day(article.published);
    if (!id || !slug || !title || !description || !answerText || !published) return [];
    const author = obj(article.author);
    return [
      {
        id,
        slug,
        title,
        description,
        areaId: text(article.area_id),
        author: { name: text(author.name) ?? name, registration: text(author.registration) },
        published,
        updated: day(article.updated) ?? published,
        answer: answerText,
        sections: list(article.sections).flatMap((entry) => {
          const section = obj(entry);
          const question = text(section.question);
          const reply = text(section.answer);
          return question && reply ? [{ question, answer: reply }] : [];
        }),
        sources: list(article.sources).flatMap((entry) => {
          const source = obj(entry);
          const sourceName = text(source.name);
          return sourceName ? [{ name: sourceName, date: day(source.date) ?? "", url: null }] : [];
        }),
      },
    ];
  });

  const whatsapp = obj(root.whatsapp);
  const site = obj(root.site);
  const subdomain = text(site.subdomain);
  const place: SitePlace | null = subdomain
    ? {
        subdomain,
        platformHost: text(site.platform_host),
        customHost: text(site.custom_host),
        publishedVersion: Number(site.published_version) || 0,
      }
    : null;

  return {
    facts: {
      firm: {
        name,
        city,
        state: text(firm.state),
        address: text(firm.address),
        postalCode: text(firm.postal_code),
        phone: digits(firm.phone),
        email: text(firm.email),
        registration: text(firm.registration),
        cnpj: text(firm.cnpj),
        hours: null,
      },
      brand: {
        logoPath: logo?.path ?? null,
        logoSize: logo && logoWidth > 0 && logoHeight > 0 ? { width: logoWidth, height: logoHeight } : null,
        colour: colour && /^#[0-9a-f]{6}$/iu.test(colour) ? colour.toLowerCase() : DEFAULT_COLOUR,
      },
      whatsapp: { number: digits(whatsapp.number), attendant: text(whatsapp.attendant) },
      areas,
      team,
      vacancies,
      articles,
    },
    images,
    place,
    note: text(site.note),
  };
}

/**
 * The address a published site answers at: the firm's own domain once it is live, else its label on the platform's
 * domain; null while the operator has not given that domain (D11: only the preview exists then).
 */
export function siteOrigin(place: SitePlace | null): string | null {
  if (!place) return null;
  if (place.customHost) return `https://${place.customHost}`;
  return place.platformHost ? `https://${place.subdomain}.${place.platformHost}` : null;
}

/** The roles of the pages the database keeps: what OneJur writes, and the privacy page the code writes. */
export const KEPT_ROLES: ReadonlySet<SiteRole> = new Set([
  "inicio",
  "area",
  "equipe",
  "contato",
  "vagas",
  "artigos",
  "privacidade",
]);

/** A page as the database keeps it, with its head and whose the head is. */
export interface StoredPage {
  key: string;
  role: SiteRole;
  ref: string | null;
  path: string;
  title: string;
  description: string;
}

/** The written heads of the stored pages, for @onejur/site's map to keep them where they still fit. */
export function writtenHeads(
  pages: readonly Pick<StoredPage, "key" | "title" | "description">[],
): Map<string, { title: string; description: string }> {
  return new Map(pages.map((page) => [page.key, { title: page.title, description: page.description }]));
}

/** The pages of the map the database keeps, in the shape worker.site_map_saved takes. */
export function keptPages(pages: readonly SitePage[]): StoredPage[] {
  return pages
    .filter((page) => KEPT_ROLES.has(page.role))
    .map(({ key, role, ref, path, title, description }) => ({ key, role, ref, path, title, description }));
}

/** A page as the database answers it to the worker and the preview: its head, whose it is, and its words. */
export interface StoredRow {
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
