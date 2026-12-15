// The words of the books' part "dinheiro" (docs/PLANO.md F10) that depend on data: what a bill OneJur wrote is (the
// database writes no sentence: a bill it writes carries its source and its key, and the screen names it), said on the
// server from the financeiro catalog.
import { t } from "./words.ts";

/**
 * What a bill is, in a person's words: its own description when a person wrote one, else what OneJur wrote it for
 * (the entry, an installment or a month of a case's fees, a hearing or an appeal, an alvará's success, a colleague's
 * share, a cost to reimburse), else null for the screen to say the category.
 */
export function billWhat(bill: {
  source: string;
  origin_key: string | null;
  description: string | null;
}): string | null {
  if (bill.description) return bill.description;
  const key = bill.origin_key ?? "";
  const [head, , what, n] = key.split(":");
  switch (bill.source) {
    case "fees":
      if (what === "entrada") return t("dinheiro.bill.fees_entry");
      if (what === "parcela") return t("dinheiro.bill.fees_installment", { n: Number(n ?? 0) });
      if (what === "mensalidade") return t("dinheiro.bill.fees_month", { n: Number(n ?? 0) });
      return t("dinheiro.bill.fees");
    case "act":
      return head === "appeal" ? t("dinheiro.bill.act_appeal") : t("dinheiro.bill.act_hearing");
    case "success":
      return t("dinheiro.bill.success");
    case "split":
      return t("dinheiro.bill.split");
    case "cost":
      return t("dinheiro.bill.cost");
    default:
      return null;
  }
}
