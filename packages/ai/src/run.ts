// One run of a task, the one way every model call goes (docs/PLANO.md 4.7; parity IA-001). AI suggests and records:
// this never decides anything. It asks the store to reserve the run (the version in force, the content key, the
// firm's quota, the provider's health), calls the provider the version names, checks the answer against the version's
// schema, and hands back to the store what came of it. Two trips to the ledger per run: the reservation, and the end
// that records, prices and adds to the firm's day. The store is an interface on purpose: the run is never handed a
// database client (rule 5), only the three things it may do (reserve, read a version, finish), each about one firm.
import { createHash } from "node:crypto";

import { isStructuredOutputError, providerFailureCode } from "@onejur/ai/errors";
import { missingRequired } from "@onejur/ai/schema";
import type { AiEffort, AiProviderName, ChatMessage, ChatProvider, ChatUsage } from "@onejur/ai/types";

/** A version of a task's instructions, immutable once written: what a run reads, kept in memory by its id. */
export interface RunVersion {
  id: string;
  task: string;
  provider: AiProviderName;
  model: string;
  effort: AiEffort | null;
  maxTokens: number;
  systemPrompt: string;
  /** The answer's JSON Schema, an object at the root. */
  outputSchema: Record<string, unknown>;
}

/** Where a run is asked from: the lane of the worker, or a request a person watches. */
export type RunLane = "ai-interactive" | "ai-background" | "ai-batch" | "browser" | "request";

export interface ReserveInput {
  orgId: string;
  task: string;
  /** The module the work is of: a task the module's version pins reads the version that version names (IA-028). */
  moduleKey?: string | null;
  /** The module's version the work was opened under (a case's); none, or withdrawn, reads the latest published. */
  moduleVersion?: string | null;
  /** SHA-256 of the input, hex. The input itself is never handed to the store. */
  inputHash: string;
  lane: RunLane;
  jobId?: string | null;
  caseId?: string | null;
  subjectType?: string | null;
  subjectId?: string | null;
  requestedBy?: string | null;
}

/**
 * What became of an answer that came back, weighed against how the firm takes the task's decision: `approval` names
 * the row that waits for a person, and `shadow` says the task only watches. Either way the domain does not apply the
 * answer now: a decided approval brings it back through the kind of work the task names.
 */
export interface Weighed {
  approval: string | null;
  shadow: boolean;
}

export type Reserved =
  | { kind: "started"; runId: string; versionId: string }
  /** A run of the same firm, task, version and input already succeeded: its answer, as a run of its own at no cost. */
  | ({ kind: "replayed"; runId: string; replayOf: string; output: Record<string, unknown> } & Weighed)
  /** Will not start: an unknown task, no version in force, a lane the task does not allow, the quota for a person. */
  | { kind: "refused"; code: string }
  /** Not now: the provider is down, or the quota is spent for what nobody waits on. Waiting spends no attempt. */
  | { kind: "wait"; code: string; until: string };

export type RunStatus = "succeeded" | "failed" | "blocked";

export interface FinishInput {
  runId: string;
  status: RunStatus;
  output?: Record<string, unknown> | null;
  /** What the provider reported; absent when the call never reached it. */
  usage?: ChatUsage | null;
  errorCode?: string | null;
}

export interface Finished extends Weighed {
  /** The status the record kept: not the one asked for, when the run was already closed. */
  status: RunStatus;
  costUsdMicros: number;
  /** False when the model has no price: the cost is unknown, never zero. */
  priced: boolean;
}

export interface RunStore {
  reserve(input: ReserveInput): Promise<Reserved>;
  version(id: string): Promise<RunVersion | null>;
  finish(input: FinishInput): Promise<Finished>;
}

export interface RunRequest extends Omit<ReserveInput, "inputHash"> {
  /** What the model is given, hashed for the content key. */
  input: unknown;
  /** The messages, when the default (the input as JSON) is not it: a task with attachments. */
  messages?: ChatMessage[];
  /** The firm's stable content, cached as the second prefix. */
  firmPrefix?: string;
  signal?: AbortSignal;
}

export type RunResult =
  | ({
      kind: "finished";
      runId: string;
      output: Record<string, unknown>;
      costUsdMicros: number;
      priced: boolean;
    } & Weighed)
  | ({ kind: "replayed"; runId: string; replayOf: string; output: Record<string, unknown> } & Weighed)
  | { kind: "refused"; code: string }
  | { kind: "wait"; code: string; until: string }
  /** It started and gave no answer; recorded with this code. `retry` says whether another try could work. */
  | { kind: "failed"; runId: string; code: string; retry: boolean };

export interface RunDeps {
  store: RunStore;
  /** The provider for a name, or null when this environment has none for it (never another in its place). */
  provider: (name: AiProviderName) => ChatProvider | null;
}

/** JSON with every object's keys in order, so the same input always hashes the same. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, item]) => item !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(",")}}`;
}

/** The input's hash, with what the messages carry (attachments included), so two documents never share a key. */
export function hashInput(input: unknown, messages?: ChatMessage[], firmPrefix?: string): string {
  return createHash("sha256")
    .update(canonicalJson({ input, messages: messages ?? null, firmPrefix: firmPrefix ?? null }), "utf8")
    .digest("hex");
}

/** The versions read, by id: immutable, so never read twice by one process. */
const versions = new Map<string, RunVersion>();

async function versionOf(store: RunStore, id: string): Promise<RunVersion | null> {
  const known = versions.get(id);
  if (known) return known;
  const read = await store.version(id);
  if (read) {
    if (versions.size >= 500) versions.clear();
    versions.set(id, read);
  }
  return read;
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The name a task's structured output goes by to the provider ([a-zA-Z0-9_-], up to 64): a stand-in keys on it. */
export const schemaName = (task: string): string => task.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64);

/** Why a call produced no answer, and whether another try could work. */
function failureOf(error: unknown): { status: RunStatus; code: string; retry: boolean } {
  if (isStructuredOutputError(error)) {
    if (error.failure === "blocked") return { status: "blocked", code: "provider_blocked", retry: false };
    return { status: "failed", code: `output_${error.failure}`, retry: error.failure === "truncated" ? false : true };
  }
  const code = providerFailureCode(error);
  return { status: "failed", code, retry: code !== "provider_rejected" };
}

/** Runs one task for one firm and records it, whatever happens: every outcome is a value, and a started run is finished. */
export async function runTask(deps: RunDeps, request: RunRequest): Promise<RunResult> {
  const { input, messages: given, firmPrefix, signal, ...where } = request;
  const reserved = await deps.store.reserve({ ...where, inputHash: hashInput(input, given, firmPrefix) });
  if (reserved.kind !== "started") return reserved;

  const { runId } = reserved;
  const fail = async (status: RunStatus, code: string, usage: ChatUsage | null, retry: boolean): Promise<RunResult> => {
    await deps.store.finish({ runId, status, usage, errorCode: code });
    return { kind: "failed", runId, code, retry };
  };

  const version = await versionOf(deps.store, reserved.versionId);
  if (!version) return fail("failed", "version_missing", null, false);
  const provider = deps.provider(version.provider);
  if (!provider) return fail("failed", "provider_not_configured", null, false);

  const messages = given ?? [{ role: "user" as const, content: canonicalJson(input) }];
  const carries = (kind: "document" | "audio") =>
    messages.some((message) => (message.attachments ?? []).some((attachment) => attachment.kind === kind));
  // A model would answer about something it never saw: the run fails before the call instead.
  if (carries("document") && !provider.supportsDocuments(version.model)) {
    return fail("failed", "provider_cannot_read_documents", null, false);
  }
  if (carries("audio") && !provider.supportsAudio(version.model)) {
    return fail("failed", "provider_cannot_read_audio", null, false);
  }

  let usage: ChatUsage | null = null;
  let answer: unknown;
  try {
    answer = await provider.generateStructured(
      {
        model: version.model,
        systemPrompt: version.systemPrompt,
        ...(firmPrefix ? { firmPrefix } : {}),
        maxTokens: version.maxTokens,
        effort: version.effort,
      },
      messages,
      { name: schemaName(version.task), schema: version.outputSchema },
      (reported) => {
        usage = reported;
      },
      signal,
    );
  } catch (error) {
    const failure = failureOf(error);
    return fail(failure.status, failure.code, usage, failure.retry);
  }

  if (!isPlainObject(answer)) return fail("failed", "output_not_an_object", usage, true);
  if (missingRequired(version.outputSchema, answer).length > 0) return fail("failed", "output_incomplete", usage, true);

  const finished = await deps.store.finish({ runId, status: "succeeded", output: answer, usage });
  // Closed while the model answered (the job's lease ended and the run was closed as abandoned): no effect.
  if (finished.status !== "succeeded") return { kind: "failed", runId, code: "run_already_closed", retry: false };
  return {
    kind: "finished",
    runId,
    output: answer,
    costUsdMicros: finished.costUsdMicros,
    priced: finished.priced,
    approval: finished.approval,
    shadow: finished.shadow,
  };
}

/** For a test: forget the versions read. */
export function forgetVersions(): void {
  versions.clear();
}
