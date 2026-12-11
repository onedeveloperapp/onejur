// The firm's profile written by the worker against the embedded database (parity ID-035): saving how the firm works
// owes the first writing, the job writes it through the executor with the stand-in, and the draft lands with its
// three examples, on the record of OneJur's work, while the writing goes; the model reads what the firm told and never
// the job's id; an answer with no example fails the writing with its code and writes no version. Run by
// npm run test:costura, which gives EMBEDDED_DB_URL.
import { FakeChatProvider } from "@onejur/ai/fake";
import { forgetVersions } from "@onejur/ai";
import postgres, { type Sql } from "postgres";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { setAiProviders } from "../../../infra/ai.ts";
import { startWorker, type RunningWorker } from "../../../infra/worker/runtime.ts";
import { handlers } from "./handlers.ts";

const url = process.env.EMBEDDED_DB_URL;
const asWorker = { connection: { options: "-c role=app_worker" } } as const;

describe.skipIf(!url)("the firm's profile", () => {
  let admin: Sql;
  let work: Sql;
  let session: Sql;
  const running: RunningWorker[] = [];

  beforeAll(async () => {
    admin = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
    work = postgres(url ?? "", { max: 3, prepare: false, onnotice: () => {}, ...asWorker });
    session = postgres(url ?? "", { max: 2, prepare: false, onnotice: () => {}, ...asWorker });
  });

  afterEach(async () => {
    for (const worker of running.splice(0)) await worker.stop(5_000).catch(() => {});
    setAiProviders(null);
    await admin`delete from ops.jobs where kind = 'core.personality'`;
  });

  afterAll(async () => {
    await work.end({ timeout: 5 });
    await session.end({ timeout: 5 });
    await admin.end({ timeout: 5 });
  });

  async function until<T>(read: () => Promise<T>, done: (value: T) => boolean): Promise<T> {
    const deadline = Date.now() + 10_000;
    for (;;) {
      const value = await read();
      if (done(value) || Date.now() > deadline) return value;
      await new Promise((r) => setTimeout(r, 50));
    }
  }

  /** A firm of its own that said how it works, its first writing owed as save_operation owes it. */
  async function firmThatWorks(name: string): Promise<{ firm: string; person: string }> {
    const [person] = await admin<{ id: string }[]>`select tests.person(${`perfil.${name}`}) as id`;
    const [firm] = await admin<
      { id: string }[]
    >`select tests.firm(${`Escritório Perfil ${name}`}, ${person!.id}) as id`;
    await admin`
      insert into core.firm_operation (org_id, states, channels, hours_from, hours_to, saturdays, answered_at)
      values (${firm!.id}, '{GO}', '{indicacao}', '08:00', '18:00', false, now())
      on conflict (org_id) do update set answered_at = now()`;
    await admin`select private.personality_first(${firm!.id}::uuid, ${person!.id}::uuid)`;
    return { firm: firm!.id, person: person!.id };
  }

  async function worker(fake: FakeChatProvider) {
    const handler = handlers["core.personality"];
    if (!handler) throw new Error("core.personality has no handler");
    forgetVersions();
    setAiProviders(() => fake);
    running.push(
      await startWorker({
        process: "t-perfil",
        lanes: ["ai-interactive"],
        kinds: [
          {
            kind: "core.personality",
            lane: "ai-interactive",
            trigger: "E",
            leaseSeconds: 60,
            maxAttempts: 3,
            backoffSeconds: [1],
            handler,
          },
        ],
        work,
        session,
        tickMs: 60_000,
      }),
    );
  }

  it("writes the first draft with three examples, on the record of OneJur's work", async () => {
    const fake = new FakeChatProvider();
    await worker(fake);
    const { firm } = await firmThatWorks("a");
    const draft = await until(
      async () => {
        const [row] = await admin<{ version: number; examples: number; run: boolean }[]>`
          select version, jsonb_array_length(examples) as examples, run_id is not null as run
          from core.firm_personalities where org_id = ${firm} and status = 'draft'`;
        return row;
      },
      (row) => row !== undefined,
    );
    expect(draft).toEqual({ version: 1, examples: 3, run: true });
    const [left] = await admin<{ writings: number; work: number; audit: number }[]>`
      select (select count(*)::int from core.personality_writings where org_id = ${firm}) as writings,
             (select count(*)::int from ops.work_ledger
              where org_id = ${firm} and kind = 'core.personality_written') as work,
             (select count(*)::int from ops.audit_events
              where org_id = ${firm} and action = 'core.personality_written') as audit`;
    expect(left).toEqual({ writings: 0, work: 1, audit: 1 });
    // What the model read is what the firm told: its operation, and no job id.
    const told = JSON.parse(fake.calls[0]?.messages[0]?.content as string) as Record<string, unknown>;
    expect(Object.keys(told).sort()).toEqual(["escritorio", "pedido_de_mudanca", "perfil_anterior", "site"]);
    expect((told.escritorio as { estados: string[] }).estados).toEqual(["GO"]);
  });

  it("fails the writing with its code when the answer brings no example, and writes no version", async () => {
    const fake = new FakeChatProvider("anthropic", (output) => {
      const schema = output.schema as { required: string[] };
      return Object.fromEntries(
        schema.required.map((key) => [
          key,
          key === "exemplos" || key === "areas" || key === "evitar"
            ? []
            : key === "apresentacao"
              ? { nome: "Escritório", sobre: "", cidades: [] }
              : key === "tratamento"
                ? "voce"
                : key === "tom"
                  ? "proximo"
                  : key === "tamanho"
                    ? "curtas"
                    : "",
        ]),
      );
    });
    await worker(fake);
    const { firm } = await firmThatWorks("b");
    const writing = await until(
      async () => {
        const [row] = await admin<{ status: string; code: string | null }[]>`
          select status, code from core.personality_writings where org_id = ${firm}`;
        return row;
      },
      (row) => row?.status === "failed",
    );
    expect(writing).toEqual({ status: "failed", code: "output_unreadable" });
    const [versions] = await admin<{ n: number }[]>`
      select count(*)::int as n from core.firm_personalities where org_id = ${firm}`;
    expect(versions?.n).toBe(0);
  });
});
