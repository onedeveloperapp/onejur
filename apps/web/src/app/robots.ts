// What a search engine may read (parity SP-019): the site, and never the API, the operator's console, the logged area
// or the pages by link, which also say noindex. With the app on its own address (D11), its robots will refuse all.
import type { MetadataRoute } from "next";
import { absoluteUrl } from "../domains/site/index.ts";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/admin",
          "/inicio",
          "/casos",
          "/settings",
          "/configurar",
          "/c/",
          "/convite/",
          "/parar-email/",
        ],
      },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
