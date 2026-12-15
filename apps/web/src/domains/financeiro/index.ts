// The one door of the books' domain (docs/PLANO.md 5.1, F10): another domain, a page or a route imports only this.
// The line of the money holds at this door too: nothing here imports OneJur's own billing (the lint, FI-089).
export {
  archiveRegister,
  cancelEntry,
  openBooks,
  saveAccount,
  saveCategory,
  saveCostCenter,
  saveEntry,
  setBooksAccess,
  setMoneyApart,
} from "./commands.ts";
export { readBooksHome, readBooksRegisters, readBooksSettings, readEntries, type EntriesQuery } from "./queries.ts";
export {
  BOOK_LEVELS,
  centsOf,
  configuresBooks,
  money,
  operatesBooks,
  readsBooks,
  type BookLevel,
} from "./views/money.ts";
export {
  ENTRY_VIEWS,
  type BooksAccount,
  type BooksCategory,
  type BooksCenter,
  type BooksHome,
  type BooksLatest,
  type BooksNumbers,
  type BooksPerson,
  type BooksRegisters,
  type EntryCounts,
  type EntryRow,
  type EntryView,
} from "./views/types.ts";
export {
  has as financeiroHas,
  refusal as financeiroRefusal,
  refusals as financeiroRefusals,
  t as financeiroWords,
  template as financeiroTemplate,
  type FinanceiroKey,
} from "./views/words.ts";
// Each part of the books gives its own through its door.
export * from "./door.contas.ts";
export * from "./door.dinheiro.ts";
export * from "./door.extrato.ts";
export * from "./door.relatorios.ts";
