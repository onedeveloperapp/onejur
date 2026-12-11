"use server";

// The acts of the firm's own subscription (parity ID-049 to ID-053), shared by /assinatura and "Plano e pagamentos":
// each goes through the escritorio domain's command, which the database checks again (only who manages the firm, at
// aal2, outside a support visit). A refusal comes back as its code, said in words by the screen; once a write is kept
// the pages are read again, the frame's plan included.
import { revalidatePath } from "next/cache";
import {
  abandonCheckout,
  cancelSubscription,
  changePlan,
  checkCoupon,
  saveBillingProfile,
  simulateBilling,
  startCheckout,
  undoCancel,
  billingWords as t,
} from "../../../../domains/escritorio/index.ts";
import { couponDiscount, couponSpan, pricePer } from "./plan-words.ts";

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}

function fresh() {
  revalidatePath("/", "layout");
}

/** The field a refusal is said at, by the profile's own codes and the form's names. */
const FIELD_CODE: Record<string, string> = {
  name: "name_invalid",
  document: "document_invalid",
  email: "email_invalid",
  postalCode: "postal_code_invalid",
  addressNumber: "number_invalid",
  phone: "phone_invalid",
};

export interface FormState {
  code: string | null;
  done: boolean;
}

async function saveProfile(form: FormData): Promise<string | null> {
  const saved = await saveBillingProfile({
    name: text(form, "name"),
    document: text(form, "document"),
    email: text(form, "email"),
    postalCode: text(form, "postalCode"),
    addressNumber: text(form, "addressNumber"),
    phone: text(form, "phone"),
  });
  if (saved.ok) return null;
  if (saved.code === "invalid" && saved.fields) {
    const first = Object.keys(saved.fields).find((field) => field in FIELD_CODE);
    if (first) return FIELD_CODE[first]!;
  }
  return saved.code;
}

/** A coupon tried at the checkout, said as the form shows it: what it gives and each plan's price with it. */
export interface CouponState {
  code: string | null;
  coupon: {
    code: string;
    summary: string;
    /** The price with the coupon of each plan it covers, by cycle ("R$ 449,10 por mês"); a plan it misses is absent. */
    prices: Record<string, { monthly: string | null; yearly: string | null }>;
    /** Whether the discount ends after some charges, so the plan's own price is said after it. */
    limited: boolean;
  } | null;
}

/** Tries a coupon before buying (D6): nothing is kept, the checkout takes it again when it begins. */
export async function checkCouponAction(code: string): Promise<CouponState> {
  const checked = await checkCoupon({ code });
  if (!checked.ok) return { code: checked.code === "invalid" ? "coupon_not_found" : checked.code, coupon: null };
  const c = checked.data;
  const prices: Record<string, { monthly: string | null; yearly: string | null }> = {};
  for (const plan of c.plans) {
    prices[plan.key] = {
      monthly: plan.monthly_cents ? pricePer(plan.monthly_cents, "monthly") : null,
      yearly: plan.yearly_cents ? pricePer(plan.yearly_cents, "yearly") : null,
    };
  }
  return {
    code: null,
    coupon: {
      code: c.code,
      summary: t("coupon.summary", {
        code: c.code,
        discount: couponDiscount(c.percent, c.amount_cents),
        span: couponSpan(c.charges),
      }),
      prices,
      limited: c.charges !== null,
    },
  };
}

/** Who pays, from the side panel of "Plano e pagamentos". */
export async function savePayerAction(_previous: FormState, form: FormData): Promise<FormState> {
  const code = await saveProfile(form);
  if (code) return { code, done: false };
  revalidatePath("/settings/plano");
  return { code: null, done: true };
}

/** Saves who pays and starts the purchase; the page then shows how to pay. */
export async function checkoutAction(_previous: FormState, form: FormData): Promise<FormState> {
  const code = await saveProfile(form);
  if (code) return { code, done: false };
  const started = await startCheckout({
    plan: text(form, "plan"),
    cycle: text(form, "cycle"),
    method: text(form, "method"),
    coupon: text(form, "coupon").trim() || undefined,
  });
  fresh();
  if (!started.ok) return { code: started.code === "invalid" ? "choose_plan" : started.code, done: false };
  return { code: null, done: true };
}

export async function abandonAction(): Promise<{ code: string | null }> {
  const done = await abandonCheckout({});
  fresh();
  return { code: done.ok ? null : done.code };
}

export async function cancelAction(reason?: string, note?: string): Promise<{ code: string | null }> {
  const done = await cancelSubscription({ reason, note: note?.trim() ? note : undefined });
  fresh();
  return { code: done.ok ? null : done.code === "invalid" ? "reason_invalid" : done.code };
}

export async function undoCancelAction(): Promise<{ code: string | null }> {
  const done = await undoCancel({});
  fresh();
  return { code: done.ok ? null : done.code };
}

export async function changePlanAction(plan?: string): Promise<{ code: string | null }> {
  const done = await changePlan({ plan });
  fresh();
  return { code: done.ok ? null : done.code };
}

/** Plays at the provider in memory what the person would do there: pay, or let the charge pass its day. */
export async function simulateAction(act: "pay" | "overdue"): Promise<{ code: string | null }> {
  const done = await simulateBilling({ act });
  return { code: done.ok ? null : done.code };
}
