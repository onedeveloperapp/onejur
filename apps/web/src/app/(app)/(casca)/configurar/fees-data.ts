// What the setup's step "Assinatura" shows of the firm's fees (FI-041), read on the server from the books' settings: the
// terms in force for every case as a person types them, the ones the step does not ask kept as they are, and the
// words. Null when the firm does not keep its books in OneJur, or the person does not decide for it.
import {
  financeiroRefusals,
  financeiroWords as f,
  money,
  type FeeTerms,
  type MoneySettings,
} from "../../../../domains/financeiro/index.ts";
import { identityWords as t } from "../../../../domains/identidade/index.ts";
import { SETUP_FEES, type SetupFeesData, type SetupFeesWords } from "./setup-fees.tsx";

const KEPT = [
  "monthly_cents",
  "monthly_months",
  "settlement_percent",
  "hearing_cents",
  "appeal_cents",
  "late_fine_percent",
  "late_interest_percent",
] as const;

/** A value of the terms as a person types it: reais with a comma for money, a comma for a percent, blank for none. */
function typed(key: string, value: number | string | null | undefined): string {
  const n = Number(value ?? 0);
  if (!n) return "";
  if (key.endsWith("_cents")) return money(n).replace(/^R\$\s*/u, "");
  return String(n).replace(".", ",");
}

const pct = (value: number | string | null) => String(Number(value ?? 0)).replace(".", ",");

function lineOf(terms: FeeTerms): string {
  const parts: string[] = [];
  if (Number(terms.entry_cents) > 0) parts.push(f("dinheiro.fees.line_entry", { value: money(terms.entry_cents) }));
  if (Number(terms.installments) > 0) {
    parts.push(
      f("dinheiro.fees.line_installments", { count: terms.installments, value: money(terms.installment_cents) }),
    );
  }
  if (Number(terms.monthly_months) > 0) {
    parts.push(f("dinheiro.fees.line_monthly", { count: terms.monthly_months, value: money(terms.monthly_cents) }));
  }
  if (Number(terms.success_percent) > 0) {
    parts.push(f("dinheiro.fees.line_success", { percent: pct(terms.success_percent) }));
  }
  if (Number(terms.hearing_cents) > 0)
    parts.push(f("dinheiro.fees.line_hearing", { value: money(terms.hearing_cents) }));
  if (Number(terms.appeal_cents) > 0) parts.push(f("dinheiro.fees.line_appeal", { value: money(terms.appeal_cents) }));
  return parts.join(" · ");
}

export function feesData(settings: MoneySettings | null, keepsFinance: boolean | null): SetupFeesData | null {
  if (!keepsFinance || !settings?.decides) return null;
  const terms = settings.terms.find((x) => !x.area_id && !x.case_type && !x.module_key) ?? null;
  const values = terms as unknown as Record<string, number | string | null> | null;
  return {
    shown: Object.fromEntries(SETUP_FEES.map((key) => [key, typed(key, values?.[key])])) as SetupFeesData["shown"],
    kept: Object.fromEntries(KEPT.map((key) => [key, typed(key, values?.[key])])),
    line: terms ? lineOf(terms) || null : null,
  };
}

export function feesWords(): SetupFeesWords & { errors: Record<string, string>; failed: string } {
  return {
    title: t("setup.fees_title"),
    lead: t("setup.fees_lead"),
    inForce: t("setup.fees_in_force"),
    none: t("setup.fees_none"),
    labels: {
      entry_cents: f("dinheiro.fees.entry"),
      installments: f("dinheiro.fees.installments"),
      installment_cents: f("dinheiro.fees.installment"),
      success_percent: f("dinheiro.fees.success"),
      success_min_cents: f("dinheiro.fees.success_min"),
    },
    errors: financeiroRefusals(),
    failed: f("error.failed"),
  };
}
