// How a plan is said on the subscription's screens (parity ID-047): its price in a cycle and its limits, read as keys
// (rule 4: a screen never knows a plan by its name). A limit with no words yet is left out, never printed as its key.
import { billingHas, billingWords as t, money, type Cycle } from "../../../../domains/escritorio/index.ts";

/** What a coupon takes off ("10% de desconto", "R$ 50,00 de desconto"). */
export function couponDiscount(percent: number | null, amountCents: number | null): string {
  return percent !== null ? t("coupon.percent", { percent }) : t("coupon.amount", { value: money(amountCents ?? 0) });
}

/** On which charges ("nas 3 primeiras cobranças", "em todas as cobranças"). */
export function couponSpan(charges: number | null): string {
  if (charges === null) return t("coupon.span_all");
  return charges === 1 ? t("coupon.span_one") : t("coupon.span_many", { count: charges });
}

/** "R$ 199,00 por mês". */
export function pricePer(cents: number, cycle: Cycle): string {
  return t("sub.value_per", { value: money(cents), per: t(`per.${cycle}`) });
}

/** The limits a plan gives, as facts ("Pessoas na equipe", "até 10") and as lines ("Até 10 pessoas na equipe"). */
export function limitsOf(limits: Record<string, unknown>): { label: string; value: string; line: string }[] {
  const said: { label: string; value: string; line: string }[] = [];
  for (const [key, raw] of Object.entries(limits)) {
    const label = `plan.limit.${key}`;
    const line = `plan.limit_line.${key}`;
    const lineOne = `plan.limit_line_one.${key}`;
    if (typeof raw !== "number" || !billingHas(label) || !billingHas(line)) continue;
    const sentence = raw === 1 && billingHas(lineOne) ? t(lineOne) : t(line, { count: raw });
    said.push({ label: t(label), value: t("plan.limit_value", { count: raw }), line: sentence });
  }
  return said;
}
