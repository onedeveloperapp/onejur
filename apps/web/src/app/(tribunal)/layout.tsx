// The test court's root layout (parity TB-105): a page by link, wider than the sign-in pages, with no frame of the
// logged area; it stands where a court stands, and never shows a client's page.
import type { ReactNode } from "react";
import { rootClass } from "../../ui/font.ts";
import "../globals.css";
import { LOCALE } from "@onejur/content";

// A page by link: its token never leaves in a Referer.
export const metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" as const };

export default function TestCourtLayout({ children }: { children: ReactNode }) {
  return (
    <html lang={LOCALE} className={rootClass}>
      <body className="min-h-dvh">
        <main className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-10">{children}</main>
      </body>
    </html>
  );
}
