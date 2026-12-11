// Cobrança, the operator's console of the plans (parity ID-047, ID-056): every plan with its prices in reais by
// cycle, whether it is on sale, its limits, how many firms have it and how many pay for it, and the form that writes a
// plan, new or the one chosen in the list (?plano=). Nothing of a plan is seeded but the floor (rule 4, D7): the
// operator writes the plans the firms buy. Courtesies are given in each firm's dossier. Under the plans, the coupons
// (D6): what each takes off, for how many charges, on which plans, how many times it was used and until when, and the
// form that writes one (?cupom=).
import { ReceiptIcon, TagIcon, TicketIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  operatorRefusals,
  operatorWords as t,
  readBillingPlans,
  type BillingCoupon,
  type BillingPlan,
} from "../../../../domains/operador/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { CouponForm, type CouponFormWords, type CouponValues } from "./coupon-form.tsx";
import { PlanForm, type PlanFormWords, type PlanValues } from "./plan-form.tsx";
import { LOCALE } from "@onejur/content";

export const metadata = { title: t("billing.title") };

const MONEY = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "BRL" });
const reais = (cents: number) => MONEY.format(cents / 100);
/** Cents as the form takes them back: "499,00". */
const typed = (cents: number | null) => (cents ? (cents / 100).toFixed(2).replace(".", ",") : "");

function formWords(): PlanFormWords {
  return {
    key: t("billing.key"),
    keyHint: t("billing.key_hint"),
    name: t("billing.name"),
    monthly: t("billing.monthly_field"),
    yearly: t("billing.yearly_field"),
    priceHint: t("billing.price_hint"),
    seats: t("billing.seats_field"),
    position: t("billing.position_field"),
    onSale: t("billing.on_sale_field"),
    save: t("billing.save"),
    saving: t("billing.saving"),
    saved: {
      created: t("billing.saved.created"),
      saved: t("billing.saved.saved"),
      unchanged: t("billing.saved.unchanged"),
    },
    failed: t("error.failed"),
    errors: operatorRefusals(["name_invalid", "price_invalid", "price_missing", "limits_invalid"]),
  };
}

function valuesOf(plan: BillingPlan | null, next: number): PlanValues {
  if (!plan) {
    return {
      key: "",
      name: "",
      monthly: "",
      yearly: "",
      seats: "10",
      position: String(next),
      onSale: false,
      kept: "{}",
    };
  }
  const { assentos_max: seats, ...kept } = plan.limits;
  return {
    key: plan.key,
    name: plan.name,
    monthly: typed(plan.monthly_cents),
    yearly: typed(plan.yearly_cents),
    seats: typeof seats === "number" ? String(seats) : "0",
    position: String(plan.position),
    onSale: plan.on_sale,
    kept: JSON.stringify(kept),
  };
}

function couponWords(): CouponFormWords {
  return {
    code: t("coupons.code"),
    codeHint: t("coupons.code_hint"),
    kind: t("coupons.kind"),
    kindPercent: t("coupons.kind_percent"),
    kindAmount: t("coupons.kind_amount"),
    value: t("coupons.value"),
    valueHint: t("coupons.value_hint"),
    plans: t("coupons.plans"),
    plansHint: t("coupons.plans_hint"),
    charges: t("coupons.charges"),
    chargesHint: t("coupons.charges_hint"),
    maxUses: t("coupons.max_uses"),
    maxUsesHint: t("coupons.max_uses_hint"),
    until: t("coupons.valid_until"),
    active: t("coupons.active_field"),
    note: t("coupons.note"),
    noteHint: t("coupons.note_hint"),
    save: t("coupons.save"),
    saving: t("coupons.saving"),
    saved: {
      created: t("coupons.saved.created"),
      saved: t("coupons.saved.saved"),
      unchanged: t("coupons.saved.unchanged"),
    },
    failed: t("error.failed"),
    errors: {
      ...operatorRefusals([
        "code_invalid",
        "discount_invalid",
        "plans_invalid",
        "charges_invalid",
        "uses_invalid",
        "note_invalid",
      ]),
      until_invalid: t("coupons.until_invalid"),
    },
  };
}

/** A moment as the day it falls on in Brasília, as a date field takes it: "2027-01-31". */
const DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" });
const SHOWN_DAY = new Intl.DateTimeFormat(LOCALE, { timeZone: "America/Sao_Paulo", dateStyle: "short" });

function couponValuesOf(coupon: BillingCoupon | null): CouponValues {
  if (!coupon) {
    return {
      code: "",
      kind: "percent",
      value: "",
      plans: [],
      charges: "",
      maxUses: "",
      until: "",
      active: true,
      note: "",
    };
  }
  return {
    code: coupon.code,
    kind: coupon.percent ? "percent" : "amount",
    value: coupon.percent ? String(coupon.percent) : typed(coupon.amount_cents),
    plans: coupon.plans ?? [],
    charges: coupon.charges ? String(coupon.charges) : "",
    maxUses: coupon.max_uses ? String(coupon.max_uses) : "",
    until: coupon.valid_until ? DAY.format(new Date(coupon.valid_until)) : "",
    active: coupon.active,
    note: coupon.note,
  };
}

function CouponRow({
  coupon,
  chosen,
  names,
}: {
  coupon: BillingCoupon;
  chosen: boolean;
  names: ReadonlyMap<string, string>;
}) {
  const discount = coupon.percent
    ? t("coupons.percent", { percent: coupon.percent })
    : t("coupons.amount", { value: reais(coupon.amount_cents ?? 0) });
  const span =
    coupon.charges === null
      ? t("coupons.span_all")
      : coupon.charges === 1
        ? t("coupons.span_one")
        : t("coupons.span_many", { count: coupon.charges });
  const ended = coupon.valid_until !== null && new Date(coupon.valid_until) <= new Date();
  const plans = coupon.plans ? coupon.plans.map((key) => names.get(key) ?? key).join(", ") : t("coupons.all_plans");
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-text-primary font-mono text-base font-semibold">{coupon.code}</span>
        <span className="text-text-secondary-dark text-sm">{`${discount} ${span}`}</span>
        <span className="text-text-muted text-xs">
          {[
            plans,
            coupon.max_uses
              ? t("coupons.uses_of", { uses: coupon.uses, max: coupon.max_uses })
              : coupon.uses === 1
                ? t("coupons.uses_one")
                : t("coupons.uses", { uses: coupon.uses }),
            coupon.valid_until ? t("coupons.until", { day: SHOWN_DAY.format(new Date(coupon.valid_until)) }) : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </span>
      <span className="flex items-center gap-2">
        <Chip tone={coupon.active && !ended ? "success" : "neutral"}>
          {!coupon.active ? t("coupons.inactive") : ended ? t("coupons.ended") : t("coupons.active")}
        </Chip>
        {chosen ? null : (
          <Link
            href={`/admin/cobranca?cupom=${encodeURIComponent(coupon.code)}`}
            className="text-primary hover:text-primary-strong text-sm font-semibold"
          >
            {t("coupons.edit")}
          </Link>
        )}
      </span>
    </li>
  );
}

function PlanRow({ plan, chosen }: { plan: BillingPlan; chosen: boolean }) {
  const prices = [
    plan.monthly_cents ? t("billing.monthly", { value: reais(plan.monthly_cents) }) : null,
    plan.yearly_cents ? t("billing.yearly", { value: reais(plan.yearly_cents) }) : null,
  ].filter(Boolean);
  const seats = plan.limits.assentos_max;
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-text-primary flex flex-wrap items-center gap-2 text-base font-semibold">
          {plan.name}
          <span className="text-text-muted text-xs font-normal">{plan.key}</span>
        </span>
        <span className="text-text-secondary-dark text-sm">
          {[
            prices.length > 0 ? prices.join(" · ") : t("billing.no_price"),
            typeof seats === "number"
              ? seats === 1
                ? t("billing.seats_one")
                : t("billing.seats", { count: seats })
              : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
        <span className="text-text-muted text-xs">
          {[
            plan.firms === 1 ? t("billing.firms_one") : t("billing.firms", { count: plan.firms }),
            plan.subscriptions === 1
              ? t("billing.subscriptions_one")
              : t("billing.subscriptions", { count: plan.subscriptions }),
          ].join(" · ")}
        </span>
      </span>
      <span className="flex items-center gap-2">
        {plan.floor ? <Chip>{t("billing.floor")}</Chip> : null}
        <Chip tone={plan.on_sale ? "success" : "neutral"}>
          {plan.on_sale ? t("billing.on_sale") : t("billing.not_on_sale")}
        </Chip>
        {chosen ? null : (
          <Link
            href={`/admin/cobranca?plano=${plan.key}`}
            className="text-primary hover:text-primary-strong text-sm font-semibold"
          >
            {t("billing.edit")}
          </Link>
        )}
      </span>
    </li>
  );
}

export default async function BillingConsole({
  searchParams,
}: {
  searchParams: Promise<{ plano?: string; cupom?: string }>;
}) {
  const asked = await searchParams;
  const chosenKey = asked.plano ?? null;
  const chosenCode = asked.cupom?.toUpperCase() ?? null;
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readBillingPlans(claims).catch(() => null);
  const header = <PageHeader title={t("billing.title")} hint={t("billing.hint")} />;
  if (!read) {
    return (
      <>
        {header}
        <CardFailed title={t("billing.plans")} what={t("billing.plans_what")} />
      </>
    );
  }
  const plans = read.plans;
  const chosen = plans.find((plan) => plan.key === chosenKey) ?? null;
  const next = plans.reduce((most, plan) => Math.max(most, plan.position), 0) + 1;
  const coupons = read.coupons;
  const chosenCoupon = coupons.find((coupon) => coupon.code === chosenCode) ?? null;
  const names = new Map(plans.map((plan) => [plan.key, plan.name]));
  /** The plans a coupon may name: those with a price, and any the chosen coupon already names. */
  const priced = plans.filter(
    (plan) => plan.monthly_cents || plan.yearly_cents || chosenCoupon?.plans?.includes(plan.key),
  );
  return (
    <>
      {header}
      <Card>
        <CardTitle icon={<TagIcon size={22} aria-hidden />}>{t("billing.plans")}</CardTitle>
        {plans.length === 0 ? (
          <EmptyState icon={<ReceiptIcon size={32} />} title={t("billing.plans")} />
        ) : (
          <ul className="divide-grey-100 flex flex-col divide-y">
            {plans.map((plan) => (
              <PlanRow key={plan.key} plan={plan} chosen={plan.key === chosen?.key} />
            ))}
          </ul>
        )}
      </Card>
      <Card>
        <CardTitle
          icon={<ReceiptIcon size={22} aria-hidden />}
          aside={
            chosen ? (
              <Link href="/admin/cobranca" className="text-primary hover:text-primary-strong text-sm font-semibold">
                {t("billing.cancel_edit")}
              </Link>
            ) : undefined
          }
        >
          {chosen ? t("billing.form_edit", { name: chosen.name }) : t("billing.form_new")}
        </CardTitle>
        <p className="text-text-secondary-dark text-sm">
          {chosen ? t("billing.form_edit_line") : t("billing.form_new_line")}
        </p>
        <PlanForm
          key={chosen?.key ?? "novo"}
          values={valuesOf(chosen, next)}
          editing={Boolean(chosen)}
          words={formWords()}
        />
      </Card>
      <Card>
        <CardTitle icon={<TicketIcon size={22} aria-hidden />} hint={t("coupons.hint")}>
          {t("coupons.title")}
        </CardTitle>
        {coupons.length === 0 ? (
          <EmptyState icon={<TicketIcon size={32} />} title={t("coupons.empty_title")} line={t("coupons.empty_line")} />
        ) : (
          <ul className="divide-grey-100 flex flex-col divide-y">
            {coupons.map((coupon) => (
              <CouponRow key={coupon.code} coupon={coupon} chosen={coupon.code === chosenCoupon?.code} names={names} />
            ))}
          </ul>
        )}
      </Card>
      <Card id="cupom">
        <CardTitle
          icon={<TicketIcon size={22} aria-hidden />}
          aside={
            chosenCoupon ? (
              <Link
                href="/admin/cobranca#cupom"
                className="text-primary hover:text-primary-strong text-sm font-semibold"
              >
                {t("coupons.cancel_edit")}
              </Link>
            ) : undefined
          }
        >
          {chosenCoupon ? t("coupons.form_edit", { code: chosenCoupon.code }) : t("coupons.form_new")}
        </CardTitle>
        <p className="text-text-secondary-dark text-sm">
          {chosenCoupon ? t("coupons.form_edit_line") : t("coupons.form_new_line")}
        </p>
        <CouponForm
          key={chosenCoupon?.code ?? "novo"}
          values={couponValuesOf(chosenCoupon)}
          editing={Boolean(chosenCoupon)}
          plans={priced.map((plan) => ({ key: plan.key, name: plan.name }))}
          words={couponWords()}
        />
      </Card>
    </>
  );
}
