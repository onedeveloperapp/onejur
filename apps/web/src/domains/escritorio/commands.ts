// The commands of the firm's own subscription (parity ID-049 to ID-053), for who manages the firm (the database asks
// again). Each that touches the provider reads first, calls the provider outside any transaction, then keeps what it
// answered: nothing changes in the product before the provider took it.
import {
  packReference,
  readEvent,
  type BillingEvent,
  type BillingProvider,
  type SubscriptionStart,
} from "@onejur/billing";
import { z } from "zod";
import { action, stepsAction } from "../../infra/action.ts";
import { billing, fakeBilling, providerFor } from "../../infra/billing.ts";
import { asServer, DatabaseRefusal } from "../../infra/db.ts";
import { message } from "../../infra/messages.ts";
import { requestOrigin } from "../../infra/session.ts";
import type { BillingView, CouponCheck, SubscriptionNow } from "./queries.ts";
import { CANCEL_REASONS, CYCLES, lastChargeDay, METHODS, priceIn, providerRefusal, todayInBrasilia } from "./rules.ts";

const digits = (value: string) => value.replace(/\D/gu, "");

/** Who pays: the firm's name, CPF or CNPJ, e-mail, and optionally the postal code, the number and a mobile. */
export const saveBillingProfile = action(
  z.object({
    name: z.string().trim().min(2).max(120),
    document: z
      .string()
      .transform(digits)
      .pipe(z.string().regex(/^(\d{11}|\d{14})$/u)),
    email: z.email().max(254),
    postalCode: z
      .string()
      .transform(digits)
      .pipe(z.string().regex(/^(\d{8})?$/u))
      .optional(),
    addressNumber: z.string().trim().max(20).optional(),
    phone: z
      .string()
      .transform(digits)
      .pipe(z.string().regex(/^(\d{10,11})?$/u))
      .optional(),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ outcome: string }[]>`
      select api.save_billing_profile(${input.name}, ${input.document}, ${input.email}, ${input.postalCode || null},
                                      ${input.addressNumber || null}, ${input.phone || null}) as outcome`;
    return { changed: row?.outcome === "saved" };
  },
);

/** The view of the firm's subscription, read inside a command's own transaction. */
async function view(run: Parameters<Parameters<typeof stepsAction>[1]>[1]["run"]): Promise<BillingView> {
  const found = await run(async (tx) => {
    const [row] = await tx<{ view: BillingView | null }[]>`select api.billing_view() as view`;
    return row?.view ?? null;
  });
  if (!found?.can_manage) throw new DatabaseRefusal("not_allowed");
  return found;
}

function live(found: BillingView): SubscriptionNow {
  if (!found.subscription) throw new DatabaseRefusal("no_subscription");
  return found.subscription;
}

const cycleWord = (cycle: string) => message(`escritorio.cycle.${cycle}`) ?? cycle;
const description = (plan: string, cycle: string) =>
  message("escritorio.invoice_description", { plan, cycle: cycleWord(cycle) }) ?? plan;

interface Begun {
  subscription_id: string;
  reused: boolean;
  provider_subscription_id: string | null;
  customer_id: string | null;
  payer: {
    name: string;
    document: string;
    email: string;
    postal_code: string | null;
    address_number: string | null;
    phone: string | null;
  };
  plan_key: string;
  plan_name: string;
  cycle: SubscriptionStart["cycle"];
  method: SubscriptionStart["method"];
  value_cents: number;
  first_due: string;
}

/**
 * Buys a plan (parity ID-049): the subscription kept first, the provider's customer and subscription made (or found,
 * when a first try lost its answer), then their ids and the first charge kept. The person pays on the next screen.
 */
export const startCheckout = stepsAction(
  z.object({
    plan: z.string().regex(/^[a-z][a-z0-9_]{1,30}$/u),
    cycle: z.enum(CYCLES),
    method: z.enum(METHODS),
    coupon: z.string().trim().max(40).optional(),
  }),
  async (input, { run }) => {
    const provider = billing();
    const begun = await run(async (tx, viewer) => {
      const [row] = await tx<{ begun: Begun }[]>`
        select api.checkout_begin(${input.plan}, ${input.cycle}, ${input.method}, ${provider.name},
                                  ${input.coupon || null}) as begun`;
      return { begun: row!.begun, firm: viewer.org_id! };
    });
    const { firm } = begun;
    const made = begun.begun;
    if (made.provider_subscription_id) return { subscription: made.subscription_id };

    let customerId = made.customer_id;
    if (!customerId) {
      const customer = await provider.ensureCustomer({
        firmId: firm,
        ...made.payer,
        postalCode: made.payer.postal_code,
        addressNumber: made.payer.address_number,
      });
      if (!customer.ok) throw new DatabaseRefusal(providerRefusal(customer.code));
      customerId = customer.customerId;
    }
    const origin = await requestOrigin();
    const started = await provider.startSubscription({
      customerId,
      valueCents: made.value_cents,
      cycle: made.cycle,
      method: made.method,
      firstDue: made.first_due,
      description: description(made.plan_name, made.cycle),
      reference: packReference({ firmId: firm, planKey: made.plan_key }),
      returnUrl: origin?.startsWith("https://") ? `${origin}/assinatura` : null,
    });
    if (!started.ok) throw new DatabaseRefusal(providerRefusal(started.code));
    await run(async (tx) => {
      await tx`select api.checkout_started(${made.subscription_id}, ${customerId}, ${started.subscriptionId},
                                           ${started.charge ? tx.json(started.charge as never) : null}::jsonb)`;
    });
    return { subscription: made.subscription_id };
  },
);

/**
 * Tries a coupon before buying (D6; parity ID-049): what it takes off and each plan's price with it. Nothing is kept;
 * the checkout takes the coupon again, held, when it begins.
 */
export const checkCoupon = action(z.object({ code: z.string().trim().min(1).max(40) }), async (input, { tx }) => {
  const [row] = await tx<{ coupon: CouponCheck }[]>`select api.coupon_check(${input.code}) as coupon`;
  return row!.coupon;
});

/** Gives up a checkout nobody paid (parity ID-053): ended at the provider, then here. */
export const abandonCheckout = stepsAction(z.object({}), async (_input, { run }) => {
  const sub = live(await view(run));
  if (sub.status !== "checkout") throw new DatabaseRefusal("not_checkout");
  if (sub.provider_subscription_id) {
    const ended = await providerFor(sub.provider).cancel(sub.provider_subscription_id);
    if (!ended.ok) throw new DatabaseRefusal(providerRefusal(ended.code));
  }
  await run(async (tx) => {
    await tx`select api.checkout_abandon(${sub.id})`;
  });
  return null;
});

/**
 * Cancels (parity ID-052): an active subscription stops renewing at the provider and keeps its plan to the end of the
 * paid time; one past due ends now, there and here.
 */
export const cancelSubscription = stepsAction(
  z.object({ reason: z.enum(CANCEL_REASONS), note: z.string().trim().max(500).optional() }),
  async (input, { run }) => {
    const sub = live(await view(run));
    if (sub.status === "checkout") throw new DatabaseRefusal("no_subscription");
    if (sub.cancel_at) return { outcome: "unchanged" };
    const provider: BillingProvider = providerFor(sub.provider);
    if (sub.provider_subscription_id) {
      const done =
        sub.status === "active" && sub.paid_through
          ? await provider.endOn(sub.provider_subscription_id, lastChargeDay(sub.paid_through))
          : await provider.cancel(sub.provider_subscription_id);
      if (!done.ok) throw new DatabaseRefusal(providerRefusal(done.code));
    }
    const outcome = await run(async (tx) => {
      const [row] = await tx<{ outcome: string }[]>`
        select api.cancel_subscription(${input.reason}, ${input.note || null}) as outcome`;
      return row?.outcome ?? "unchanged";
    });
    return { outcome };
  },
);

/** Undoes the cancellation while the paid time runs (parity ID-052): renewing again at the provider, then here. */
export const undoCancel = stepsAction(z.object({}), async (_input, { run }) => {
  const sub = live(await view(run));
  if (!sub.cancel_at) return { outcome: "unchanged" };
  if (sub.provider_subscription_id) {
    const done = await providerFor(sub.provider).endOn(sub.provider_subscription_id, null);
    if (!done.ok) throw new DatabaseRefusal(providerRefusal(done.code));
  }
  const outcome = await run(async (tx) => {
    const [row] = await tx<{ outcome: string }[]>`select api.undo_cancel() as outcome`;
    return row?.outcome ?? "unchanged";
  });
  return { outcome };
});

/** Moves to another plan of the same cycle (parity ID-051): the provider's next charge first, then the plan here. */
export const changePlan = stepsAction(
  z.object({ plan: z.string().regex(/^[a-z][a-z0-9_]{1,30}$/u) }),
  async (input, { run }) => {
    const found = await view(run);
    const sub = live(found);
    if (sub.status !== "active") throw new DatabaseRefusal(sub.status === "past_due" ? "past_due" : "no_subscription");
    if (sub.plan_key === input.plan) return { outcome: "unchanged" };
    const plan = found.plans?.find((p) => p.key === input.plan);
    const value = plan ? priceIn(plan, sub.cycle) : null;
    if (!plan || !value) throw new DatabaseRefusal("plan_not_for_sale");
    if (sub.provider_subscription_id) {
      const done = await providerFor(sub.provider).changeValue(
        sub.provider_subscription_id,
        value,
        description(plan.name, sub.cycle),
      );
      if (!done.ok) throw new DatabaseRefusal(providerRefusal(done.code));
    }
    const outcome = await run(async (tx) => {
      const [row] = await tx<{ outcome: string }[]>`select api.change_plan(${input.plan}) as outcome`;
      return row?.outcome ?? "unchanged";
    });
    return { outcome };
  },
);

/**
 * Keeps one event of the provider's webhook (parity ID-050), in the app's server role: once by its id, with
 * billing.event enqueued in the same transaction. Answers kept or duplicate.
 */
export async function receiveBillingEvent(
  provider: "asaas" | "fake",
  name: string,
  event: BillingEvent,
): Promise<string> {
  const { id, kind, ...data } = event;
  return asServer(async (tx) => {
    const [row] = await tx<{ outcome: string }[]>`
      select api.billing_webhook_receive(${provider}, ${id}, ${name}, ${kind}, ${tx.json(data as never)}::jsonb) as outcome`;
    return row?.outcome ?? "duplicate";
  });
}

/**
 * On a machine with the provider in memory only (BILLING_FAKE=1): what the person would do at the provider (pay the
 * open charge, or let it pass its day), arriving as the provider's webhook would, through the same inbox and work.
 */
export const simulateBilling = stepsAction(z.object({ act: z.enum(["pay", "overdue"]) }), async (input, { run }) => {
  const sub = live(await view(run));
  const fake = fakeBilling();
  if (!fake || sub.provider !== "fake" || !sub.provider_subscription_id) throw new DatabaseRefusal("not_allowed");
  const open = await fake.openCharge(sub.provider_subscription_id);
  if (!open.ok || !open.charge) throw new DatabaseRefusal("no_open_charge");
  const body = input.act === "pay" ? fake.pay(open.charge.id, todayInBrasilia()) : fake.overdue(open.charge.id);
  const event = readEvent(body);
  if (!event || !body) throw new DatabaseRefusal("no_open_charge");
  await receiveBillingEvent("fake", String(body.event), event);
  return null;
});
