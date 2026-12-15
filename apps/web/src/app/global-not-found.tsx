// The page of an address no route has (parity SP-009): the logo, why, and the way back to the site's home and its
// contact, never to the logged area. It draws its own document, since the app has three root layouts; static.
import type { Metadata } from "next";
import { LOCALE } from "@onejur/content";
import { siteWords as t } from "../domains/site/index.ts";
import { buttonClass } from "../ui/button.tsx";
import { rootClass } from "../ui/font.ts";
import { Logo } from "../ui/logo.tsx";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = { title: t("not_found.title"), robots: { index: false, follow: false } };

export default function GlobalNotFound() {
  return (
    <html lang={LOCALE} className={rootClass}>
      <body className="bg-background-paper min-h-dvh">
        <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-start justify-center gap-6 px-6">
          <Link href="/" aria-label={t("nav.home")}>
            <Logo />
          </Link>
          <h1 className="text-text-primary-dark text-3xl font-extrabold">{t("not_found.title")}</h1>
          <p className="text-text-secondary-dark">{t("not_found.body")}</p>
          <div className="flex flex-wrap gap-3">
            <Link href="/" className={buttonClass("primary", "md", "no-underline")}>
              {t("not_found.home")}
            </Link>
            <Link href="/contato" className={buttonClass("outline", "md", "no-underline")}>
              {t("nav.contact")}
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}
