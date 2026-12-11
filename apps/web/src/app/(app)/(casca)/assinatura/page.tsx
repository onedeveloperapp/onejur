// Assinatura (parity ID-049, ID-053): a page of its own, outside the settings, where who manages the firm buys a plan.
// It shows one of four things: that only a manager buys; that the firm already subscribes (with the way to "Plano e
// pagamentos"); the purchase that waits for its payment, with how to pay and the way to give it up; or the choice of
// plan, period, way to pay and who pays. With no plan on sale it says so, and the firm stays on its courtesy. The page
// follows the database: a payment the provider confirms turns it into the plan, with nobody reloading it.
import { CreditCardIcon, ReceiptIcon, SealCheckIcon } from "@phosphor-icons/react/ssr";
import {
  billingMoment,
  billingRefusals,
  billingWords as t,
  money,
  priceIn,
  readBilling,
  type BillingView,
  type SubscriptionNow,
} from "../../../../domains/escritorio/index.ts";
import { readFirmProfile } from "../../../../domains/identidade/index.ts";
import { LiveTopics } from "../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../infra/session.ts";
import { ConfirmButton } from "../../../../ui/acts-menu.tsx";
import { ButtonLink } from "../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { abandonAction } from "./actions.ts";
import { CheckoutForm, type CheckoutPlan, type CheckoutWords, type PayerValues } from "./checkout-form.tsx";
import { PayPanel } from "./pay-parts.tsx";
import { couponSpan, limitsOf, pricePer } from "./plan-words.ts";

export const metadata = { title: t("checkout.title") };

const PAYER_CODES = [
  "name_invalid",
  "document_invalid",
  "email_invalid",
  "postal_code_invalid",
  "number_invalid",
  "phone_invalid",
  "profile_missing",
  "plan_not_for_sale",
  "cycle_not_offered",
  "already_subscribed",
  "checkout_open",
  "conflict",
  "coupon_not_found",
  "coupon_expired",
  "coupon_used_up",
  "coupon_no_plan",
  "coupon_not_for_plan",
  "provider_unavailable",
  "provider_refused",
  "provider_not_found",
] as const;

function checkoutWords(): CheckoutWords {
  return {
    planLegend: t("checkout.plan_legend"),
    cycleLegend: t("checkout.cycle_legend"),
    cycle: { monthly: t("checkout.cycle.monthly"), yearly: t("checkout.cycle.yearly") },
    notInCycle: {
      monthly: t("checkout.not_in_cycle", { per: t("per.monthly") }),
      yearly: t("checkout.not_in_cycle", { per: t("per.yearly") }),
    },
    current: t("checkout.current"),
    methodLegend: t("checkout.method_legend"),
    method: { pix: t("method.pix"), credit_card: t("method.credit_card") },
    methodLine: { pix: t("checkout.method.pix_line"), credit_card: t("checkout.method.credit_card_line") },
    payerLegend: t("checkout.payer_legend"),
    payerLine: t("checkout.payer_line"),
    fields: {
      name: t("payer.name"),
      document: t("payer.document"),
      email: t("payer.email"),
      postalCode: t("payer.postal_code"),
      addressNumber: t("payer.address_number"),
      phone: t("payer.phone"),
    },
    documentInvalid: t("error.document_invalid"),
    coupon: {
      label: t("checkout.coupon"),
      apply: t("checkout.coupon_apply"),
      applying: t("checkout.coupon_applying"),
      remove: t("checkout.coupon_remove"),
      notHere: t("coupon.not_here"),
      then: t("coupon.then", { price: "{price}" }),
    },
    go: t("checkout.go"),
    going: t("checkout.going"),
    failed: t("error.failed"),
    errors: { ...billingRefusals(PAYER_CODES), choose_plan: t("checkout.choose_plan") },
  };
}

function plansOf(billing: BillingView): CheckoutPlan[] {
  return (billing.plans ?? []).map((plan) => {
    const monthly = priceIn(plan, "monthly");
    const yearly = priceIn(plan, "yearly");
    return {
      key: plan.key,
      name: plan.name,
      price: {
        monthly: monthly ? pricePer(monthly, "monthly") : null,
        yearly: yearly ? pricePer(yearly, "yearly") : null,
      },
      lines: limitsOf(plan.limits).map((limit) => limit.line),
      current: billing.plan?.key === plan.key,
    };
  });
}

/** Who pays, from the last billing profile, else from what the firm already gave OneJur. */
async function payerOf(billing: BillingView, claims: NonNullable<Awaited<ReturnType<typeof currentClaims>>>) {
  const profile = billing.profile;
  if (profile) {
    return {
      name: profile.name,
      document: profile.document,
      email: profile.email,
      postalCode: profile.postal_code ?? "",
      addressNumber: profile.address_number ?? "",
      phone: profile.phone ?? "",
    } satisfies PayerValues;
  }
  const firm = await readFirmProfile(claims)
    .then((read) => read.firm)
    .catch(() => null);
  return {
    name: firm?.name ?? "",
    document: firm?.cnpj ?? "",
    email: firm?.email ?? (typeof claims.email === "string" ? claims.email : ""),
    postalCode: firm?.postal_code ?? "",
    addressNumber: firm?.number ?? "",
    phone: firm?.phone ?? "",
  } satisfies PayerValues;
}

function Waiting({ sub, billing }: { sub: SubscriptionNow; billing: BillingView }) {
  return (
    <Card>
      <CardTitle
        icon={sub.method === "pix" ? <ReceiptIcon size={22} aria-hidden /> : <CreditCardIcon size={22} aria-hidden />}
        aside={<Chip tone="warning">{t("sub.state.checkout")}</Chip>}
      >
        {t("pay.card")}
      </CardTitle>
      <p className="text-text-primary text-base font-semibold">
        {t("pay.summary", {
          plan: sub.plan_name,
          value: money(sub.value_cents),
          per: t(`per.${sub.cycle}`),
        })}
      </p>
      {sub.coupon ? (
        <p className="text-text-secondary-dark -mt-2 text-sm">
          {sub.coupon.charges_left === null
            ? t("pay.coupon", { code: sub.coupon.code, span: couponSpan(null) })
            : t("pay.coupon_then", {
                code: sub.coupon.code,
                span: couponSpan(sub.coupon.charges_left),
                price: pricePer(sub.coupon.list_cents, sub.cycle),
              })}
        </p>
      ) : null}
      <PayPanel sub={sub} charge={billing.open_charge ?? null} />
      <div className="border-grey-100 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        {sub.checkout_expires_at ? (
          <p className="text-text-muted text-sm">
            {t("sub.checkout_line", { moment: billingMoment(sub.checkout_expires_at) })}
          </p>
        ) : null}
        <ConfirmButton
          variant="text"
          act={{
            key: "abandon",
            label: t("pay.abandon"),
            title: t("pay.abandon_title"),
            line: t("pay.abandon_line"),
            confirm: t("pay.abandon"),
            run: abandonAction,
          }}
          words={{
            back: t("act.back"),
            confirm: t("pay.abandon"),
            save: t("pay.abandon"),
            working: t("pay.abandoning"),
            failed: t("error.failed"),
            errors: billingRefusals(["not_checkout", "no_subscription", "provider_unavailable", "provider_refused"]),
          }}
        />
      </div>
    </Card>
  );
}

export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ plano?: string }> }) {
  const chosen = (await searchParams).plano ?? null;
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readBilling(claims).catch(() => null);
  const billing = read?.viewer.ok ? read.billing : null;
  const header = <PageHeader title={t("checkout.title")} hint={t("checkout.hint")} />;
  if (!billing) {
    return (
      <>
        {header}
        <CardFailed title={t("pay.card")} what={t("checkout.what")} />
      </>
    );
  }
  const live = <LiveTopics topics={["cobranca"]} />;
  if (!billing.can_manage) {
    return (
      <>
        {header}
        <Card>
          <EmptyState
            icon={<SealCheckIcon size={32} />}
            title={t("checkout.only_managers_title")}
            line={t("checkout.only_managers_line")}
          />
        </Card>
      </>
    );
  }
  const sub = billing.subscription ?? null;
  if (sub && sub.status !== "checkout") {
    return (
      <>
        {header}
        <Card>
          <EmptyState
            icon={<SealCheckIcon size={32} />}
            title={t("checkout.subscribed_title", { plan: sub.plan_name })}
            line={t("checkout.subscribed_line")}
            action={
              <ButtonLink href="/settings/plano" variant="outline">
                {t("checkout.subscribed_action")}
              </ButtonLink>
            }
          />
        </Card>
        {live}
      </>
    );
  }
  if (sub) {
    return (
      <>
        {header}
        <Waiting sub={sub} billing={billing} />
        {live}
      </>
    );
  }
  const plans = plansOf(billing);
  if (plans.length === 0) {
    return (
      <>
        {header}
        <Card>
          <EmptyState
            icon={<SealCheckIcon size={32} />}
            title={t("sub.no_plans_title")}
            line={t("sub.no_plans_line", { plan: billing.plan?.name ?? t("plan.source.courtesy") })}
          />
        </Card>
        {live}
      </>
    );
  }
  return (
    <>
      {header}
      <Card>
        <CheckoutForm plans={plans} chosen={chosen} payer={await payerOf(billing, claims)} words={checkoutWords()} />
      </Card>
      {live}
    </>
  );
}
