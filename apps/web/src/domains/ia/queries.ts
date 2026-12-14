// The reads of the AI domain: what OneJur decides alone in the reader's firm (parity IA-018, IA-023), one call; and,
// for the operator, the modules with their versions (parity IA-025, IA-031), the console of AI with the cost of the
// last days (parity IA-071 to IA-073), and one firm's month for its dossier; and a reading of a document a person of
// the firm asked for (parity IA-064), as its form waits for it.
import { READING_TASK, type Reading } from "@onejur/rules/reading";
import { operatorRead, read, type Claims, type Viewer } from "../../infra/db.ts";
import { readConsole, readFirmMonth, readSpend, type AiConsole, type AiSpend, type FirmAiMonth } from "./ai-console.ts";
import { readTaskPage, type AiTaskPage } from "./ai-task.ts";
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

/** An answer of the AI that waits for a person, as the queue lists it (TR-047). */
export interface ApprovalItem {
  id: string;
  task: string;
  task_name: string;
  revisable: boolean;
  case_id: string | null;
  case_number: number | null;
  client: string | null;
  created_at: string;
  can_decide: boolean;
  /** What the AI answered, for the answers the queue decides itself; null for the others, decided in their place. */
  output: Record<string, unknown> | null;
  document: { id: string; kind: string; file_id: string } | null;
}

export interface ApprovalsPage {
  total: number;
  page: number;
  items: ApprovalItem[];
  recent: {
    id: string;
    task_name: string;
    status: "approved" | "rejected" | "returned" | "withdrawn";
    edited: boolean;
    case_id: string | null;
    case_number: number | null;
    decided_at: string;
    decided_by: string | null;
  }[];
}

/** The queue of the firm's answers that wait for a person, 30 a page, and the latest decided (TR-047). */
export async function readApprovals(
  claims: Claims,
  page: number,
): Promise<{ viewer: Viewer; queue: ApprovalsPage | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: ApprovalsPage | null }[]>`select api.approvals_page(${page}) as v`] as const,
  );
  return { viewer, queue: results[0][0]?.v ?? null };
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

/** The console of AI and what it cost over the last `days` days, for the operator, in one transaction. */
export async function readAiConsole(
  claims: Claims,
  days = 30,
): Promise<{ viewer: Viewer; console: AiConsole; spend: AiSpend }> {
  const { viewer, results } = await operatorRead(
    claims,
    (tx) =>
      [
        tx<{ console: unknown }[]>`select admin.ai_console() as console`,
        tx<{ spend: unknown }[]>`select admin.ai_spend(${days}) as spend`,
      ] as const,
  );
  return { viewer, console: readConsole(results[0][0]?.console), spend: readSpend(results[1][0]?.spend) };
}

/** One firm's AI in the month, for its dossier. */
export async function readFirmAiMonth(claims: Claims, firm: string): Promise<FirmAiMonth> {
  const { results } = await operatorRead(
    claims,
    (tx) => [tx<{ month: unknown }[]>`select admin.firm_ai_month(${firm}) as month`] as const,
  );
  return readFirmMonth(results[0][0]?.month);
}

/** One task with every version of its text, for the operator's page of it; null when the task does not exist. */
export async function readAiTask(claims: Claims, task: string): Promise<AiTaskPage | null> {
  if (!/^[a-z][a-z0-9_.]{2,80}$/u.test(task)) return null;
  // The operator's role reads the ai schema only through admin: a task that does not exist is admin.ai_task's refusal.
  try {
    const { results } = await operatorRead(
      claims,
      (tx) => [tx<{ page: unknown }[]>`select admin.ai_task(${task}) as page`] as const,
    );
    const page = results[0][0]?.page;
    return page ? readTaskPage(page) : null;
  } catch (error) {
    if ((error as { code?: string; message?: string }).message === "task_unknown") return null;
    throw error;
  }
}

/** A reading of a document as its form reads it: what passed the form's checks once done, the code once failed. */
export interface DocumentRead {
  status: "waiting" | "done" | "failed";
  reading: Reading;
  result: Record<string, unknown> | null;
  code: string | null;
  /** While it waits, since when the AI that reads it is down (IA-008); null when it is up. */
  downSince: string | null;
}

/** A reading of the reader's firm, under the policies: one of another firm is not found. */
export async function readDocumentRead(
  claims: Claims,
  id: string,
): Promise<{ viewer: Viewer; read: DocumentRead | null }> {
  // Every reading task's moment in the same trip: three rows, and the reading's kind picks its own.
  const tasks = [...new Set(Object.values(READING_TASK))];
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<Omit<DocumentRead, "downSince">[]>`
          select status, reading, result, code from ai.document_reads where id = ${id}`,
        tx<{ task: string; down_since: Date | null }[]>`
          select task, api.ai_down_since(task) as down_since from unnest(${tasks}::text[]) as task`,
      ] as const,
  );
  const row = viewer.ok ? results[0][0] : undefined;
  if (!row) return { viewer, read: null };
  const down = row.status === "waiting" ? results[1].find((r) => r.task === READING_TASK[row.reading]) : undefined;
  return { viewer, read: { ...row, downSince: down?.down_since ? down.down_since.toISOString() : null } };
}
