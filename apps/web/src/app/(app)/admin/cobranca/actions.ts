"use server";

// The operator writes a plan (parity ID-047, ID-056): the prices typed in reais ("499,00") become cents here, the
// limits the form does not show are kept as they were, and admin refuses anyone who is not an operator at aal2.
import { revalidatePath } from "next/cache";
import { saveCoupon, savePlan } from "../../../../domains/operador/index.ts";

export interface PlanFormState {
  code: string | null;
  outcome: string | null;
}

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/** "1.234,56", "499" or "R$ 499,00" in cents; "" is no price; anything else is undefined (refused). */
function cents(typed: string): number | null | undefined {
  const plain = typed.replace(/R\$|\s/gu, "");
  if (plain === "") return null;
  if (!/^\d{1,3}(?:\.?\d{3})*(?:,\d{1,2})?$/u.test(plain)) return undefined;
  const value = Math.round(Number(plain.replace(/\./gu, "").replace(",", ".")) * 100);
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

function whole(typed: string): number | undefined {
  return /^\d{1,7}$/u.test(typed) ? Number(typed) : undefined;
}

export async function savePlanAction(_previous: PlanFormState, form: FormData): Promise<PlanFormState> {
  const monthly = cents(text(form, "monthly"));
  const yearly = cents(text(form, "yearly"));
  if (monthly === undefined || yearly === undefined) return { code: "price_invalid", outcome: null };
  const seats = whole(text(form, "seats"));
  const position = whole(text(form, "position") || "0");
  if (seats === undefined || position === undefined) return { code: "limits_invalid", outcome: null };
  let kept: Record<string, number> = {};
  try {
    const parsed: unknown = JSON.parse(text(form, "kept") || "{}");
    if (parsed && typeof parsed === "object") kept = parsed as Record<string, number>;
  } catch {
    return { code: "invalid", outcome: null };
  }
  const saved = await savePlan({
    key: text(form, "key"),
    name: text(form, "name"),
    monthly,
    yearly,
    onSale: form.get("onSale") === "on",
    limits: { ...kept, assentos_max: seats },
    position,
  });
  if (!saved.ok) return { code: saved.code, outcome: null };
  revalidatePath("/admin/cobranca");
  return { code: null, outcome: saved.data.outcome };
}

/**
 * The operator writes a coupon (D6; parity ID-056): a percent or reais off, the plans ticked (none: every plan), the
 * charges it holds for, the most uses and the last day (each blank: no limit), whether it is on, and why. The last day
 * is a day in Brasília, kept to its last second.
 */
export async function saveCouponAction(_previous: PlanFormState, form: FormData): Promise<PlanFormState> {
  const kind = text(form, "kind");
  const value = text(form, "value");
  let percent: number | null = null;
  let amount: number | null = null;
  if (kind === "percent") {
    const typedPercent = value.replace(/%|\s/gu, "");
    if (!/^\d{1,2}$/u.test(typedPercent) || Number(typedPercent) < 1)
      return { code: "discount_invalid", outcome: null };
    percent = Number(typedPercent);
  } else {
    const typedAmount = cents(value);
    if (!typedAmount) return { code: "discount_invalid", outcome: null };
    amount = typedAmount;
  }
  const charges = text(form, "charges");
  const chargesCount = charges === "" ? null : whole(charges);
  if (chargesCount === undefined || chargesCount === 0 || (chargesCount ?? 0) > 60) {
    return { code: "charges_invalid", outcome: null };
  }
  const uses = text(form, "maxUses").replace(/\./gu, "");
  const usesCount = uses === "" ? null : whole(uses);
  if (usesCount === undefined || usesCount === 0 || (usesCount ?? 0) > 100_000) {
    return { code: "uses_invalid", outcome: null };
  }
  const day = text(form, "until");
  if (day !== "" && !/^\d{4}-\d{2}-\d{2}$/u.test(day)) return { code: "until_invalid", outcome: null };
  const saved = await saveCoupon({
    code: text(form, "code").toUpperCase(),
    percent,
    amount,
    plans: form.getAll("plans").filter((plan): plan is string => typeof plan === "string"),
    charges: chargesCount,
    maxUses: usesCount,
    until: day === "" ? null : `${day}T23:59:59-03:00`,
    active: form.get("active") === "on",
    note: text(form, "note"),
  });
  if (!saved.ok) return { code: saved.code, outcome: null };
  revalidatePath("/admin/cobranca");
  return { code: null, outcome: saved.data.outcome };
}
