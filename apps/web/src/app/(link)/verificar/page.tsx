// Checking a document OneJur issued (parity CA-059), public in the light layout: anybody types the code printed at the
// foot of its pages and goes to what it names. No tracker, no referrer, out of the index.
import { normalizeVerifyCode } from "@onejur/documents/codes";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { casesWords as t } from "../../../domains/casos/index.ts";
import { Logo } from "../../../ui/logo.tsx";
import { CodeForm } from "./code-form.tsx";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: t("verify.title"),
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ codigo?: string | string[] }> }) {
  const typed = (await searchParams).codigo;
  const value = typeof typed === "string" ? typed.slice(0, 40) : undefined;
  const code = value ? normalizeVerifyCode(value) : null;
  if (code) redirect(`/verificar/${code}`);
  return (
    <div className="flex flex-col gap-6 py-10">
      <Logo />
      <div className="flex flex-col gap-2">
        <h1 className="text-text-primary-dark text-2xl font-extrabold">{t("verify.title")}</h1>
        <p className="text-text-secondary-dark">{t("verify.lead")}</p>
      </div>
      <CodeForm
        label={t("verify.code")}
        hint={t("verify.code_hint")}
        submit={t("verify.submit")}
        value={value}
        error={value ? t("verify.code_invalid") : undefined}
      />
    </div>
  );
}
