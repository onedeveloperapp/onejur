// How a plan is said on the subscription's screens (parity ID-047): its price in a cycle and its limits, read as keys
// (rule 4: a screen never knows a plan by its name). A limit with no words yet is left out, never printed as its key.
import { billingHas, billingWords as t, money, type Cycle } from "../../../../domains/escritorio/index.ts";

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
    if (typeof raw !== "number" || !billingHas(label) || !billingHas(line)) continue;
    said.push({ label: t(label), value: t("plan.limit_value", { count: raw }), line: t(line, { count: raw }) });
  }
  return said;
}
