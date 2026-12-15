// The root layout of the public site (docs/PLANO.md 4.6; parity SP-010): static, with no client's theme, no toast or
// menu provider and no catalog in the HTML; the header, the footer and the site's structured data once. What the frame
// reads of the platform (the company, the main action, whether the help and the blog have an article) is read at the
// build and when an operator's command moves its tag, never on a visit. No loading boundary above a public page, so a
// missing page answers a real 404 and a moved one a real redirect.
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { BRAND, LOCALE } from "@onejur/content";
import {
  readSiteFrame,
  SITE_URL,
  SiteFooter,
  SiteHeader,
  SiteJsonLd,
  SupportButton,
} from "../../domains/site/index.ts";
import { BRAND_ICONS } from "../../ui/brand-icons.ts";
import { rootClass } from "../../ui/font.ts";
import "../globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${BRAND.name} · ${BRAND.tagline}`, template: `%s | ${BRAND.name}` },
  icons: BRAND_ICONS,
};

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const frame = await readSiteFrame();
  return (
    <html lang={LOCALE} className={rootClass}>
      <body className="bg-background-paper flex min-h-dvh flex-col">
        <SiteJsonLd />
        <SiteHeader frame={frame} />
        <main id="conteudo" className="flex flex-1 flex-col">
          {children}
        </main>
        <SiteFooter frame={frame} />
        <SupportButton frame={frame} />
      </body>
    </html>
  );
}
