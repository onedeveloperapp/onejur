// The AI layer's executor in the app (docs/PLANO.md 4.7; parity IA-001 to IA-003): @onejur/ai's run, with its store
// over the database's definer functions (worker.ai_reserve, worker.ai_version, worker.ai_finish; grants/ai/executor.sql)
// and its providers: Anthropic with ANTHROPIC_API_KEY, Gemini with GEMINI_API_KEY (what a model hears, D26), or, where
// AI_FAKE_PROVIDER=1 outside production and only for a firm whose simulators the operator keeps on (the user,
// 2026-12-16), the stand-in that answers every task from its version's schema (a person's identity or proof of
// address with an invented person, ai-stand-in.ts), recorded under the model "fake". A version whose provider this
// environment does not have fails recorded as provider_not_configured: another provider is never put in its place,
// and a real firm's work is never answered by the stand-in.
// This module alone reads the key and never hands it out; the run is never given a database client (rule 5).
import {
  type AiProviderName,
  type ChatProvider,
  type Finished,
  type FinishInput,
  type Reserved,
  type ReserveInput,
  runTask,
  type RunRequest,
  type RunResult,
  type RunStore,
  type RunVersion,
} from "@onejur/ai";
import { FakeChatProvider } from "@onejur/ai/fake";
import { AnthropicProvider } from "@onejur/ai/providers/anthropic";
import { GeminiProvider } from "@onejur/ai/providers/gemini";
import type { Sql } from "postgres";
import { standInAnswer } from "./ai-stand-in.ts";
import { firmSimulated, isProduction, standIn } from "./stand-in.ts";
import { DeferError, type JobContext } from "./worker/types.ts";

type Json = Parameters<Sql["json"]>[0];

interface ReservedRow {
  kind: Reserved["kind"];
  run_id?: string;
  version_id?: string;
  output?: Record<string, unknown>;
  code?: string;
  until?: string;
  replay_of?: string;
  approval?: string | null;
  shadow?: boolean;
}

interface VersionRow {
  id: string;
  task: string;
  provider: AiProviderName;
  model: string;
  effort: RunVersion["effort"];
  max_tokens: number;
  system_prompt: string;
  output_schema: Record<string, unknown>;
}

/** The store of a run over the worker's pool (app_worker): one statement per trip. */
export class SqlRunStore implements RunStore {
  private readonly sql: Sql;

  constructor(sql: Sql) {
    this.sql = sql;
  }

  async reserve(input: ReserveInput): Promise<Reserved> {
    const [row] = await this.sql<{ r: ReservedRow }[]>`
      select worker.ai_reserve(${input.orgId}, ${input.task}, ${input.inputHash}, ${input.lane},
        ${input.moduleKey ?? null}, ${input.jobId ?? null}, ${input.caseId ?? null}, ${input.subjectType ?? null},
        ${input.subjectId ?? null}, ${input.requestedBy ?? null}, ${input.moduleVersion ?? null}) as r`;
    const r = row?.r;
    if (!r) return { kind: "refused", code: "reserve_failed" };
    if (r.kind === "started") return { kind: "started", runId: r.run_id!, versionId: r.version_id! };
    if (r.kind === "replayed") {
      return {
        kind: "replayed",
        runId: r.run_id!,
        replayOf: r.replay_of!,
        output: r.output ?? {},
        approval: r.approval ?? null,
        shadow: r.shadow === true,
      };
    }
    if (r.kind === "wait") return { kind: "wait", code: r.code ?? "wait", until: r.until! };
    return { kind: "refused", code: r.code ?? "refused" };
  }

  async version(id: string): Promise<RunVersion | null> {
    const [row] = await this.sql<{ v: VersionRow | null }[]>`select worker.ai_version(${id}) as v`;
    const v = row?.v;
    if (!v) return null;
    return {
      id: v.id,
      task: v.task,
      provider: v.provider,
      model: v.model,
      effort: v.effort,
      maxTokens: v.max_tokens,
      systemPrompt: v.system_prompt,
      outputSchema: v.output_schema,
    };
  }

  async finish(input: FinishInput): Promise<Finished> {
    const u = input.usage ?? null;
    const [row] = await this.sql<
      {
        f: {
          status: Finished["status"];
          cost_usd_micros: number;
          priced: boolean;
          approval: string | null;
          shadow: boolean | null;
        };
      }[]
    >`
      select worker.ai_finish(${input.runId}, ${input.status},
        ${input.output ? this.sql.json(input.output as Json) : null}, ${input.errorCode ?? null}, ${u?.model ?? null},
        ${u?.tokensIn ?? null}, ${u?.tokensOut ?? null}, ${u?.cacheReadTokensIn ?? null},
        ${u?.cacheWriteTokensIn ?? null}) as f`;
    const f = row!.f;
    return {
      status: f.status,
      costUsdMicros: Number(f.cost_usd_micros),
      priced: f.priced,
      approval: f.approval ?? null,
      shadow: f.shadow === true,
    };
  }
}

const shared = globalThis as typeof globalThis & { __onejurFakeAi?: FakeChatProvider };
let anthropic: AnthropicProvider | null = null;
let gemini: GeminiProvider | null = null;

/**
 * The stand-in, one per process, or null where it is not offered: each task answered from its schema, a person's
 * document read as an invented person (ai-stand-in.ts).
 */
export function fakeAi(): FakeChatProvider | null {
  if (!standIn("AI_FAKE_PROVIDER")) return null;
  shared.__onejurFakeAi ??= new FakeChatProvider("anthropic", standInAnswer);
  return shared.__onejurFakeAi;
}

/** Only the seam tests put a provider of their own; null goes back to the environment's. */
let override: ((name: AiProviderName) => ChatProvider | null) | null = null;
export function setAiProviders(providers: ((name: AiProviderName) => ChatProvider | null) | null): void {
  override = providers;
}

/** The provider a version names by the key this environment holds, or null with none. */
function keyProvider(name: AiProviderName): ChatProvider | null {
  if (name === "anthropic") {
    const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
    if (!apiKey) return null;
    anthropic ??= new AnthropicProvider({ apiKey });
    return anthropic;
  }
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  gemini ??= new GeminiProvider({ apiKey });
  return gemini;
}

/**
 * The provider a version names for the platform's own check of a provider marked down (ai.provider_check): the key's,
 * never the stand-in, which is never down.
 */
export function aiProvider(name: AiProviderName): ChatProvider | null {
  if (override) return override(name);
  return keyProvider(name);
}

/**
 * The providers of a firm's runs: the stand-in where it is offered, for a firm on its simulators (`simulated`, its
 * switch as firmSimulated reads it); the key's for every other firm.
 */
export function firmAiProviders(simulated: boolean): (name: AiProviderName) => ChatProvider | null {
  return (name) => {
    if (override) return override(name);
    return (simulated ? fakeAi() : null) ?? keyProvider(name);
  };
}

/**
 * Tells the database which providers' keys the worker of production holds (never the keys): the console says it
 * beside each provider's health and refuses a version of a provider production has no key for. Elsewhere it says
 * nothing, so a machine with no key blocks nobody. Answers whether it reported.
 */
export async function announceAiKeys(sql: Sql): Promise<boolean> {
  if (!isProduction()) return false;
  const keys = {
    anthropic: Boolean(process.env.ANTHROPIC_API_KEY?.trim()),
    gemini: Boolean(process.env.GEMINI_API_KEY?.trim()),
  };
  await sql`select worker.ai_provider_keys(${sql.json(keys)}::jsonb)`;
  return true;
}

export type JobRunRequest = Omit<RunRequest, "lane" | "jobId" | "signal" | "orgId"> & { orgId?: string };

/**
 * Runs a task inside a job of an AI lane: the job's firm, lane and id go on the run, and the job's deadline stops the
 * call. A run that must wait (the provider down, the month's quota where nobody waits) defers the job without spending
 * its attempt, so the handler meets only a value it acts on: finished, replayed, refused or failed.
 */
export async function runForJob(
  ctx: JobContext,
  request: JobRunRequest,
): Promise<Exclude<RunResult, { kind: "wait" }>> {
  const orgId = request.orgId ?? ctx.job.org_id;
  if (!orgId) return { kind: "refused", code: "firm_missing" };
  const lane = ctx.job.lane as RunRequest["lane"];
  const simulated = await firmSimulated(ctx.sql, orgId);
  const result = await runTask(
    { store: new SqlRunStore(ctx.sql), provider: firmAiProviders(simulated) },
    { ...request, orgId, lane, jobId: ctx.job.id, signal: ctx.signal },
  );
  if (result.kind === "wait") throw new DeferError(result.code, new Date(result.until));
  // The platform's account refused (the provider is now marked down): the work waits for the check, like the next ones.
  if (result.kind === "failed" && result.code === "provider_account") {
    throw new DeferError("provider_down", new Date(Date.now() + 5 * 60_000));
  }
  return result;
}
