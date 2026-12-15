// What the books' part "extrato" (docs/PLANO.md F10) gives the rest of the app, re-exported by index.ts, the one door:
// the import of a statement, the decision and the undoing of its lines, and the conciliation's reads.
export {
  addStatementLines,
  beginStatement,
  decideLine,
  finishStatement,
  removeStatement,
  undoLine,
} from "./commands.extrato.ts";
export { readConciliation, readLineCandidates, type LinesQuery } from "./queries.extrato.ts";
export {
  LINE_VIEWS,
  type LineCandidates,
  type LineCounts,
  type LineRow,
  type LineView,
  type StatementRow,
} from "./views/extrato-types.ts";
export { lineState, ruleWords, statementState, type StateWords } from "./views/extrato-palavras.ts";
