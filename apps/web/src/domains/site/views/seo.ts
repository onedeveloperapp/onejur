// What a search engine and a shared link read of each public page (parity SP-017): its own title and description, the
// canonical address, the Open Graph of the site with the social card named (a page that sets openGraph replaces the one
// it inherits whole, so the card is named in each), and nothing in another language while the site has one (rule 15).
import type { Metadata } from "next";
import { BRAND } from "@onejur/content";

/**
 * The site's own address (D11: the domain is the owner's; until it comes, the environment's origin): the canonical of
 * every page, the structured data and the sitemap are written from it, never from a request.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? process.env.APP_ORIGIN ?? "http://localhost:3000").replace(
  /\/+$/u,
  "",
);

/** `/contato` is the site's host plus `/contato`; `/` is the bare host. */
export const absoluteUrl = (address: string) => `${SITE_URL}${address === "/" ? "" : address}`;

const SOCIAL_CARD = { url: "/opengraph-image", width: 1200, height: 630, alt: `${BRAND.name}: ${BRAND.tagline}` };

export function pageMetadata({
  path,
  title,
  description,
  type = "website",
  index = true,
  absoluteTitle = false,
}: {
  path: string;
  title: string;
  description: string;
  type?: "website" | "article";
  /** A page by link or one that only acts never enters the index. */
  index?: boolean;
  /** The home's title is the whole title, with no "| OneJur" after it. */
  absoluteTitle?: boolean;
}): Metadata {
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: absoluteUrl(path) },
    openGraph: {
      type,
      url: absoluteUrl(path),
      siteName: BRAND.name,
      locale: "pt_BR",
      title: absoluteTitle ? title : `${title} | ${BRAND.name}`,
      description,
      images: [SOCIAL_CARD],
    },
    robots: index ? undefined : { index: false, follow: false },
  };
}
