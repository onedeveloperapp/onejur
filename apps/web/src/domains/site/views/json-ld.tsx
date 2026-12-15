// Structured data of the public site (parity SP-021): only through these components, never a hand-written script.
// JsonLd escapes "<" so a text can never close the script; the site's Organization and WebSite go once, in the layout.
import { BRAND, withBrand } from "@onejur/content";
import { BRAND_IMAGES } from "../../../ui/brand-icons.ts";
import { absoluteUrl, SITE_URL } from "./seo.ts";

export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      // The one place structured data is written, escaped below.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</gu, "\\u003c") }}
    />
  );
}

export function SiteJsonLd() {
  return (
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "Organization",
            "@id": `${SITE_URL}#organization`,
            name: BRAND.name,
            url: SITE_URL,
            logo: absoluteUrl(BRAND_IMAGES.mark512),
            description: withBrand(BRAND.description),
          },
          {
            "@type": "WebSite",
            "@id": `${SITE_URL}#website`,
            name: BRAND.name,
            url: SITE_URL,
            inLanguage: "pt-BR",
            publisher: { "@id": `${SITE_URL}#organization` },
          },
        ],
      }}
    />
  );
}

/** The trail of an inner page: the site's home first, then each step to it. */
export function BreadcrumbJsonLd({ items }: { items: readonly { name: string; path: string }[] }) {
  return (
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [{ name: BRAND.name, path: "/" }, ...items].map((item, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: item.name,
          item: absoluteUrl(item.path),
        })),
      }}
    />
  );
}
