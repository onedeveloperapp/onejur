// What the page of "Plano e pagamentos" and the panel of who pays share (parity ID-055): the words of the form and its
// refusals, and the body of the panel, read when it opens; only who manages the firm account changes who pays. With no
// billing profile yet, the form opens with what the firm already gave OneJur, as the checkout does (payer-of.ts).
import {
  billingRefusal,
  billingRefusals,
  billingWords as t,
  readBilling,
} from "../../../../../domains/escritorio/index.ts";
import { currentClaims } from "../../../../../infra/session.ts";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Notice } from "../../../../../ui/notice.tsx";
import { Skeleton } from "../../../../../ui/skeleton.tsx";
import { payerOf } from "../../assinatura/payer-of.ts";
import { PayerForm, type PayerWords } from "./payer-form.tsx";

const REFUSALS = [
  "name_invalid",
  "document_invalid",
  "email_invalid",
  "postal_code_invalid",
  "number_invalid",
  "phone_invalid",
] as const;

function payerWords(): PayerWords {
  return {
    fields: {
      name: t("payer.name"),
      document: t("payer.document"),
      email: t("payer.email"),
      postalCode: t("payer.postal_code"),
      addressNumber: t("payer.address_number"),
      phone: t("payer.phone"),
    },
    documentInvalid: t("error.document_invalid"),
    save: t("payer.save"),
    saving: t("payer.saving"),
    failed: billingRefusal("failed"),
    errors: billingRefusals(REFUSALS),
  };
}

export async function PayerBody({ inPanel }: { inPanel: boolean }) {
  const claims = await currentClaims();
  const read = claims ? await readBilling(claims).catch(() => null) : null;
  const billing = read?.viewer.ok ? read.billing : null;
  if (!claims || !billing) {
    return <CardFailed what={t("plan.what")} className="border-0 p-0" />;
  }
  if (!billing.can_manage) return <Notice tone="info">{t("plan.only_managers")}</Notice>;
  const payer = await payerOf(billing, claims);
  return (
    <>
      {billing.subscription ? <p className="text-text-secondary-dark text-sm">{t("payer.later")}</p> : null}
      {payer.fromFirm ? <p className="text-text-secondary-dark text-sm">{t("payer.from_firm")}</p> : null}
      <PayerForm values={payer.values} inPanel={inPanel} words={payerWords()} />
    </>
  );
}

export function PayerSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      {Array.from({ length: 5 }, (_, index) => (
        <Skeleton key={index} className="h-11 rounded-md" />
      ))}
      <Skeleton className="h-11 w-32 rounded-md" />
    </div>
  );
}
