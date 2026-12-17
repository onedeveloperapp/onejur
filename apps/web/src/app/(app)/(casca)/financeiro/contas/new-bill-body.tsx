// "Nova conta" (FI-023, FI-024): its page and its panel over the bills show this body, which reads the firm's registers
// when it opens (never by a server action) and gives the island the choices, the words and the actions: the document
// of the books read by OneJur for the way of the money, the typed line checked by the rule, or the fields by hand.
import { financeiroWords as t, newBillWords, readBooksRegisters } from "../../../../../domains/financeiro/index.ts";
import { NewBillForm } from "../../../../../domains/financeiro/client.contas.ts";
import { currentClaims } from "../../../../../infra/session.ts";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { BooksGate, booksGate } from "../books-gate.tsx";
import { finishBooksFileAction, readBillDocumentAction, saveBillAction, startBooksFileAction } from "./actions.ts";

export async function NewBillBody({ kind }: { kind: string }) {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readBooksRegisters(claims).catch(() => null);
  if (!read || !read.viewer.ok) return <CardFailed what={t("contas.what")} className="border-0 p-0" />;
  const gate = booksGate(read.viewer, "operates");
  if (gate) return <BooksGate state={gate} viewer={read.viewer} panel />;
  if (!read.registers) return <CardFailed what={t("contas.what")} className="border-0 p-0" />;
  const { registers } = read;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  return (
    <NewBillForm
      preset={kind === "receber" ? "receive" : "pay"}
      today={today}
      initial={null}
      words={newBillWords()}
      choices={{
        categories: registers.categories
          .filter((c) => !c.archived)
          .map((c) => ({ id: c.id, kind: c.kind, name: c.name })),
        centers: registers.centers.filter((c) => !c.archived).map((c) => ({ id: c.id, name: c.name })),
      }}
      actions={{
        read: {
          pay: {
            start: startBooksFileAction,
            finish: finishBooksFileAction,
            request: readBillDocumentAction.bind(null, "pay"),
          },
          receive: {
            start: startBooksFileAction,
            finish: finishBooksFileAction,
            request: readBillDocumentAction.bind(null, "receive"),
          },
        },
        save: saveBillAction,
      }}
    />
  );
}
