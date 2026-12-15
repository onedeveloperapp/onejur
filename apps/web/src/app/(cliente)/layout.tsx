// The root layout of the client's pages by token (docs/PLANO.md 4.6; parity CA-063, CA-067): a phone page in the
// firm's brand, with nothing of OneJur's frame, no tracker and no referrer.
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { rootClass } from "../../ui/font.ts";
import "../globals.css";
import { LOCALE } from "@onejur/content";

// Nor OneJur's art: no social card (app/opengraph-image.tsx would reach every page that names none) and an empty tab
// icon (a page that declares none gets /favicon.ico, OneJur's mark), until these pages have their own in the firm's
// brand (parity SP-020).
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: "no-referrer",
  openGraph: { images: [] },
  icons: { icon: "data:," },
};

export default function ClientLayout({ children }: { children: ReactNode }) {
  return (
    <html lang={LOCALE} className={rootClass}>
      <body className="bg-background-default min-h-dvh">{children}</body>
    </html>
  );
}
