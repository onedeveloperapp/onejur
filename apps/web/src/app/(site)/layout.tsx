// The root layout of the public site (docs/PLANO.md 4.6): static, with no client's theme, no toast or menu provider and
// no catalog in the HTML. F8 builds the site on it.
import type { ReactNode } from "react";
import { rootClass } from "../../ui/font.ts";
import "../globals.css";
import { LOCALE } from "@onejur/content";

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <html lang={LOCALE} className={rootClass}>
      <body className="bg-background-paper min-h-dvh">{children}</body>
    </html>
  );
}
