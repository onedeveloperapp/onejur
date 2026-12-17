// The one door of the firm's management (docs/PLANO.md 5.1, F11): the numbers, the control of the cases and the closing
// goals, the weekly summary. Another domain, a page or a route imports only this.
export { archiveClosingGoal, saveClosingGoal, setWeeklyDigest, stopWeeklyDigest } from "./commands.ts";
export {
  readControl,
  readDigestStopLink,
  readGoals,
  readNumbers,
  readWeeklyDigest,
  type BoardCardRow,
  type BoardRead,
  type ControlRead,
  type ListCounts,
  type NumbersRead,
} from "./queries.ts";
export {
  BOARD_COLUMNS,
  brasiliaToday,
  caseAge,
  casesHref,
  columnCut,
  controlCuts,
  COURT_NUMBERS,
  cutLabel,
  cutOf,
  cutParam,
  limitsOf,
  stockColumns,
  type CaseCut,
  type CourtNumber,
  type CutChannel,
  type CutSpan,
  type StockColumn,
} from "./views/controle.ts";
export { dayOf as gestaoDay, moneyOf as gestaoMoney, percentOf as gestaoPercent } from "./views/format.ts";
export {
  firstView as firstGoalView,
  GOAL_VIEWS,
  goalCounts,
  goalProgress as closingGoalProgress,
  goalsOfView,
  goalViewOf,
  isGoalView,
  wholeMonth,
  type ClosingGoal,
  type ClosingGoals,
  type GoalView,
} from "./views/metas.ts";
export {
  claimStats,
  cohorts,
  DIMENSIONS,
  groupStats,
  isDimension,
  MIN_SAMPLE,
  numbersSheet,
  rowsOfGroup,
  statsOf,
  winsProjection,
  withinPeriod,
  type Dimension,
  type LawsuitRow,
  type Margin,
  type Stats,
} from "./views/numeros.ts";
export { digestEmpty as gestaoDigestEmpty, digestText as gestaoDigestText, type WeekFacts } from "./views/resumo.ts";
export {
  refusal as gestaoRefusal,
  say as gestaoSay,
  t as gestaoWords,
  template as gestaoTemplate,
} from "./views/words.ts";
