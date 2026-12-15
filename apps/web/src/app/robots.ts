// What a search engine may read (parity SP-019): the site, and never the API, the operator's console, the logged area
// or the pages by link, which also say noindex. With the app on its own address (D11), its robots will refuse all. An
// environment that is not the public one (SITE_INDEX=off, the staging) refuses everything, read at each ask, so one
// build serves both.
import type { MetadataRoute } from "next";
import { absoluteUrl } from "../domains/site/index.ts";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  if (process.env.SITE_INDEX === "off") return { rules: [{ userAgent: "*", disallow: "/" }] };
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
          "/parar-resumo/",
          "/vaga/",
        ],
      },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
