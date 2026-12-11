// The one door of the AI domain (docs/PLANO.md 5.1): the executor itself is infrastructure (infra/ai.ts), which every
// domain's handlers call; this domain owns the AI layer's own work, what OneJur decides alone in each firm and, from
// F2.3 on, the module's versions and the operator's console of AI.
export {
  approvedAsCame,
  dollars,
  everyDay,
  reais,
  type Accuracy,
  type AiConsole,
  type AiSpend,
  type Ceiling,
  type ConsoleDecision,
  type ConsoleTask,
  type FirmAiMonth,
  type ModelPrice,
  type ProviderHealth,
  type SpendDay,
} from "./ai-console.ts";
export {
  discardModuleVersion,
  draftModuleVersion,
  holdDecision,
  publishModuleVersion,
  setAiPrice,
  setAutonomy,
  setTaskCeiling,
  setUsdBrl,
  withdrawModuleVersion,
} from "./commands.ts";
export {
  draftOf,
  latestPublished,
  manifestChanges,
  type ManifestChange,
  type ModuleManifest,
  type ModuleVersionRow,
  type ModuleVersions,
  type PromptLabel,
} from "./module-versions.ts";
export { readAiConsole, readFirmAiMonth, readFirmAutonomy, readModuleVersions, type AutonomyRow } from "./queries.ts";
export { AUTONOMY_MODES, groupDecisions, isAutonomyMode, type AutonomyMode, type Grouped } from "./rules.ts";
export { has as iaHas, refusal as iaRefusal, refusals as iaRefusals, t as iaWords, type IaKey } from "./views/words.ts";
