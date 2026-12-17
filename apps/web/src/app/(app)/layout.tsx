// The root layout of the logged area (docs/PLANO.md 4.6): the document, the face and the palette, light or dark as the
// person chose on this device (parity ID-012). The frame (menu,
// header with the bell and the drawer of what waits, the line "o OneJur está atrasado") is the layout of (casca), so
// the kit's page, which is not published, can draw the frame with invented data and no session.
import type { Metadata } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { BRAND_ICONS } from "../../ui/brand-icons.ts";
import { rootClass } from "../../ui/font.ts";
import { THEME_COOKIE, themeFrom } from "../../ui/theme.ts";
import { KitWordsProvider } from "../../ui/unsaved.tsx";
import { kitWords } from "../../ui/words.ts";
import "../globals.css";
import { LOCALE } from "@onejur/content";

export const metadata: Metadata = { icons: BRAND_ICONS };

export default async function AppLayout({ children }: { children: ReactNode }) {
  const dark = themeFrom((await cookies()).get(THEME_COOKIE)?.value) === "dark";
  return (
    <html lang={LOCALE} className={dark ? `${rootClass} dark` : rootClass}>
      <body className="min-h-dvh">
        <KitWordsProvider words={kitWords()}>{children}</KitWordsProvider>
      </body>
    </html>
  );
}
