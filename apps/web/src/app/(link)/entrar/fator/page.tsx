// The challenge of the second factor (parity ID-008; D3): whoever has a verified factor and a session that did not use
// it types the code before any page of the logged area, then goes back to where they were.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { identityWords as t, readViewer, safeNext } from "../../../../domains/identidade/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { Logo } from "../../../../ui/logo.tsx";
import { ChallengeForm } from "./challenge-form.tsx";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function ChallengePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  const claims = await currentClaims();
  if (!claims) redirect(`/entrar?next=${encodeURIComponent(next)}`);
  const viewer = await readViewer(claims).catch(() => null);
  if (viewer?.code === "factor_missing") redirect("/fator");
  if (viewer && viewer.code !== "factor_due") redirect(next);
  return (
    <div className="flex flex-col gap-6 py-10">
      <Logo />
      <div className="flex flex-col gap-2">
        <h1 className="text-text-primary-dark text-2xl font-extrabold">{t("challenge.title")}</h1>
        <p className="text-text-secondary-dark">{t("challenge.lead")}</p>
      </div>
      <ChallengeForm
        next={next}
        words={{
          code: t("field.code"),
          confirm: t("factor.confirm"),
          confirming: t("factor.confirming"),
          errors: { wrong_code: t("factor.wrong"), unavailable: t("error.unavailable") },
          failed: t("error.failed"),
        }}
      />
      <p className="text-text-muted text-sm">{t("challenge.lost")}</p>
    </div>
  );
}
