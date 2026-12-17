// What a code names (parity CA-059), public in the light layout: the firm that issued the document through OneJur,
// its kind, version and day, whether it was withdrawn or replaced, and the comparison of the visitor's own file, made
// in their browser. Never the document's title nor its content nor whose it is. No tracker, no referrer, out of the
// index.
import { formatVerifyCode, normalizeVerifyCode } from "@onejur/documents/codes";
import type { Metadata } from "next";
import { casesDay as day, casesHas, casesWords as t } from "../../../../domains/casos/index.ts";
import { readVerification } from "../../../../domains/documentos/index.ts";
import { Logo } from "../../../../ui/logo.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { CodeForm } from "../code-form.tsx";
import { FileCheck } from "./file-check.tsx";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: t("verify.title"),
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function VerifiedPage({ params }: { params: Promise<{ code: string }> }) {
  const asked = (await params).code;
  const code = normalizeVerifyCode(asked);
  const found = code ? await readVerification(code).catch(() => undefined) : null;
  // The code that found nothing stays in the field, to be checked against the paper.
  const form = (
    <CodeForm
      label={t("verify.code")}
      hint={t("verify.code_hint")}
      submit={t("verify.submit")}
      value={code ? formatVerifyCode(code) : asked.slice(0, 20)}
    />
  );
  if (found === undefined || !found) {
    return (
      <div className="flex flex-col gap-6 py-10">
        <Logo />
        <h1 className="text-text-primary-dark text-2xl font-extrabold">{t("verify.title")}</h1>
        <Notice tone="warning">{found === undefined ? t("verify.unavailable") : t("verify.none")}</Notice>
        {form}
      </div>
    );
  }
  const kindKey = `verify.kind.${found.kind}`;
  const rows: [string, string][] = [
    [t("verify.row.kind"), casesHas(kindKey) ? t(kindKey) : t("verify.kind.other")],
    [t("verify.row.version"), String(found.version)],
    [t("verify.row.issued"), day(found.issued_at)],
    [t("verify.row.code"), formatVerifyCode(code ?? "")],
  ];
  return (
    <div className="flex flex-col gap-6 py-10">
      <Logo />
      <div className="flex flex-col gap-2">
        <h1 className="text-text-primary-dark text-2xl font-extrabold">{t("verify.found_title")}</h1>
        <p className="text-text-secondary-dark">{t("verify.issued_by", { firm: found.firm })}</p>
      </div>
      {found.state === "revoked" ? (
        <Notice tone="warning">{t("verify.revoked", { day: day(found.revoked_at ?? found.issued_at) })}</Notice>
      ) : found.replaced_at ? (
        <Notice tone="info">{t("verify.replaced", { day: day(found.replaced_at) })}</Notice>
      ) : (
        <Notice tone="success">{t("verify.valid")}</Notice>
      )}
      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-text-muted">{label}</dt>
            <dd className="text-text-primary m-0 font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <section className="flex flex-col gap-3">
        <h2 className="text-text-primary-dark m-0 text-base font-bold">{t("verify.compare_title")}</h2>
        <FileCheck
          sha256={found.sha256}
          words={{
            pick: t("verify.compare_pick"),
            hint: t("verify.compare_hint"),
            reading: t("verify.compare_reading"),
            same: t("verify.compare_same"),
            different: t("verify.compare_different"),
            failed: t("verify.compare_failed"),
          }}
        />
      </section>
    </div>
  );
}
