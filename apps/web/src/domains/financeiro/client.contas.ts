// The browser door of the books' part "contas" (docs/PLANO.md 5.1): the islands of the bills' page and panels, never a
// read or a write of their own: the page gives them its server actions. The document island (FI-010) is mounted by the
// panel of a new entry too, with its own actions (start and finish of the purpose books, and the reading asked with
// direction and target "entry"), filling its form from entryFromReading.
export {
  BooksDocument,
  booksReadingOf,
  entryFromReading,
  type BooksDocumentWords,
  type BooksReading,
} from "./views/contas-documento.tsx";
export {
  NewBillForm,
  type NewBillActions,
  type NewBillChoices,
  type NewBillInitial,
  type NewBillWords,
} from "./views/contas-nova.tsx";
export {
  PayForm,
  ReminderForm,
  RenegotiateForm,
  SplitForm,
  partsOf,
  type PayWords,
  type ReminderWords,
  type RenegotiateWords,
  type SplitWords,
} from "./views/contas-acoes.tsx";
export { ImportBills, type ImportBillsActions, type ImportBillsWords } from "./views/contas-importar.tsx";
export {
  PaymentInfoForm,
  RemindersSwitch,
  type PaymentInfoWords,
  type RemindersSwitchWords,
} from "./views/contas-pagamento-form.tsx";
