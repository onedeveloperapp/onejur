// The reads of the AI domain: what OneJur decides alone in the reader's firm (parity IA-018, IA-023), one call; and,
// for the operator, the modules with their versions (parity IA-025, IA-031).
import { operatorRead, read, type Claims, type Viewer } from "../../infra/db.ts";
import { readModules, type ModuleVersions } from "./module-versions.ts";
import type { AutonomyMode } from "./rules.ts";

/** One decision as the firm has it now. */
export interface AutonomyRow {
  key: string;
  stage: string;
  position: number;
  module_key: string | null;
  module_name: string | null;
  lawyer_act: boolean;
  modes: AutonomyMode[];
  default_mode: AutonomyMode;
  /** What the firm chose; null when it follows the platform's default. */
  chosen: AutonomyMode | null;
  /** How it is taken now: a decision held by the platform is a person's whatever the firm chose. */
  mode: AutonomyMode;
  sample_percent: number;
  held: boolean;
  changed_by_name: string | null;
  changed_at: Date | null;
  can_change: boolean;
}

/** The firm's decisions, the core's first, then each module's the firm has. */
export async function readFirmAutonomy(claims: Claims): Promise<{ viewer: Viewer; decisions: AutonomyRow[] }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<AutonomyRow[]>`select * from api.firm_autonomy()`] as const,
  );
  return { viewer, decisions: [...results[0]] };
}

/** Every module with its versions and what a version prepared now would hold, for the operator. */
export async function readModuleVersions(claims: Claims): Promise<{ viewer: Viewer; modules: ModuleVersions[] }> {
  const { viewer, results } = await operatorRead(
    claims,
    (tx) => [tx<{ modules: unknown }[]>`select admin.module_versions() as modules`] as const,
  );
  return { viewer, modules: readModules(results[0][0]?.modules) };
}
