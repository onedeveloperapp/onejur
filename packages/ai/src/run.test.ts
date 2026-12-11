// One run against the store in memory: the two trips, the content key that never pays twice, the provider's pause
// that spends no attempt, and the outcomes as values.
import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";

import { StructuredOutputError } from "./errors.ts";
import { FakeChatProvider, FakeRunStore } from "./fake.ts";
import { canonicalJson, forgetVersions, hashInput, runTask, type RunStore, type RunVersion } from "./run.ts";

const VERSION: RunVersion = {
  id: "v-1",
  task: "caso.documento.leitura",
  provider: "anthropic",
  model: "claude-haiku-5-5",
  effort: "low",
  maxTokens: 1024,
  systemPrompt: "Você lê um documento.",
  outputSchema: {
    type: "object",
    required: ["tipo"],
    properties: { tipo: { type: "string", enum: ["rg", "cnh"] } },
    additionalProperties: false,
  },
};

const ORG = "00000000-0000-4000-8000-0000000000a1";
const request = { orgId: ORG, task: VERSION.task, lane: "ai-interactive" as const, input: { arquivo: "f-1" } };

/** A store that counts its trips. */
function counting(store: FakeRunStore): RunStore & { trips: string[] } {
  const trips: string[] = [];
  return {
    trips,
    reserve: (input) => (trips.push("reserve"), store.reserve(input)),
    version: (id) => (trips.push("version"), store.version(id)),
    finish: (input) => (trips.push("finish"), store.finish(input)),
  };
}

let provider: FakeChatProvider;
let store: FakeRunStore;

beforeEach(() => {
  forgetVersions();
  provider = new FakeChatProvider();
  // fake: $1 in, $2 out, $0.10 cache read, $1.25 cache write per million: micros per token are the same numbers.
  store = new FakeRunStore([VERSION], { fake: [1, 2, 0.1, 1.25] });
});

describe("a run", () => {
  it("finishes with the answer, priced, in two trips to the ledger (the version read once per process)", async () => {
    const trips = counting(store);
    const result = await runTask({ store: trips, provider: () => provider }, request);
    assert.equal(result.kind, "finished");
    assert.deepEqual(result.kind === "finished" && result.output, { tipo: "rg" });
    assert.equal(result.kind === "finished" && result.priced, true);
    assert.deepEqual(trips.trips, ["reserve", "version", "finish"]);

    const again = counting(store);
    await runTask({ store: again, provider: () => provider }, { ...request, input: { arquivo: "f-2" } });
    assert.deepEqual(again.trips, ["reserve", "finish"], "an immutable version is never read twice");
  });

  it("never pays twice for the same firm, task, version and input: a new reservation is the first answer", async () => {
    await runTask({ store, provider: () => provider }, request);
    const replay = await runTask({ store, provider: () => provider }, request);
    assert.equal(replay.kind, "replayed");
    assert.deepEqual(replay.kind === "replayed" && replay.output, { tipo: "rg" });
    assert.equal(provider.calls.length, 1, "zero paid calls repeated");
    const other = await runTask(
      { store, provider: () => provider },
      { ...request, orgId: "00000000-0000-4000-8000-0000000000b2" },
    );
    assert.equal(other.kind, "finished", "another firm's identical input is its own run (D29)");
  });

  it("says when an answer waits for a person or only watches, and a replay is weighed as a run of its own", async () => {
    store.waits.add(VERSION.task);
    const first = await runTask({ store, provider: () => provider }, request);
    assert.equal(first.kind === "finished" && typeof first.approval, "string", "the answer waits: not applied now");
    const replay = await runTask({ store, provider: () => provider }, request);
    assert.equal(replay.kind, "replayed");
    if (replay.kind !== "replayed" || first.kind !== "finished") return;
    assert.equal(replay.replayOf, first.runId);
    assert.notEqual(replay.runId, first.runId, "a run of its own");
    assert.ok(replay.approval && replay.approval !== first.approval, "it waits like any answer");

    store.waits.clear();
    store.shadows.add(VERSION.task);
    const watched = await runTask({ store, provider: () => provider }, { ...request, input: { arquivo: "f-9" } });
    assert.deepEqual(watched.kind === "finished" && [watched.approval, watched.shadow], [null, true]);
  });

  it("prices the cache's reads and writes", async () => {
    await runTask({ store, provider: () => provider }, request);
    await runTask({ store, provider: () => provider }, { ...request, input: { arquivo: "f-3" } });
    const [first, second] = store.runs;
    assert.ok(first!.usage!.cacheWriteTokensIn > 0 && first!.usage!.cacheReadTokensIn === 0);
    assert.ok(second!.usage!.cacheReadTokensIn > 0 && second!.usage!.cacheWriteTokensIn === 0);
  });

  it("refuses a task with no version in force, and records nothing", async () => {
    const result = await runTask({ store, provider: () => provider }, { ...request, task: "tarefa.inexistente" });
    assert.deepEqual(result, { kind: "refused", code: "task_unknown" });
    assert.equal(store.runs.length, 0);
  });

  it("is a recorded failure, never another provider, where this environment has none for the version's", async () => {
    const result = await runTask({ store, provider: () => null }, request);
    assert.equal(result.kind === "failed" && result.code, "provider_not_configured");
    assert.equal(store.runs[0]!.status, "failed");
  });

  it("fails before the call a document the provider cannot read", async () => {
    provider.readsDocuments = false;
    const result = await runTask(
      { store, provider: () => provider },
      {
        ...request,
        messages: [
          {
            role: "user",
            content: "leia",
            attachments: [{ kind: "document", mime: "application/pdf", dataBase64: "JVBERi0=" }],
          },
        ],
      },
    );
    assert.equal(result.kind === "failed" && result.code, "provider_cannot_read_documents");
    assert.equal(provider.calls.length, 0);
  });

  it("records a refusal as blocked and an answer without its keys as incomplete", async () => {
    provider.failNextWith(new StructuredOutputError("blocked", "anthropic", "refusal"));
    const blocked = await runTask({ store, provider: () => provider }, request);
    assert.deepEqual(blocked.kind === "failed" && [blocked.code, blocked.retry], ["provider_blocked", false]);
    assert.equal(store.runs[0]!.status, "blocked");

    const partial = new FakeChatProvider("anthropic", () => ({ outra: 1 }));
    const incomplete = await runTask({ store, provider: () => partial }, { ...request, input: { arquivo: "f-9" } });
    assert.equal(incomplete.kind === "failed" && incomplete.code, "output_incomplete");
  });

  it("marks the provider down on an account refusal, so the next reservation waits and spends no attempt", async () => {
    provider.failNextWith(Object.assign(new Error("Your credit balance is too low"), { status: 400 }));
    const refused = await runTask({ store, provider: () => provider }, request);
    assert.equal(refused.kind === "failed" && refused.code, "provider_account");
    const next = await runTask({ store, provider: () => provider }, { ...request, input: { arquivo: "f-4" } });
    assert.equal(next.kind, "wait");
    assert.equal(provider.calls.length, 1);
  });

  it("takes no effect when the run was closed while the model answered", async () => {
    const closing: RunStore = {
      reserve: (input) => store.reserve(input),
      version: (id) => store.version(id),
      finish: async (input) => {
        store.abandon(input.runId);
        return store.finish(input);
      },
    };
    const result = await runTask({ store: closing, provider: () => provider }, request);
    assert.equal(result.kind === "failed" && result.code, "run_already_closed");
  });
});

describe("the content key", () => {
  it("hashes the same input the same, whatever the order of its keys, and tells attachments apart", () => {
    assert.equal(canonicalJson({ b: 1, a: [2, { d: 3, c: 4 }] }), '{"a":[2,{"c":4,"d":3}],"b":1}');
    assert.equal(hashInput({ b: 1, a: 2 }), hashInput({ a: 2, b: 1 }));
    const pdf = (data: string) => [
      {
        role: "user" as const,
        content: "leia",
        attachments: [{ kind: "document" as const, mime: "application/pdf", dataBase64: data }],
      },
    ];
    assert.notEqual(hashInput({}, pdf("AAAA")), hashInput({}, pdf("BBBB")));
    assert.match(hashInput({}), /^[0-9a-f]{64}$/);
  });
});
