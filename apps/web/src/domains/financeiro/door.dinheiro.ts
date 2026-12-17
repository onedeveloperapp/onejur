// What the books' part "dinheiro" (docs/PLANO.md F10) gives the rest of the app, re-exported by index.ts, the one door:
// a case's fees and costs and the clients' money (FI-033, FI-041 to FI-066, FI-090).
export {
  absorbCaseCost,
  archiveFeeTerms,
  askFeeTermsReading,
  confirmLinkShare,
  decideHeldShare,
  endFeeSplit,
  giveLinkAccount,
  issueClientPaper,
  recordMinorOrder,
  recordSharePaid,
  registerAlvara,
  saveCaseCost,
  saveCaseFees,
  saveFeeSplit,
  saveFeeTerms,
  setCaseMoneyPath,
  setMoneyPath,
} from "./commands.dinheiro.ts";
export {
  readCaseMoney,
  readLinkPaperFile,
  readMoneySettings,
  readShares,
  readTestStatement,
  type SharesQuery,
} from "./queries.dinheiro.ts";
export { testStatementOfx, type TestStatement } from "./views/dinheiro-ofx.ts";
export { billWhat } from "./views/dinheiro-words.ts";
export {
  everyCaseTerms,
  READING_TONE,
  readingShown,
  typedFee,
  type FeeKey,
  type ReadingShown,
} from "./views/dinheiro-reading-state.ts";
export {
  centsField,
  dayOfText,
  feesOfForm,
  formText,
  outcomeOf,
  percentField,
  type FormOutcome,
} from "./views/dinheiro-forms.ts";
export {
  SHARE_VIEWS,
  type CaseMoney,
  type FeeReading,
  type FeeTerms,
  type FeeValues,
  type LinkMoney,
  type MoneySettings,
  type ShareCounts,
  type ShareRow,
  type ShareView,
} from "./views/dinheiro-types.ts";
