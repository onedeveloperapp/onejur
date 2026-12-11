// Cobrança, the operator's console of the plans (parity ID-047, ID-056): every plan with its prices in reais by
// cycle, whether it is on sale, its limits, how many firms have it and how many pay for it, and the form that writes a
// plan, new or the one chosen in the list (?plano=). Nothing of a plan is seeded but the floor (rule 4, D7): the
// operator writes the plans the firms buy. Courtesies are given in each firm's dossier.
import { ReceiptIcon, TagIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  operatorRefusals,
  operatorWords as t,
  readBillingPlans,
  type BillingPlan,
} from "../../../../domains/operador/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { PlanForm, type PlanFormWords, type PlanValues } from "./plan-form.tsx";

export const metadata = { title: t("billing.title") };

const MONEY = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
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
            typeof seats === "number" ? t("billing.seats", { count: seats }) : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
        <span className="text-text-muted text-xs">
          {t("billing.counts", { firms: plan.firms, subscriptions: plan.subscriptions })}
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
            className="text-primary hover:text-primary-dark text-sm font-semibold"
          >
            {t("billing.edit")}
          </Link>
        )}
      </span>
    </li>
  );
}

export default async function BillingConsole({ searchParams }: { searchParams: Promise<{ plano?: string }> }) {
  const chosenKey = (await searchParams).plano ?? null;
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
              <Link href="/admin/cobranca" className="text-primary hover:text-primary-dark text-sm font-semibold">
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
    </>
  );
}
