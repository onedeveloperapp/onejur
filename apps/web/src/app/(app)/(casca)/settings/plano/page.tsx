// Plano e pagamentos (parity ID-051 to ID-055, IA-006): everyone of the firm reads the plan it has now and what it
// gives, and what the firm uses of it now (its seats, the AI's share and the month's runs by task); who manages the
// account also reads the subscription where it stands (waiting for its payment, active, late with the charge to pay,
// cancelled and running to its end), its acts (change of plan and cancelling in its "⋯", undoing a cancellation in
// sight), the charges with their invoices, and who pays, changed in the side panel. The page follows the database: a
// payment or a refusal the provider reports changes it with nobody reloading it.
import {
  DotsThreeIcon,
  GaugeIcon,
  ReceiptIcon,
  SealCheckIcon,
  UserCircleIcon,
  WalletIcon,
} from "@phosphor-icons/react/ssr";
import { formatCep, formatCpfCnpj, formatPhoneBr } from "@onejur/fields";
import type { ReactNode } from "react";
import {
  billingDay,
  billingLastDay,
  billingMoment,
  billingRefusals,
  billingWords as t,
  CANCEL_REASONS,
  money,
  priceIn,
  readBilling,
  type BillingProfile,
  type BillingView,
  type Charge,
  type PlanNow,
  type CouponNow,
  type SubscriptionNow,
  type Usage,
} from "../../../../../domains/escritorio/index.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../../infra/session.ts";
import { ActsMenu, ConfirmButton, type ActsWords, type MenuAct } from "../../../../../ui/acts-menu.tsx";
import { ButtonLink } from "../../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { EmptyState } from "../../../../../ui/empty-state.tsx";
import { Notice } from "../../../../../ui/notice.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import type { Tone } from "../../../../../ui/tone.ts";
import { cancelAction, changePlanAction, undoCancelAction } from "../../assinatura/actions.ts";
import { PayPanel } from "../../assinatura/pay-parts.tsx";
import { limitsOf, pricePer } from "../../assinatura/plan-words.ts";
import { SAVED } from "../saved-ids.ts";
import { SavedNote } from "../saved-note.tsx";

export const metadata = { title: t("plan.title") };

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-text-muted text-sm">{label}</dt>
      <dd className="text-text-primary">{children}</dd>
    </div>
  );
}

function actsWords(working: string): ActsWords {
  return {
    back: t("act.back"),
    confirm: t("sub.undo"),
    save: t("sub.change"),
    working,
    failed: t("error.failed"),
    errors: billingRefusals([
      "no_subscription",
      "past_due",
      "cancel_scheduled",
      "plan_not_for_sale",
      "too_late",
      "reason_invalid",
      "note_invalid",
      "conflict",
      "provider_unavailable",
      "provider_refused",
      "provider_not_found",
    ]),
  };
}

function PlanCard({ plan, manages }: { plan: PlanNow | null; manages: boolean }) {
  if (!plan) {
    return <CardFailed title={t("plan.card")} what={t("plan.what")} />;
  }
  const limits = limitsOf(plan.limits);
  const until = plan.source !== "subscription" && plan.valid_until ? plan.valid_until : null;
  return (
    <Card>
      <CardTitle icon={<SealCheckIcon size={22} aria-hidden />} aside={<Chip>{t(`plan.source.${plan.source}`)}</Chip>}>
        {t("plan.card")}
      </CardTitle>
      <dl className="grid gap-4 sm:grid-cols-2">
        <Fact label={t("plan.name")}>{plan.name}</Fact>
        {limits.map((limit) => (
          <Fact key={limit.label} label={limit.label}>
            {limit.value}
          </Fact>
        ))}
        {until ? <Fact label={t("plan.until")}>{billingDay(until)}</Fact> : null}
      </dl>
      {manages ? null : <p className="text-text-muted text-sm">{t("plan.only_managers")}</p>}
    </Card>
  );
}

function stateOf(sub: SubscriptionNow): { tone: Tone; word: string } {
  if (sub.status === "checkout") return { tone: "warning", word: t("sub.state.checkout") };
  if (sub.suspended) return { tone: "error", word: t("sub.state.suspended") };
  if (sub.status === "past_due") return { tone: "error", word: t("sub.state.past_due") };
  if (sub.cancel_at && sub.plan_end)
    return { tone: "neutral", word: t("sub.state.ending", { date: billingLastDay(sub.plan_end) }) };
  return { tone: "success", word: t("sub.state.active") };
}

/** The acts of the subscription's "⋯": a change to another plan sold in its cycle, and cancelling. */
function subscriptionActs(sub: SubscriptionNow, billing: BillingView): MenuAct[] {
  const acts: MenuAct[] = [];
  if (sub.status === "active" && !sub.cancel_at) {
    const others = (billing.plans ?? []).flatMap((plan) => {
      const cents = priceIn(plan, sub.cycle);
      if (!cents || plan.key === sub.plan_key) return [];
      return [
        {
          value: plan.key,
          label: t("sub.change_option", { plan: plan.name, value: money(cents), per: t(`per.${sub.cycle}`) }),
        },
      ];
    });
    if (others.length > 0 && sub.paid_through) {
      acts.push({
        key: "change",
        label: t("sub.change"),
        title: t("sub.change_title"),
        line: [
          t("sub.change_line", { date: billingDay(sub.paid_through) }),
          sub.coupon ? t("sub.change_coupon", { code: sub.coupon.code }) : null,
        ]
          .filter(Boolean)
          .join(" "),
        choose: { label: t("sub.change_choose"), options: others, value: others[0]!.value },
        confirm: t("sub.change"),
        run: changePlanAction,
      });
    }
  }
  if ((sub.status === "active" && !sub.cancel_at) || sub.status === "past_due") {
    const end = sub.plan_end ? billingLastDay(sub.plan_end) : "";
    acts.push({
      key: "cancel",
      label: t("sub.cancel"),
      title: t("sub.cancel_title"),
      line: t(sub.status === "past_due" ? "sub.cancel_line_past_due" : "sub.cancel_line_active", { date: end }),
      choose: {
        label: t("sub.cancel_reason"),
        options: CANCEL_REASONS.map((reason) => ({ value: reason, label: t(`reason.${reason}`) })),
        value: CANCEL_REASONS[0],
      },
      note: { label: t("sub.cancel_note"), minLength: 0, maxLength: 500 },
      confirm: t("sub.cancel"),
      run: cancelAction,
    });
  }
  return acts;
}

/** The coupon a subscription runs with (D6), by the discounted charges still to come. */
function couponFact(coupon: CouponNow): string {
  const left = coupon.charges_left;
  if (left === null) return t("sub.coupon_all", { code: coupon.code });
  if (left === 0) return t("sub.coupon_none", { code: coupon.code });
  return left === 1
    ? t("sub.coupon_one", { code: coupon.code })
    : t("sub.coupon_many", { code: coupon.code, count: left });
}

function SubscriptionFacts({ sub }: { sub: SubscriptionNow }) {
  return (
    <dl className="grid gap-4 sm:grid-cols-2">
      <Fact label={t("sub.plan")}>{sub.plan_name}</Fact>
      <Fact label={t("sub.value")}>{pricePer(sub.value_cents, sub.cycle)}</Fact>
      {sub.coupon ? (
        <>
          <Fact label={t("sub.coupon")}>{couponFact(sub.coupon)}</Fact>
          <Fact label={t("sub.list")}>{pricePer(sub.coupon.list_cents, sub.cycle)}</Fact>
        </>
      ) : null}
      <Fact label={t("sub.method")}>{t(`method.${sub.method}`)}</Fact>
      {sub.status === "active" && !sub.cancel_at && sub.paid_through ? (
        <Fact label={t("sub.next")}>{billingDay(sub.paid_through)}</Fact>
      ) : null}
      {(sub.cancel_at || sub.status === "past_due") && sub.plan_end ? (
        <Fact label={t("sub.until")}>{billingLastDay(sub.plan_end)}</Fact>
      ) : null}
    </dl>
  );
}

function SubscriptionCard({ billing }: { billing: BillingView }) {
  const sub = billing.subscription ?? null;
  const title = (aside?: ReactNode, acts?: ReactNode) => (
    <CardTitle
      icon={<WalletIcon size={22} aria-hidden />}
      hint={t("sub.hint")}
      aside={
        aside || acts ? (
          <span className="flex items-center gap-1">
            {aside}
            {acts}
          </span>
        ) : undefined
      }
    >
      {t("sub.card")}
    </CardTitle>
  );
  if (!sub) {
    const ended = billing.ended ?? null;
    const onSale = (billing.plans ?? []).length > 0;
    if (ended) {
      return (
        <Card>
          {title(<Chip>{t("sub.state.ended")}</Chip>)}
          <p className="text-text-primary text-sm">{t("sub.ended_line", { date: billingLastDay(ended.ends_at) })}</p>
          {onSale ? (
            <ButtonLink href="/assinatura" variant="outline" className="self-start">
              {t("sub.ended_action")}
            </ButtonLink>
          ) : null}
        </Card>
      );
    }
    return (
      <Card>
        {title()}
        {onSale ? (
          <EmptyState
            icon={<WalletIcon size={32} />}
            title={t("sub.none_title")}
            line={t("sub.none_line")}
            action={
              <ButtonLink href="/assinatura" variant="outline">
                {t("sub.none_action")}
              </ButtonLink>
            }
          />
        ) : (
          <EmptyState
            icon={<WalletIcon size={32} />}
            title={t("sub.no_plans_title")}
            line={t("sub.no_plans_line", { plan: billing.plan?.name ?? t("plan.source.courtesy") })}
          />
        )}
      </Card>
    );
  }
  const state = stateOf(sub);
  const acts = subscriptionActs(sub, billing);
  const menu =
    acts.length > 0 ? (
      <ActsMenu
        label={t("sub.acts")}
        icon={<DotsThreeIcon size={22} aria-hidden />}
        acts={acts}
        words={actsWords(t("act.working"))}
      />
    ) : null;
  return (
    <Card>
      {title(<Chip tone={state.tone}>{state.word}</Chip>, menu)}
      {sub.status === "checkout" ? (
        <div className="bg-warning-tint flex flex-wrap items-center justify-between gap-3 rounded-md px-3.5 py-3">
          <p className="text-text-primary text-sm">
            {sub.checkout_expires_at
              ? t("sub.checkout_line", { moment: billingMoment(sub.checkout_expires_at) })
              : t("sub.state.checkout")}
          </p>
          <ButtonLink href="/assinatura" size="sm">
            {t("sub.checkout_pay")}
          </ButtonLink>
        </div>
      ) : null}
      {sub.suspended ? (
        <Notice tone="warning">{t("sub.suspended_line", { plan: billing.plan?.name ?? "" })}</Notice>
      ) : null}
      {sub.status === "past_due" ? (
        <div className="flex flex-col gap-3">
          <Notice tone="error">
            {t("sub.past_due_line", {
              date: billingDay(billing.open_charge?.due_date ?? sub.paid_through ?? sub.first_due),
              end: sub.plan_end ? billingDay(sub.plan_end) : "",
            })}
          </Notice>
          <PayPanel sub={sub} charge={billing.open_charge ?? null} />
        </div>
      ) : null}
      {sub.cancel_at && sub.status === "active" ? (
        <div className="bg-grey-25 flex flex-wrap items-center justify-between gap-3 rounded-md px-3.5 py-3">
          <p className="text-text-primary text-sm">
            {t("sub.ending_line", { date: sub.plan_end ? billingLastDay(sub.plan_end) : "" })}
          </p>
          <ConfirmButton
            variant="outline"
            act={{
              key: "undo",
              label: t("sub.undo"),
              title: t("sub.undo_title"),
              line: sub.paid_through ? t("sub.undo_line", { date: billingDay(sub.paid_through) }) : undefined,
              confirm: t("sub.undo"),
              run: undoCancelAction,
            }}
            words={actsWords(t("sub.undoing"))}
          />
        </div>
      ) : null}
      <SubscriptionFacts sub={sub} />
    </Card>
  );
}

function invoiceState(charge: Charge): { tone: Tone; word: string } {
  switch (charge.status) {
    case "paid":
      return {
        tone: "success",
        word: charge.paid_on ? t("invoice.paid", { date: billingDay(charge.paid_on) }) : t("invoice.pending"),
      };
    case "overdue":
      return { tone: "error", word: t("invoice.overdue") };
    case "refunded":
      return { tone: "neutral", word: t("invoice.refunded") };
    case "chargeback":
      return { tone: "error", word: t("invoice.chargeback") };
    case "canceled":
      return { tone: "neutral", word: t("invoice.canceled") };
    default:
      return { tone: "info", word: t("invoice.pending") };
  }
}

function InvoicesCard({ invoices, simulated }: { invoices: Charge[]; simulated: boolean }) {
  return (
    <Card>
      <CardTitle icon={<ReceiptIcon size={22} aria-hidden />}>{t("invoices.card")}</CardTitle>
      {invoices.length === 0 ? (
        <EmptyState
          icon={<ReceiptIcon size={32} />}
          title={t("invoices.empty_title")}
          line={t("invoices.empty_line")}
        />
      ) : (
        <ul className="divide-grey-100 flex flex-col divide-y">
          {invoices.map((charge) => {
            const state = invoiceState(charge);
            return (
              <li key={charge.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
                <span className="flex min-w-0 flex-col">
                  <span className="text-text-primary text-base font-semibold">
                    {t("invoices.due", { date: billingDay(charge.due_date) })}
                  </span>
                  <span className="text-text-muted text-sm">
                    {charge.method
                      ? t("invoices.line", { value: money(charge.value_cents), method: t(`method.${charge.method}`) })
                      : money(charge.value_cents)}
                  </span>
                </span>
                <span className="flex items-center gap-3">
                  <Chip tone={state.tone}>{state.word}</Chip>
                  {charge.invoice_url && !simulated && charge.status !== "canceled" ? (
                    <ButtonLink
                      href={charge.invoice_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      variant="text"
                      size="sm"
                    >
                      {t("invoice.open")}
                    </ButtonLink>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

/** A share of a ceiling as a bar: the plan's hue under the first share, warning from it (never red: nothing is at risk). */
function Meter({ share, label }: { share: number; label: string }) {
  const tone = share >= 80 ? "bg-warning" : "bg-primary";
  return (
    <div
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.min(share, 100)}
      aria-label={label}
      className="bg-grey-50 h-2 overflow-hidden rounded-full"
    >
      <div className={`${tone} h-full rounded-full`} style={{ width: `${Math.max(2, Math.min(share, 100))}%` }} />
    </div>
  );
}

/** Where a share stands, said in words beside its bar (never by its colour alone). */
function standing(share: number): string | null {
  return share >= 100 ? t("usage.full") : share >= 80 ? t("usage.near") : null;
}

function UsageCard({ usage }: { usage: Usage | null }) {
  if (!usage) return <CardFailed title={t("usage.card")} what={t("usage.what")} />;
  const used = usage.people + usage.invitations;
  const seatsShare = usage.seats_max ? Math.floor((used * 100) / usage.seats_max) : null;
  return (
    <Card>
      <CardTitle icon={<GaugeIcon size={22} aria-hidden />} hint={t("usage.hint")}>
        {t("usage.card")}
      </CardTitle>
      <div className="grid gap-6 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-text-primary text-sm font-semibold">{t("usage.seats")}</p>
            <p className="text-text-primary text-sm">
              {usage.seats_max
                ? t("usage.seats_value", { used, max: usage.seats_max })
                : t("usage.seats_open", { used })}
            </p>
          </div>
          {seatsShare !== null ? <Meter share={seatsShare} label={t("usage.seats")} /> : null}
          <p className="text-text-muted text-sm">
            {[
              t("usage.seats_detail", { people: usage.people, invitations: usage.invitations }),
              seatsShare !== null ? standing(seatsShare) : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-text-primary text-sm font-semibold">{t("usage.ai")}</p>
            <p className="text-text-primary text-sm">
              {usage.ai_share !== null ? t("usage.ai_value", { share: usage.ai_share }) : t("usage.ai_open")}
            </p>
          </div>
          {usage.ai_share !== null ? <Meter share={usage.ai_share} label={t("usage.ai")} /> : null}
          {usage.ai_share !== null && standing(usage.ai_share) ? (
            <p className="text-text-muted text-sm">{standing(usage.ai_share)}</p>
          ) : null}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-text-primary text-sm font-semibold">{t("usage.tasks")}</p>
        {usage.ai_tasks.length === 0 ? (
          <p className="text-text-muted text-sm">{t("usage.tasks_empty")}</p>
        ) : (
          <ul className="divide-grey-100 flex flex-col divide-y">
            {usage.ai_tasks.map((task) => (
              <li key={task.task} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2">
                <span className="text-text-primary text-sm">{task.name}</span>
                <span className="text-text-muted text-sm">
                  {[
                    task.runs === 1 ? t("usage.task_runs_one") : t("usage.task_runs", { runs: task.runs }),
                    task.failed > 0 ? t("usage.task_failed", { failed: task.failed }) : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

function PayerCard({ profile }: { profile: BillingProfile }) {
  return (
    <Card>
      <CardTitle
        icon={<UserCircleIcon size={22} aria-hidden />}
        hint={t("payer.hint")}
        aside={
          <ButtonLink href="/settings/plano/dados" variant="outline" size="sm">
            {t("payer.change")}
          </ButtonLink>
        }
      >
        {t("payer.card")}
      </CardTitle>
      <SavedNote id={SAVED.payer} text={t("payer.saved")} />
      <dl className="grid gap-4 sm:grid-cols-2">
        <Fact label={t("payer.name")}>{profile.name}</Fact>
        <Fact label={t("payer.document")}>{formatCpfCnpj(profile.document)}</Fact>
        <Fact label={t("payer.email")}>{profile.email}</Fact>
        {profile.postal_code ? (
          <Fact label={t("payer.postal_code")}>
            {formatCep(profile.postal_code)}
            {profile.address_number ? `, ${profile.address_number}` : null}
          </Fact>
        ) : null}
        {profile.phone ? <Fact label={t("payer.phone")}>{formatPhoneBr(profile.phone)}</Fact> : null}
      </dl>
    </Card>
  );
}

export default async function PlanPage() {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readBilling(claims).catch(() => null);
  const billing = read?.viewer.ok ? read.billing : null;
  const header = <PageHeader title={t("plan.title")} hint={t("plan.hint")} />;
  if (!billing) {
    return (
      <>
        {header}
        <CardFailed title={t("plan.card")} what={t("plan.what")} />
      </>
    );
  }
  const manages = billing.can_manage;
  const invoices = billing.invoices ?? [];
  const sub = billing.subscription ?? null;
  return (
    <>
      {header}
      <PlanCard plan={billing.plan} manages={manages} />
      <UsageCard usage={read?.usage ?? null} />
      {manages ? <SubscriptionCard billing={billing} /> : null}
      {manages && (sub || invoices.length > 0) ? (
        <InvoicesCard invoices={invoices} simulated={sub?.provider === "fake"} />
      ) : null}
      {manages && billing.profile ? <PayerCard profile={billing.profile} /> : null}
      <LiveTopics topics={["cobranca"]} />
    </>
  );
}
