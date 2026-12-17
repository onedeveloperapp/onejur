import type { Metadata } from "next";
import { identityTemplate, identityWords as t, safeNext } from "../../../domains/identidade/index.ts";
import { browserConfig } from "../../../infra/session.ts";
import { Logo } from "../../../ui/logo.tsx";
import { Notice } from "../../../ui/notice.tsx";
import { SignInForm, type SignInWords } from "./sign-in-form.tsx";

// Sign in (docs/PLANO.md 4.3), on the server: the page ships no Supabase library (measure 7). After it, to the page
// that asked (only a path of this app), or to the start of the logged area, whose gate sends on.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

function signInWords(): SignInWords {
  return {
    email: t("field.email"),
    password: t("signin.password"),
    enter: t("signin.enter"),
    entering: t("signin.entering"),
    forgot: t("signin.forgot"),
    errors: {
      invalid_credentials: t("signin.invalid_credentials"),
      email_not_confirmed: t("signin.email_not_confirmed"),
      rate_limited: t("signin.rate_limited"),
      failed: t("signin.failed"),
      unavailable: t("error.unavailable"),
    },
    notConfirmedTo: identityTemplate("signin.not_confirmed_to"),
    resend: t("signin.resend"),
    resendWait: identityTemplate("signin.resend_wait"),
    resending: t("signin.resending"),
    resent: identityTemplate("signin.resent"),
    resendLimited: t("error.rate_limited"),
    resendFailed: t("error.failed"),
  };
}

export default async function SignIn({ searchParams }: { searchParams: Promise<{ next?: string; aviso?: string }> }) {
  const params = await searchParams;
  return (
    <div className="flex flex-col gap-6">
      <Logo />
      <h1 className="text-text-primary-dark text-2xl font-extrabold">{t("signin.title")}</h1>
      {params.aviso === "link" ? <Notice tone="info">{t("signin.link_failed")}</Notice> : null}
      {browserConfig() ? (
        <SignInForm next={safeNext(params.next)} words={signInWords()} />
      ) : (
        <p className="text-text-secondary-dark">{t("error.unavailable")}</p>
      )}
    </div>
  );
}
