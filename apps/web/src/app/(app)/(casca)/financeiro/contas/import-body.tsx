// "Trazer contas antigas" (FI-031): its page and its panel over the bills show this body; the island reads the file in
// the browser and sends only its lines, through the page's action.
import { financeiroWords as t, importBillsWords, readPaymentInfo } from "../../../../../domains/financeiro/index.ts";
import { ImportBills } from "../../../../../domains/financeiro/client.contas.ts";
import { currentClaims } from "../../../../../infra/session.ts";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { BooksGate, booksGate } from "../books-gate.tsx";
import { importBillsAction } from "./actions.ts";

export async function ImportBody() {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readPaymentInfo(claims).catch(() => null);
  if (!read || !read.viewer.ok) return <CardFailed what={t("contas.what")} className="border-0 p-0" />;
  const gate = booksGate(read.viewer, "operates");
  if (gate) return <BooksGate state={gate} viewer={read.viewer} panel />;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  return <ImportBills today={today} words={importBillsWords()} actions={{ add: importBillsAction }} />;
}
