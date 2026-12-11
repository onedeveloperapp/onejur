// How to pay the charge open now (parity ID-049, ID-053), on /assinatura while the purchase waits and on "Plano e
// pagamentos" while a charge is late: the Pix code read from the provider (its image and the text to copy), or the
// provider's secure page for the card, and the provider's invoice. With the provider in memory the invoice points
// nowhere, so it is not offered, and the person plays the payment instead.
import Image from "next/image";
import {
  billingDay,
  billingMoment,
  billingRefusals,
  billingSimulated,
  billingWords as t,
  money,
  readPixCode,
  type Charge,
  type SubscriptionNow,
} from "../../../../domains/escritorio/index.ts";
import { ButtonLink } from "../../../../ui/button.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { CopyCode, Simulate } from "./pay-client.tsx";

function simulateWords() {
  return {
    line: t("pay.simulated"),
    pay: t("pay.simulate_pay"),
    overdue: t("pay.simulate_overdue"),
    working: t("pay.simulating"),
    done: t("pay.simulated_done"),
    failed: t("error.failed"),
    errors: billingRefusals(["no_open_charge", "no_subscription"]),
  };
}

export async function PayPanel({ sub, charge }: { sub: SubscriptionNow; charge: Charge | null }) {
  const simulated = billingSimulated(sub.provider);
  const invoice = !simulated && charge?.invoice_url ? charge.invoice_url : null;
  if (!charge) {
    return (
      <div className="flex flex-col gap-3">
        <Notice tone="info">{t("pay.no_charge")}</Notice>
        {simulated ? <Simulate words={simulateWords()} /> : null}
      </div>
    );
  }
  const value = money(charge.value_cents);
  const pix =
    sub.method === "pix" && charge.provider_charge_id
      ? await readPixCode(sub.provider, charge.provider_charge_id).catch(() => null)
      : null;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-text-muted text-sm">{t("pay.due", { date: billingDay(charge.due_date) })}</p>
      {sub.method === "pix" ? (
        pix ? (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <Image
              src={`data:image/png;base64,${pix.image}`}
              alt={t("pay.pix_image", { value })}
              width={192}
              height={192}
              unoptimized
              className="border-grey-100 shrink-0 rounded-md border [image-rendering:pixelated]"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <p className="text-text-primary text-sm">{t("pay.pix_line")}</p>
              <CopyCode code={pix.copyPaste} words={{ copy: t("pay.copy"), copied: t("pay.copied") }} />
              {pix.expiresAt ? (
                <p className="text-text-muted text-sm">
                  {t("pay.pix_expires", { moment: billingMoment(pix.expiresAt) })}
                </p>
              ) : null}
            </div>
          </div>
        ) : simulated ? null : (
          <Notice tone="warning">{t("pay.pix_missing")}</Notice>
        )
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-text-primary text-sm">{t("pay.card_line")}</p>
          {invoice ? (
            <ButtonLink href={invoice} target="_blank" rel="noopener noreferrer" className="self-start">
              {t("pay.card_pay")}
            </ButtonLink>
          ) : null}
        </div>
      )}
      {invoice && sub.method === "pix" ? (
        <ButtonLink
          href={invoice}
          target="_blank"
          rel="noopener noreferrer"
          variant="text"
          size="sm"
          className="-ml-2 self-start"
        >
          {t("pay.invoice")}
        </ButtonLink>
      ) : null}
      <Notice tone="info">{t(sub.status === "past_due" ? "pay.waiting_late" : "pay.waiting")}</Notice>
      {simulated ? <Simulate words={simulateWords()} /> : null}
    </div>
  );
}
