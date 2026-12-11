// One task of the AI layer for the operator's page of it (parity IA-013, IA-029, IA-073): what it is, the modules
// whose version pins it, and every version of its text, read from admin.ai_task; and the rule the database guards when
// a new text is written (private.schema_lost), mirrored here so the screen says which keys a refused schema lost.
import type { Ceiling } from "./ai-console.ts";

export type AiProvider = "anthropic" | "gemini";
export const EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;
export type Effort = (typeof EFFORTS)[number];

export interface TaskVersion {
  id: string;
  module: string | null;
  version: number;
  provider: AiProvider;
  model: string;
  effort: Effort | null;
  maxTokens: number;
  systemPrompt: string;
  outputSchema: Record<string, unknown>;
  note: string | null;
  active: boolean;
  createdAt: string;
  runs: number;
  /** The answers the ceiling cut (IA-A20). */
  cut: number;
}

export interface AiTaskPage {
  key: string;
  name: string;
  lanes: string[];
  shadow: boolean;
  revisable: boolean;
  active: boolean;
  ceiling: Ceiling;
  ceilingPercent: number | null;
  modules: { key: string; name: string }[];
  /** The models that have a price. */
  models: string[];
  /** Whether production holds each provider's key; null until it said. */
  keys: Partial<Record<AiProvider, boolean | null>>;
  versions: TaskVersion[];
}

type Raw = Record<string, unknown>;
const obj = (value: unknown): Raw =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : {};
const list = (value: unknown): Raw[] => (Array.isArray(value) ? value.map(obj) : []);
const str = (value: unknown): string => (typeof value === "string" ? value : "");
const num = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value) ? value : Number(value) || 0;

/** The task's page, as admin.ai_task answers it. */
export function readTaskPage(value: unknown): AiTaskPage {
  const raw = obj(value);
  const keys = obj(raw.keys);
  const ceiling = str(raw.ceiling);
  return {
    key: str(raw.key),
    name: str(raw.name) || str(raw.key),
    lanes: Array.isArray(raw.lanes) ? raw.lanes.filter((lane): lane is string => typeof lane === "string") : [],
    shadow: raw.shadow === true,
    revisable: raw.revisable === true,
    active: raw.active !== false,
    ceiling: ceiling === "sampled" || ceiling === "approval" ? ceiling : "autonomous",
    ceilingPercent: typeof raw.ceiling_percent === "number" ? raw.ceiling_percent : null,
    modules: list(raw.modules).map((m) => ({ key: str(m.key), name: str(m.name) || str(m.key) })),
    models: Array.isArray(raw.models) ? raw.models.filter((m): m is string => typeof m === "string") : [],
    keys: Object.fromEntries(
      Object.entries(keys).map(([provider, has]) => [provider, typeof has === "boolean" ? has : null]),
    ),
    versions: list(raw.versions).map((v) => ({
      id: str(v.id),
      module: typeof v.module === "string" ? v.module : null,
      version: num(v.version),
      provider: v.provider === "gemini" ? "gemini" : "anthropic",
      model: str(v.model),
      effort: EFFORTS.includes(v.effort as Effort) ? (v.effort as Effort) : null,
      maxTokens: num(v.max_tokens),
      systemPrompt: str(v.system_prompt),
      outputSchema: obj(v.output_schema),
      note: typeof v.note === "string" ? v.note : null,
      active: v.active === true,
      createdAt: str(v.created_at),
      runs: num(v.runs),
      cut: num(v.cut),
    })),
  };
}

/** The text in force for a module (or the general one, with null), if any. */
export function inForce(task: Pick<AiTaskPage, "versions">, module: string | null): TaskVersion | null {
  return task.versions.find((v) => v.active && v.module === module) ?? null;
}

function required(schema: Raw): string[] {
  return Array.isArray(schema.required) ? schema.required.filter((k): k is string => typeof k === "string") : [];
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * What a new output schema lost of an old one, as private.schema_lost says it: every key the old one requires that the
 * new one does not require with the same type (and, for a closed list, only values of the old list), at any depth of
 * objects and of arrays of objects, as paths ("dados_lidos.cpf", "trechos[].voo").
 */
export function schemaLost(old: unknown, next: unknown, path = ""): string[] {
  const before = obj(old);
  const after = obj(next);
  const lost: string[] = [];
  for (const key of required(before)) {
    const was = obj(obj(before.properties)[key]);
    const now = obj(after.properties)[key];
    const nowObj = obj(now);
    const enumKept =
      !("enum" in was) ||
      (Array.isArray(nowObj.enum) &&
        Array.isArray(was.enum) &&
        nowObj.enum.every((value) => (was.enum as unknown[]).some((old) => same(old, value))));
    if (!required(after).includes(key) || now === undefined || !same(was.type, nowObj.type) || !enumKept) {
      lost.push(path + key);
    } else if (was.type === "object") {
      lost.push(...schemaLost(was, nowObj, `${path}${key}.`));
    } else if (was.type === "array" && obj(was.items).type === "object") {
      lost.push(...schemaLost(was.items, nowObj.items, `${path}${key}[].`));
    }
  }
  return lost;
}

/** What a new schema loses against every text in force of the task, sorted and once each. */
export function lostAgainstInForce(task: Pick<AiTaskPage, "versions">, next: unknown): string[] {
  const lost = task.versions.filter((v) => v.active).flatMap((v) => schemaLost(v.outputSchema, next));
  return [...new Set(lost)].sort();
}
