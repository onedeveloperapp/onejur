// "Novo lançamento" (FI-007): its page and its panel over the books' pages show this body, which reads the firm's
// registers when it opens (never by a server action) and gives the island the choices it offers.
import {
  booksDocumentWords,
  financeiroRefusals,
  financeiroWords as t,
  readBooksRegisters,
} from "../../../../../../domains/financeiro/index.ts";
import { currentClaims } from "../../../../../../infra/session.ts";
import { ButtonLink } from "../../../../../../ui/button.tsx";
import { CardFailed } from "../../../../../../ui/card-failed.tsx";
import { BooksGate, booksGate } from "../../books-gate.tsx";
import { finishBooksFileAction, readEntryDocumentAction, startBooksFileAction } from "../../contas/actions.ts";
import { EntryForm, type EntryFormWords } from "./entry-form.tsx";

const PRESET: Record<string, "income" | "expense" | "transfer" | "client_money" | "partner"> = {
  receita: "income",
  despesa: "expense",
  transferencia: "transfer",
  cliente: "client_money",
  socio: "partner",
};

function words(): EntryFormWords {
  return {
    kind: t("entry.kind_label"),
    kinds: {
      income: t("entry.kind.income"),
      expense: t("entry.kind.expense"),
      client_money: t("entry.kind.client_money"),
      partner: t("entry.kind.partner"),
      transfer: t("entry.kind.transfer"),
    },
    way: t("entry.way_label"),
    ways: { in: t("entry.way.in"), out: t("entry.way.out") },
    account: t("entry.account_label"),
    from: t("entry.from_label"),
    to: t("entry.to_label"),
    cents: t("entry.cents_label"),
    day: t("entry.day_label"),
    competence: t("entry.competence_label"),
    competenceHint: t("entry.competence_hint"),
    category: t("entry.category_label"),
    center: t("entry.center_label"),
    none: t("entry.none"),
    counterparty: t("entry.counterparty_label"),
    description: t("entry.description_label"),
    save: t("entry.save"),
    saving: t("entry.saving"),
    saved: t("entry.saved"),
    clientLine: t("entry.client_line"),
    readMark: t("entry.read_mark"),
    errors: financeiroRefusals(),
    failed: t("error.failed"),
  };
}

export async function EntryBody({ kind }: { kind: string }) {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readBooksRegisters(claims).catch(() => null);
  if (!read || !read.viewer.ok) return <CardFailed what={t("entries.what")} className="border-0 p-0" />;
  const gate = booksGate(read.viewer, "operates");
  if (gate) return <BooksGate state={gate} viewer={read.viewer} panel />;
  if (!read.registers) return <CardFailed what={t("entries.what")} className="border-0 p-0" />;
  const { registers } = read;
  const accounts = registers.accounts.filter((a) => !a.archived).map((a) => ({ id: a.id, name: a.name }));
  if (accounts.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-text-muted text-sm">{t("entry.no_accounts")}</p>
        <ButtonLink href="/financeiro/configuracao#contas" variant="outline" size="sm">
          {t("home.account_new")}
        </ButtonLink>
      </div>
    );
  }
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  return (
    <EntryForm
      preset={PRESET[kind] ?? "income"}
      today={today}
      words={words()}
      document={{
        words: booksDocumentWords(),
        pay: {
          start: startBooksFileAction,
          finish: finishBooksFileAction,
          request: readEntryDocumentAction.bind(null, "pay"),
        },
        receive: {
          start: startBooksFileAction,
          finish: finishBooksFileAction,
          request: readEntryDocumentAction.bind(null, "receive"),
        },
      }}
      choices={{
        accounts,
        categories: registers.categories
          .filter((c) => !c.archived && c.kind !== "transfer")
          .map((c) => ({ id: c.id, kind: c.kind, name: c.name })),
        centers: registers.centers.filter((c) => !c.archived).map((c) => ({ id: c.id, name: c.name })),
      }}
    />
  );
}
