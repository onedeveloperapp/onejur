// The second factor, registered before anything else (parity ID-007; D3): every person of a firm signs in with the
// password and a code of an authenticator app, the issuer OneJur. A person who already has one goes to its challenge;
// one who already used it, onward.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { identityWords as t, readViewer, startFactor } from "../../../domains/identidade/index.ts";
import { currentClaims } from "../../../infra/session.ts";
import { ButtonLink } from "../../../ui/button.tsx";
import { Logo } from "../../../ui/logo.tsx";
import { Notice } from "../../../ui/notice.tsx";
import { FactorForm } from "./factor-form.tsx";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function FactorPage() {
  const claims = await currentClaims();
  if (!claims) redirect("/entrar");
  const viewer = await readViewer(claims).catch(() => null);
  if (viewer?.code === "factor_due") redirect("/entrar/fator");
  if (viewer && viewer.code !== "factor_missing") redirect("/inicio");
  const { start } = await startFactor();
  return (
    <div className="flex flex-col gap-6 py-10">
      <Logo />
      <div className="flex flex-col gap-2">
        <h1 className="text-text-primary-dark text-2xl font-extrabold">{t("factor.title")}</h1>
        <p className="text-text-secondary-dark">{t("factor.lead")}</p>
      </div>
      {!start ? (
        <>
          <Notice tone="error">{t("factor.start_failed")}</Notice>
          <ButtonLink href="/fator" variant="outline" className="self-start">
            {t("factor.retry")}
          </ButtonLink>
        </>
      ) : (
        <>
          <ol className="text-text-primary flex list-decimal flex-col gap-4 pl-5">
            <li>
              <p>{t("factor.scan")}</p>
              {/* The service draws the code as an SVG in a data address: an image of the page, never a request. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={start.qr}
                alt={t("factor.qr_alt")}
                width={176}
                height={176}
                className="bg-background-paper mt-3 rounded-md"
              />
              <p className="text-text-muted mt-3 text-sm">{t("factor.key")}</p>
              <code className="bg-grey-50 text-text-primary mt-1 block rounded-md px-3 py-2 font-mono text-sm break-all">
                {start.secret}
              </code>
            </li>
            <li>
              <p>{t("factor.type")}</p>
            </li>
          </ol>
          <FactorForm
            factorId={start.factorId}
            words={{
              code: t("field.code"),
              confirm: t("factor.confirm"),
              confirming: t("factor.confirming"),
              errors: { wrong_code: t("factor.wrong"), unavailable: t("error.unavailable") },
              failed: t("error.failed"),
            }}
          />
        </>
      )}
    </div>
  );
}
