// Seus dados for an account in no firm (parity ID-A13): the same cards, reached from /comecar.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { gateFor, identityWords as t, readMyDataRequest } from "../../../../domains/identidade/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { ButtonLink } from "../../../../ui/button.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Logo } from "../../../../ui/logo.tsx";
import { PersonalData } from "../../../_dados/personal-data.tsx";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: t("settings.data"), robots: { index: false, follow: false } };

export default async function StartDataPage() {
  const claims = await currentClaims();
  if (!claims) redirect("/entrar?next=%2Fcomecar%2Fseus-dados");
  const read = await readMyDataRequest(claims).catch(() => null);
  if (read?.viewer.code === "ok") redirect("/settings/seus-dados");
  if (read && (read.viewer.code !== "no_firm" || read.viewer.terms_due)) {
    redirect(gateFor(read.viewer, "/comecar") ?? "/comecar");
  }
  if (read?.viewer.operator) redirect("/admin");
  return (
    <div className="flex flex-col gap-6 py-10">
      <Logo />
      <h1 className="text-text-primary-dark text-2xl font-extrabold">{t("settings.data")}</h1>
      {read?.data ? <PersonalData data={read.data} /> : <CardFailed what={t("data.what")} />}
      <ButtonLink href="/comecar" variant="text" size="sm" className="self-start">
        {t("data.back")}
      </ButtonLink>
    </div>
  );
}
