// The one door of the copies' domain (docs/PLANO.md 5.1; parity OP-033, OP-034, operador-plataforma 1.I): another
// domain, a page or a route imports only this. The work of the lane `copias` is reached by the worker's registry and
// the copies' process (src/infra/worker/copias.ts), never through here.
export { backupLink, backupNow, LINK_SECONDS } from "./commands.ts";
export { readBackups } from "./queries.ts";
export {
  drillLines,
  processUp,
  reportWords,
  sizeOf,
  type BackupsConsole,
  type Drill,
  type DrillState,
  type DumpRun,
  type FilesRun,
  type RunState,
} from "./views/report.ts";
export {
  refusal as copiasRefusal,
  refusals as copiasRefusals,
  t as copiasWords,
  type CopiasKey,
} from "./views/words.ts";
