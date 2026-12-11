// The pure rules of what OneJur decides alone (parity IA-018, IA-023): the modes, and the decisions grouped as the
// screen shows them, by the stage of a case in its order, then each module the firm has in a group of its own.
export const AUTONOMY_MODES = ["auto", "sampled", "approval"] as const;
export type AutonomyMode = (typeof AUTONOMY_MODES)[number];

export const isAutonomyMode = (value: unknown): value is AutonomyMode =>
  (AUTONOMY_MODES as readonly unknown[]).includes(value);

export interface Grouped<T> {
  /** The stage's key, or the module's key for a module's group. */
  key: string;
  /** Null for a stage of the core; the module's name for a module's group. */
  module: string | null;
  decisions: T[];
}

/** The decisions in the screen's groups: the core's by stage, in the order of their first decision; then a module's. */
export function groupDecisions<
  T extends { stage: string; position: number; module_key: string | null; module_name: string | null },
>(decisions: readonly T[]): Grouped<T>[] {
  const sorted = [...decisions].sort((a, b) => a.position - b.position);
  const groups = new Map<string, Grouped<T>>();
  for (const decision of sorted.filter((d) => d.module_key === null)) {
    const group = groups.get(decision.stage) ?? { key: decision.stage, module: null, decisions: [] };
    group.decisions.push(decision);
    groups.set(decision.stage, group);
  }
  for (const decision of sorted.filter((d) => d.module_key !== null)) {
    const key = `modulo:${decision.module_key}`;
    const group = groups.get(key) ?? { key: decision.module_key!, module: decision.module_name, decisions: [] };
    group.decisions.push(decision);
    groups.set(key, group);
  }
  return [...groups.values()];
}
