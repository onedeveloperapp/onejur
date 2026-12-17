// What the books' part "contas" (docs/PLANO.md F10; FI-010, FI-023 to FI-040) gives the rest of the app, re-exported by
// index.ts, the one door: the bills' reads and commands, their shapes and views, and the words each of its islands
// is given on the server.
export {
  closeBill,
  importBills,
  payBill,
  renegotiateBill,
  requestBooksReading,
  savePaymentInfo,
  saveBill,
  setBillReminder,
  setReminders,
  splitPayment,
  stopSeries,
  undoBillsImport,
} from "./commands.contas.ts";
export { readBill, readBills, readPaymentInfo, type BillsQuery } from "./queries.contas.ts";
export {
  AGING_BANDS,
  BILL_ORDERS,
  BILL_VIEWS,
  type BillCounts,
  type BillDetail,
  type BillImport,
  type BillNumbers,
  type BillOrder,
  type BillPayment,
  type BillRow,
  type BillSeries,
  type BillView,
  type PaymentInfo,
} from "./views/contas-tipos.ts";
export { pixKeyWords, isPixKind } from "./views/contas-pagamento.ts";
export { byCount, type CountWords } from "./views/contagem.ts";
export {
  amount as billMoney,
  booksDocumentWords,
  dayOf as billDay,
  importBillsWords,
  importCounts,
  newBillWords,
  payWords,
  paymentInfoWords,
  receiptWords,
  reminderHiddenWords,
  reminderLineWords,
  reminderWords,
  remindersSwitchWords,
  renegotiateWords,
  skipWords,
  splitWords,
  standingOf as billStanding,
  stepsWords,
} from "./views/contas-palavras.ts";
