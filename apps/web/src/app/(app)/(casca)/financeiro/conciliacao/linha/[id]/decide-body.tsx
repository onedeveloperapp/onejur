// "Decidir" a line of the statement (FI-018): its page and its panel over the conciliation show this body, which reads
// the line's candidates and the firm's registers when it opens (never by a server action) and gives the island what it
// offers. A line already decided says so, with the way back to the list.
import { DecideForm, type DecideWords } from "../../../../../../../domains/financeiro/client.extrato.ts";
import {
  financeiroRefusals,
  financeiroTemplate,
  financeiroWords as t,
  readLineCandidates,
} from "../../../../../../../domains/financeiro/index.ts";
import { currentClaims } from "../../../../../../../infra/session.ts";
import { ButtonLink } from "../../../../../../../ui/button.tsx";
import { CardFailed } from "../../../../../../../ui/card-failed.tsx";
import { BooksGate, booksGate } from "../../../books-gate.tsx";
import { decideLineAction } from "../../actions.ts";

/** A line an island fills itself: the product's name in place, its other values left for the island. */
const island = (key: string) => financeiroTemplate(key) ?? "";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

function words(): DecideWords {
  return {
    what: t("extrato.decide_form.what"),
    as: {
      entry: t("extrato.decide_form.as_entry"),
      bill: t("extrato.decide_form.as_bill"),
      join: t("extrato.decide_form.as_join"),
      nothing: t("extrato.decide_form.as_nothing"),
    },
    kind: t("entry.kind_label"),
    kinds: {
      income: t("entry.kind.income"),
      expense: t("entry.kind.expense"),
      client_money: t("entry.kind.client_money"),
      partner: t("entry.kind.partner"),
    },
    category: t("entry.category_label"),
    center: t("entry.center_label"),
    none: t("entry.none"),
    counterparty: t("entry.counterparty_label"),
    bill: t("extrato.decide_form.bill"),
    billLine: island("extrato.decide_form.bill_line"),
    entry: t("extrato.decide_form.entry"),
    entryLine: island("extrato.decide_form.entry_line"),
    suggestion: island("extrato.decide_form.suggestion"),
    suggestionNone: t("extrato.decide_form.suggestion_none"),
    mayErr: t("extrato.decide_form.may_err"),
    repeat: island("extrato.decide_form.repeat"),
    keepRule: t("extrato.decide_form.keep_rule"),
    ruleWords: t("extrato.decide_form.rule_words"),
    ruleHint: t("extrato.decide_form.rule_hint"),
    decide: t("extrato.decide"),
    deciding: t("open.saving"),
    decided: t("extrato.decide_form.decided"),
    close: t("extrato.decide_form.close"),
    errors: financeiroRefusals(),
    failed: t("error.failed"),
  };
}

export async function DecideBody({ id }: { id: string }) {
  const claims = await currentClaims();
  if (!claims || !UUID.test(id)) return null;
  const read = await readLineCandidates(claims, id).catch(() => null);
  if (!read || !read.viewer.ok) return <CardFailed what={t("extrato.what")} className="border-0 p-0" />;
  const gate = booksGate(read.viewer, "operates");
  if (gate) return <BooksGate state={gate} viewer={read.viewer} panel />;
  if (!read.candidates || !read.registers) return <p className="text-text-muted text-sm">{t("error.not_found")}</p>;
  if (read.candidates.line.state !== "pending") {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-text-primary text-sm font-semibold">{t("extrato.decide_form.already")}</p>
        <div>
          <ButtonLink href="/financeiro/conciliacao" variant="outline" size="sm">
            {t("extrato.decide_form.to_list")}
          </ButtonLink>
        </div>
      </div>
    );
  }
  return (
    <DecideForm
      candidates={read.candidates}
      choices={{
        categories: read.registers.categories
          .filter((c) => !c.archived && c.kind !== "transfer")
          .map((c) => ({ id: c.id, kind: c.kind, name: c.name })),
        centers: read.registers.centers.filter((c) => !c.archived).map((c) => ({ id: c.id, name: c.name })),
      }}
      words={words()}
      decide={decideLineAction}
    />
  );
}
