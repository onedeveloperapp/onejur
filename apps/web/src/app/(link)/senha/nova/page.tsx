// The new password (parity ID-006), with the session the e-mail's link opened, or from Perfil (ID-039), where it goes
// back; under the rules of the sign-up.
import type { Metadata } from "next";
import { identityRefusals, identityWords as t } from "../../../../domains/identidade/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { ButtonLink } from "../../../../ui/button.tsx";
import { Logo } from "../../../../ui/logo.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { NewPasswordForm } from "../password-forms.tsx";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function NewPasswordPage({ searchParams }: { searchParams: Promise<{ de?: string }> }) {
  const { de } = await searchParams;
  const from = de === "perfil" || de === "conta" ? de : undefined;
  const claims = await currentClaims();
  return (
    <div className="flex flex-col gap-6 py-10">
      <Logo />
      <h1 className="text-text-primary-dark text-2xl font-extrabold">{t("password.new_title")}</h1>
      {claims ? (
        <NewPasswordForm
          from={from}
          words={{
            password: {
              label: t("field.password_new"),
              rules: {
                length: t("password.rule.length"),
                upper: t("password.rule.upper"),
                lower: t("password.rule.lower"),
                symbol: t("password.rule.symbol"),
              },
              met: t("password.rule.met"),
              missing: t("password.rule.missing"),
            },
            save: t("password.save"),
            saving: t("password.saving"),
            errors: {
              ...identityRefusals(),
              password_weak: t("error.password_weak"),
              unavailable: t("error.unavailable"),
            },
            failed: t("error.failed"),
          }}
        />
      ) : (
        <>
          <Notice tone="info">{t("password.no_link")}</Notice>
          <ButtonLink href="/senha" variant="outline" className="self-start">
            {t("password.title")}
          </ButtonLink>
        </>
      )}
    </div>
  );
}
