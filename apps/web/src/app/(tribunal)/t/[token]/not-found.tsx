// A test court's link that opens nothing (parity TB-105): a real 404, with the brand, why, and the ways on: into
// OneJur, where the operator makes a new link for the test firm, or to the support's contact on the site.
import Link from "next/link";
import { tribunaisWords as t } from "../../../../domains/tribunais/index.ts";
import { buttonClass } from "../../../../ui/button.tsx";
import { Logo } from "../../../../ui/logo.tsx";

export default function TestCourtNotFound() {
  return (
    <div className="flex flex-col items-start gap-6">
      <Logo />
      <h1 className="text-text-primary-dark text-2xl font-extrabold">{t("testcourt.not_found_title")}</h1>
      <p className="text-text-secondary-dark m-0">{t("testcourt.not_found")}</p>
      <div className="flex flex-wrap gap-3">
        <Link href="/entrar" className={buttonClass("primary", "md", "no-underline")}>
          {t("testcourt.sign_in")}
        </Link>
        <Link href="/contato" className={buttonClass("outline", "md", "no-underline")}>
          {t("testcourt.support")}
        </Link>
      </div>
    </div>
  );
}
