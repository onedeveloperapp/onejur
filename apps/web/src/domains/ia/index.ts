// The one door of the AI domain (docs/PLANO.md 5.1): the executor itself is infrastructure (infra/ai.ts), which every
// domain's handlers call; this domain owns the AI layer's own work, what OneJur decides alone in each firm and, from
// F2.3 on, the module's versions and the operator's console of AI.
export { setAutonomy } from "./commands.ts";
export { readFirmAutonomy, type AutonomyRow } from "./queries.ts";
export { AUTONOMY_MODES, groupDecisions, isAutonomyMode, type AutonomyMode, type Grouped } from "./rules.ts";
export { has as iaHas, refusal as iaRefusal, refusals as iaRefusals, t as iaWords, type IaKey } from "./views/words.ts";
