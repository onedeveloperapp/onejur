// The one door of the day's domain (docs/PLANO.md 5.1): another domain, a page or a route imports only this.
export { askNightSummary, saveWorkEstimates } from "./commands.ts";
export {
  readHomeCases,
  readHomeNumbers,
  readHomeWeek,
  readNightSummary,
  readWorkPage,
  readWorkTimeline,
  type HomeCases,
  type HomeNumbers,
  type HomeSpan,
  type HomeWeek,
  type NightSummary,
  type WorkKind,
  type WorkPage,
  type WorkTimeline,
} from "./queries.ts";
export {
  brasiliaDayStart,
  durationSaid,
  greetingOf,
  moveOf,
  periodOf,
  PERIODS,
  type Greeting,
  type PeriodKey,
} from "./views/home.ts";
export { familyRows, FAMILIES, hoursSaid, minutesOf, workSheet, workTotals, type Family } from "./views/work.ts";
export { has as trabalhoHas, refusal as trabalhoRefusal, t as trabalhoWords, type TrabalhoKey } from "./views/words.ts";
