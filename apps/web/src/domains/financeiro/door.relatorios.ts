// What the books' part "relatorios" (docs/PLANO.md F10) gives the rest of the app, re-exported by index.ts, the one door:
// the report of a month, the closing, the budget, the invoices, the accountant and the package, the file of the
// entries, and "Valores em atraso" for the Hoje.
export {
  closeMonth,
  exportEntries,
  EXPORT_FORMATS,
  readInvoice,
  recordInvoice,
  removeAccountant,
  reopenMonth,
  saveAccountant,
  saveBudget,
  sendPackage,
  type ExportFormat,
} from "./commands.relatorios.ts";
export {
  readAccountant,
  readMonthPackage,
  readOverdueValues,
  readReportsPage,
  type Accountant,
  type BudgetCategory,
  type PackageSend,
} from "./queries.relatorios.ts";
export {
  brDay,
  budgetStanding,
  changeOf,
  entriesSheet,
  entriesTable,
  DRE_ORDER,
  FLOW_ORDER,
  flowOwn,
  flowTotal,
  lineTotal,
  monthOfAddress,
  monthStep,
  result,
  type Budget,
  type Forecast,
  type InvoiceRow,
  type MonthLines,
  type Overdue,
  type PackageData,
  type Report,
} from "./views/relatorios.ts";
export {
  clientOverdueWords,
  exportIslandWords,
  exportWords,
  monthSaid,
  packageWords,
} from "./views/relatorios-words.ts";
export { OverdueCard } from "./views/relatorios-overdue.tsx";
export { CLOSING_DAY, isGreen, personMayClose, type CloseRefusal } from "@onejur/rules/fechamento-do-mes";
