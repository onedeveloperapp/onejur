// The stand-ins (parity IA-003): a provider that answers from the schema with no network and no key, and a run store
// in memory with the rules of the database's (ai.runs, worker.ai_reserve and worker.ai_finish) that the run depends
// on. The app honours the provider only with AI_FAKE_PROVIDER=1 and never in production; its runs are recorded under
// the model "fake", which no price list charges.
import type { Finished, FinishInput, Reserved, ReserveInput, RunStore, RunVersion } from "@onejur/ai/run";
import { sampleOf } from "@onejur/ai/schema";
import {
  type AiProviderName,
  type CallConfig,
  type ChatMessage,
  type ChatProvider,
  type ChatUsage,
  reportUsage,
  type StructuredOutput,
  type UsageSink,
} from "@onejur/ai/types";

export const FAKE_MODEL = "fake";

export type FakeAnswer = (output: StructuredOutput, messages: ChatMessage[], config: CallConfig) => unknown;

export class FakeChatProvider implements ChatProvider {
  readonly name: AiProviderName;
  /** Every structured call, in order. */
  readonly calls: { config: CallConfig; messages: ChatMessage[]; output: StructuredOutput }[] = [];
  private readonly answer: FakeAnswer | null;
  private failures: unknown[] = [];
  readsDocuments = true;
  readsAudio = true;
  /** What check() answers. */
  account: { ok: true } | { ok: false; code: string } = { ok: true };

  constructor(name: AiProviderName = "anthropic", answer: FakeAnswer | null = null) {
    this.name = name;
    this.answer = answer;
  }

  /** The next call throws this instead of answering (a provider down, a refusal). */
  failNextWith(error: unknown): void {
    this.failures.push(error);
  }

  supportsAudio(): boolean {
    return this.readsAudio;
  }

  supportsDocuments(): boolean {
    return this.readsDocuments;
  }

  async generateStructured(
    config: CallConfig,
    messages: ChatMessage[],
    output: StructuredOutput,
    onUsage: UsageSink,
  ): Promise<unknown> {
    this.calls.push({ config, messages, output });
    const failure = this.failures.shift();
    if (failure !== undefined) throw failure;
    const answer = this.answer ? this.answer(output, messages, config) : sampleOf(output.schema);
    reportUsage(onUsage, usageOf(config, messages, JSON.stringify(answer), this.calls.length));
    return answer;
  }

  async *streamText(config: CallConfig, messages: ChatMessage[], onUsage: UsageSink): AsyncGenerator<string> {
    const text = "Resposta do provedor de teste.";
    reportUsage(onUsage, usageOf(config, messages, text, 1));
    yield text;
  }

  async check(): Promise<{ ok: true } | { ok: false; code: string }> {
    return this.account;
  }
}

/**
 * Roughly four characters a token: a cost that is stable and not zero. The instructions are a cache write on the first
 * call and a read after it, as the cached prefix is at the provider, so the ledger's cache columns are exercised.
 */
function usageOf(config: CallConfig, messages: ChatMessage[], answer: string, call: number): ChatUsage {
  const prefix = Math.ceil((config.systemPrompt.length + (config.firmPrefix?.length ?? 0)) / 4);
  const variable = Math.ceil(messages.reduce((sum, message) => sum + message.content.length, 0) / 4);
  return {
    tokensIn: variable,
    tokensOut: Math.ceil(answer.length / 4),
    cacheReadTokensIn: call > 1 ? prefix : 0,
    cacheWriteTokensIn: call > 1 ? 0 : prefix,
    model: FAKE_MODEL,
  };
}

interface StoredRun extends ReserveInput {
  runId: string;
  versionId: string;
  status: "running" | "succeeded" | "failed" | "blocked";
  output: Record<string, unknown> | null;
  usage: ChatUsage | null;
  errorCode: string | null;
}

/** Dollars per million tokens: input, output, cache read, cache write. */
export type FakePrice = [number, number, number, number];

/**
 * The store in memory. A task has one version in force; the same firm, task, version and input that succeeded is the
 * answer before any call; a provider marked down makes the run wait; a run is finished once; and a priced model costs
 * its tokens, cache included, in micros of a dollar.
 */
export class FakeRunStore implements RunStore {
  readonly runs: StoredRun[] = [];
  readonly versions: Map<string, RunVersion>;
  /** The version in force of each task. */
  readonly inForce: Map<string, string>;
  readonly prices: Map<string, FakePrice>;
  readonly down = new Set<AiProviderName>();
  /** The tasks whose answers wait for a person in every firm (as a firm's choice of approval would have it). */
  readonly waits = new Set<string>();
  /** The tasks that only watch. */
  readonly shadows = new Set<string>();
  /** The approvals opened, by run. */
  readonly approvals = new Map<string, string>();
  private sequence = 0;

  constructor(versions: RunVersion[], prices: Record<string, FakePrice> = {}) {
    this.versions = new Map(versions.map((version) => [version.id, version]));
    this.inForce = new Map(versions.map((version) => [version.task, version.id]));
    this.prices = new Map(Object.entries(prices));
  }

  async reserve(input: ReserveInput): Promise<Reserved> {
    const versionId = this.inForce.get(input.task);
    if (!versionId) return { kind: "refused", code: "task_unknown" };
    const done = this.runs.find(
      (run) =>
        run.orgId === input.orgId &&
        run.task === input.task &&
        run.versionId === versionId &&
        run.inputHash === input.inputHash &&
        run.status === "succeeded" &&
        run.output,
    );
    if (done?.output) {
      const runId = this.nextId("run");
      this.runs.push({
        ...input,
        runId,
        versionId,
        status: "succeeded",
        output: done.output,
        usage: null,
        errorCode: null,
      });
      return { kind: "replayed", runId, replayOf: done.runId, output: done.output, ...this.weigh(runId, input.task) };
    }
    const version = this.versions.get(versionId);
    if (version && this.down.has(version.provider)) {
      return { kind: "wait", code: "provider_down", until: new Date(Date.now() + 300_000).toISOString() };
    }
    const runId = this.nextId("run");
    this.runs.push({ ...input, runId, versionId, status: "running", output: null, usage: null, errorCode: null });
    return { kind: "started", runId, versionId };
  }

  private nextId(prefix: string): string {
    this.sequence += 1;
    return `${prefix}-${this.sequence}`;
  }

  /** Whether an answer that came back waits for a person (worker.ai_finish and private.ai_wait). */
  private weigh(runId: string, task: string): { approval: string | null; shadow: boolean } {
    const shadow = this.shadows.has(task);
    if (shadow || !this.waits.has(task)) return { approval: null, shadow };
    const approval = this.nextId("approval");
    this.approvals.set(runId, approval);
    return { approval, shadow };
  }

  async version(id: string): Promise<RunVersion | null> {
    return this.versions.get(id) ?? null;
  }

  /** What the end of a job's lease does to its run: closed as failed, "abandoned". */
  abandon(runId: string): void {
    const run = this.runs.find((entry) => entry.runId === runId);
    if (run?.status === "running") Object.assign(run, { status: "failed", errorCode: "abandoned" });
  }

  async finish(input: FinishInput): Promise<Finished> {
    const run = this.runs.find((entry) => entry.runId === input.runId);
    if (!run) throw new Error("run_not_found");
    const usage = input.usage ?? null;
    const price = usage ? this.prices.get(usage.model) : undefined;
    const cost =
      usage && price
        ? Math.round(
            usage.tokensIn * price[0] +
              usage.tokensOut * price[1] +
              usage.cacheReadTokensIn * price[2] +
              usage.cacheWriteTokensIn * price[3],
          )
        : 0;
    if (run.status !== "running") {
      run.usage ??= usage;
      return { status: run.status, costUsdMicros: cost, priced: Boolean(price), approval: null, shadow: false };
    }
    if (input.errorCode === "provider_account") {
      const version = this.versions.get(run.versionId);
      if (version) this.down.add(version.provider);
    }
    Object.assign(run, {
      status: input.status,
      output: input.status === "succeeded" ? (input.output ?? null) : null,
      usage,
      errorCode: input.status === "succeeded" ? null : (input.errorCode ?? "failed"),
    });
    const weighed =
      input.status === "succeeded"
        ? this.weigh(run.runId, run.task)
        : { approval: null, shadow: this.shadows.has(run.task) };
    return { status: input.status, costUsdMicros: cost, priced: Boolean(price), ...weighed };
  }
}
