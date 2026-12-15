// The words of a reminder of payment (docs/PLANO.md F10; FI-035, FI-A08, FI-A09): written by the worker from the
// catalog and the bill's own record, never by a model, in the firm's name (the rule of how the firm is called in a
// sentence, @onejur/rules/firm-name), naming what the bill charges (with its installment) and how the client pays the
// firm: the bill's own link, else the Pix and the link the firm already uses. Never a value released to the client.
// Pure.
import { firmInSentence } from "@onejur/rules/firm-name";
import { isPixKind, pixKeyWords } from "./contas-pagamento.ts";
import { money } from "./money.ts";
import { t } from "./words.ts";

export interface ReminderFacts {
  firm: string;
  firstName: string | null;
  description: string | null;
  seriesIndex: number | null;
  seriesTotal: number | null;
  restCents: number;
  dueOn: string;
  billLink: string | null;
  pay: { pix_kind: string | null; pix_key: string | null; beneficiary: string | null; link: string | null };
}

const DAY = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
const dayWords = (day: string) => DAY.format(new Date(`${day.slice(0, 10)}T00:00:00Z`));

/** How the client pays, in the reminder's words; null when the firm gave no way to pay. */
export function howToPay(facts: Pick<ReminderFacts, "billLink" | "pay">): string | null {
  if (facts.billLink) return t("contas.reminder.how_link", { link: facts.billLink });
  const kind = isPixKind(facts.pay.pix_kind) ? facts.pay.pix_kind : null;
  const key = pixKeyWords(kind, facts.pay.pix_key);
  const beneficiary = facts.pay.beneficiary?.trim() ?? "";
  const pix = key
    ? beneficiary
      ? t("contas.reminder.how_pix_named", { key, name: beneficiary })
      : t("contas.reminder.how_pix", { key })
    : null;
  if (pix && facts.pay.link) return t("contas.reminder.how_pix_or_link", { pix, link: facts.pay.link });
  if (pix) return pix;
  return facts.pay.link ? t("contas.reminder.how_link", { link: facts.pay.link }) : null;
}

/** What the bill charges, as the sentence says it: its own words, with the installment when it has one. */
export function billWords(facts: Pick<ReminderFacts, "description" | "seriesIndex" | "seriesTotal">): string {
  const said = facts.description?.trim();
  const what = said ? said.charAt(0).toLocaleLowerCase("pt-BR") + said.slice(1) : t("contas.reminder.bill_default");
  return facts.seriesIndex && facts.seriesTotal && facts.seriesTotal > 1
    ? t("contas.reminder.installment", { bill: what, index: facts.seriesIndex, total: facts.seriesTotal })
    : what;
}

/** The whole reminder, its footer with SAIR included; null when the firm gave no way to pay. */
export function reminderBody(facts: ReminderFacts): string | null {
  const how = howToPay(facts);
  if (!how) return null;
  const name = facts.firstName?.trim();
  const hello = name ? t("contas.reminder.hello", { name }) : t("contas.reminder.hello_plain");
  const body = t("contas.reminder.body", {
    firm: facts.firm.trim(),
    bill: billWords(facts),
    amount: money(facts.restCents),
    day: dayWords(facts.dueOn),
    how,
  });
  return firmInSentence(`${hello} ${body}\n\n${t("contas.reminder.footer")}`);
}
