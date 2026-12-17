// What the setup's step "Assinatura" shows of the firm's fees (FI-041), read on the server from the books' settings: the
// terms in force for every case as a person types them, the ones the step does not ask kept as they are, and the
// words. Where OneJur read the fees of the firm's contract after the terms in force were confirmed (FI-042), the
// fields open on what it read, each marked, and a value of the contract the step does not usually ask (a monthly fee,
// per hearing, the contract's fine) joins the step in sight instead of going hidden; the line above says where the
// reading stands, with "Ler de novo" where it helps. Null when the firm does not keep its books in OneJur, or the
// person does not decide for it.
import {
  everyCaseTerms,
  financeiroRefusals,
  financeiroWords as f,
  money,
  READING_TONE,
  readingShown,
  typedFee,
  type FeeKey,
  type FeeTerms,
  type MoneySettings,
} from "../../../../domains/financeiro/index.ts";
import { identityWords as t } from "../../../../domains/identidade/index.ts";
import { SETUP_FEES, type SetupFeeField, type SetupFeesData, type SetupFeesWords } from "./setup-fees-shape.ts";

/** Every field of the terms, in the order of the books' panel, with its kind and the catalog key of its label. */
const ALL: { key: FeeKey; kind: SetupFeeField["kind"]; label: Parameters<typeof f>[0] }[] = [
  { key: "entry_cents", kind: "money", label: "dinheiro.fees.entry" },
  { key: "installments", kind: "count", label: "dinheiro.fees.installments" },
  { key: "installment_cents", kind: "money", label: "dinheiro.fees.installment" },
  { key: "monthly_cents", kind: "money", label: "dinheiro.fees.monthly" },
  { key: "monthly_months", kind: "count", label: "dinheiro.fees.months" },
  { key: "success_percent", kind: "percent", label: "dinheiro.fees.success" },
  { key: "success_min_cents", kind: "money", label: "dinheiro.fees.success_min" },
  { key: "settlement_percent", kind: "percent", label: "dinheiro.fees.settlement" },
  { key: "hearing_cents", kind: "money", label: "dinheiro.fees.hearing" },
  { key: "appeal_cents", kind: "money", label: "dinheiro.fees.appeal" },
  { key: "late_fine_percent", kind: "percent", label: "dinheiro.fees.fine" },
  { key: "late_interest_percent", kind: "percent", label: "dinheiro.fees.interest" },
];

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
  const terms = everyCaseTerms(settings);
  const values = terms as unknown as Record<string, number | string | null> | null;
  const reading = readingShown(settings);
  const read = reading?.kind === "read" ? reading : null;
  const asked = new Set<string>(SETUP_FEES);
  const shownKeys = ALL.filter((x) => asked.has(x.key) || read?.read.includes(x.key));
  const inForce: Record<string, string> = Object.fromEntries(ALL.map((x) => [x.key, typedFee(x.key, values?.[x.key])]));
  const now = (key: string) => inForce[key] ?? "";
  return {
    fields: shownKeys.map((x) => ({ key: x.key, kind: x.kind, label: f(x.label) })),
    shown: Object.fromEntries(
      shownKeys.map((x) => [x.key, read?.read.includes(x.key) ? typedFee(x.key, read.fees[x.key]) : now(x.key)]),
    ),
    inForce: Object.fromEntries(shownKeys.map((x) => [x.key, now(x.key)])),
    kept: Object.fromEntries(ALL.filter((x) => !shownKeys.includes(x)).map((x) => [x.key, now(x.key)])),
    read: read ? [...read.read] : [],
    line: terms ? lineOf(terms) || null : null,
    reading: reading
      ? {
          text: reading.text,
          tone: READING_TONE[reading.kind],
          note: reading.kind === "read" ? reading.note : null,
          ask: "ask" in reading ? reading.ask : null,
        }
      : null,
    // The fields remount, with what was read, when a reading lands while the step is open.
    stamp: read ? `read:${settings.reading?.finished_at ?? ""}` : "terms",
  };
}

export function feesWords(): SetupFeesWords {
  return {
    title: t("setup.fees_title"),
    lead: t("setup.fees_lead"),
    inForce: t("setup.fees_in_force"),
    none: t("setup.fees_none"),
    readMark: f("dinheiro.reading.mark"),
    asking: f("dinheiro.reading.asking"),
    errors: financeiroRefusals(),
    failed: f("error.failed"),
  };
}
