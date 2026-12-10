import type { Metadata } from "next";
import { identityWords as t, safeNext } from "../../../domains/identidade/index.ts";
import { browserConfig } from "../../../infra/session.ts";
import { Logo } from "../../../ui/logo.tsx";
import { Notice } from "../../../ui/notice.tsx";
import { SignInForm } from "./sign-in-form.tsx";

// Sign in (docs/PLANO.md 4.3), on the server: the page ships no Supabase library (measure 7). After it, to the page
// that asked (only a path of this app), or to the start of the logged area, whose gate sends on.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function SignIn({ searchParams }: { searchParams: Promise<{ next?: string; aviso?: string }> }) {
  const params = await searchParams;
  return (
    <div className="flex flex-col gap-6">
      <Logo />
      <h1 className="text-text-primary-dark text-2xl font-extrabold">Entrar no OneJur</h1>
      {params.aviso === "link" ? <Notice tone="info">{t("signin.link_failed")}</Notice> : null}
      {browserConfig() ? (
        <SignInForm next={safeNext(params.next)} forgot={t("signin.forgot")} />
      ) : (
        <p className="text-text-secondary-dark">A entrada não está disponível neste ambiente.</p>
      )}
    </div>
  );
}
