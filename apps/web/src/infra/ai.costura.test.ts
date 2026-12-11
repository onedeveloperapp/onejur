// The executor end to end against the embedded database (docs/PLANO.md F2, "Testes e orçamentos"; parity IA-001 to
// IA-008): a run through the worker's store and the stand-in provider takes at most two trips to the ledger once its
// version is in memory; a new reservation of the same content pays nothing; a job whose provider refused the
// platform's account is deferred without spending its attempt, the provider marked down and its check asked; the
// answer of a firm that has a person decide comes back waiting for one, with its line of attention; and the output
// contract of every task in force is met by the stand-in's answer (lesson of 0294); and the executor's check the
// operator asked for runs in the firm its row names, by the domain's own handler, and finishes its row once; and a
// document a person sent is read with its bytes attached, and its row keeps only what passed the form's checks; a
// Word document of the firm goes as its words, and fills what the firm's record lacks (ID-023).
import { FakeChatProvider } from "@onejur/ai/fake";
import { FakeObjectStore } from "@onejur/storage/fake";
import { randomUUID } from "node:crypto";
import { strToU8, zipSync } from "fflate";
import { forgetVersions, missingRequired, runTask } from "@onejur/ai";
import postgres, { type Sql } from "postgres";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { handlers as iaHandlers } from "../domains/ia/work/handlers.ts";
import { runForJob, setAiProviders, SqlRunStore } from "./ai.ts";
import { replaceObjectStore } from "./storage.ts";
import { startWorker, type RunningWorker } from "./worker/runtime.ts";
import type { WorkerKind } from "./worker/types.ts";

const url = process.env.EMBEDDED_DB_URL;
const asWorker = { connection: { options: "-c role=app_worker" } } as const;
const TASK = "caso.documento.leitura";

describe.skipIf(!url)("the AI executor", () => {
  let admin: Sql;
  let work: Sql;
  let session: Sql;
  let firmA: string;
  let firmB: string;
  let fake: FakeChatProvider;
  const running: RunningWorker[] = [];
  const results: unknown[] = [];

  beforeAll(async () => {
    admin = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
    work = postgres(url ?? "", { max: 3, prepare: false, onnotice: () => {}, ...asWorker });
    session = postgres(url ?? "", { max: 2, prepare: false, onnotice: () => {}, ...asWorker });
    const [people] = await admin`select tests.person('ia.a') as a, tests.person('ia.b') as b`;
    const [firms] = await admin`
      select tests.firm('Escritório IA A', ${people!.a}) as a, tests.firm('Escritório IA B', ${people!.b}) as b`;
    firmA = firms!.a;
    firmB = firms!.b;
    await admin`
      insert into ops.job_kinds (kind, lane, trigger, lease_seconds, max_attempts, backoff_seconds)
      values ('tests.leitura', 'ai-interactive', 'E', 60, 3, '{1}') on conflict (kind) do nothing`;
  });

  beforeEach(() => {
    fake = new FakeChatProvider();
    setAiProviders(() => fake);
    forgetVersions();
    results.length = 0;
  });

  afterEach(async () => {
    for (const worker of running.splice(0)) await worker.stop(5_000).catch(() => {});
    setAiProviders(null);
    replaceObjectStore(null);
    await admin`update ai.provider_health set down_since = null, last_code = null`;
    await admin`delete from ops.jobs where kind in ('tests.leitura', 'ai.provider_check', 'ai.check', 'ai.document_read')`;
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

  /** A worker of one kind that reads a document through the executor. */
  async function worker() {
    const kind: WorkerKind = {
      kind: "tests.leitura",
      lane: "ai-interactive",
      trigger: "E",
      leaseSeconds: 60,
      maxAttempts: 3,
      backoffSeconds: [1],
      handler: async (ctx) => {
        results.push(
          await runForJob(ctx, { task: TASK, input: ctx.job.payload, subjectType: "file", subjectId: ctx.job.key }),
        );
      },
    };
    running.push(
      await startWorker({ process: "t-ia", lanes: ["ai-interactive"], kinds: [kind], work, session, tickMs: 60_000 }),
    );
  }

  it("runs the executor's check in the firm its row names, and finishes the row once", async () => {
    const handler = iaHandlers["ai.check"];
    if (!handler) throw new Error("ai.check has no handler");
    const kind: WorkerKind = {
      kind: "ai.check",
      lane: "ai-interactive",
      trigger: "E",
      leaseSeconds: 60,
      maxAttempts: 2,
      backoffSeconds: [1],
      handler,
    };
    running.push(
      await startWorker({
        process: "t-ia-check",
        lanes: ["ai-interactive"],
        kinds: [kind],
        work,
        session,
        tickMs: 60_000,
      }),
    );
    // The operator who asks belongs to no firm: the run is the platform's, never a request of someone of the firm.
    const [operator] = await admin<{ id: string }[]>`select tests.person('ia.operador') as id`;
    const [check] = await admin<{ id: string }[]>`
      insert into ai.checks (org_id, requested_by) values (${firmB}, ${operator!.id}) returning id`;
    await admin`select private.enqueue('ai.check', ${check!.id}, null, '{}'::jsonb)`;
    const row = await until(
      async () => {
        const [found] = await admin<
          { status: string; run_org: string | null; run_task: string | null; run_by: string | null }[]
        >`
          select c.status, r.org_id as run_org, r.task as run_task, r.requested_by as run_by
          from ai.checks c left join ai.runs r on r.id = c.run_id where c.id = ${check!.id}`;
        return found;
      },
      (found) => found?.status !== "waiting",
    );
    expect(row).toEqual({ status: "done", run_org: firmB, run_task: "plataforma.verificacao", run_by: null });
    expect(fake.calls.length).toBe(1);
  });

  it("reads a document with its bytes attached, and keeps only what passed the form's checks", async () => {
    const handler = iaHandlers["ai.document_read"];
    if (!handler) throw new Error("ai.document_read has no handler");
    // An invented person: the CPF's check digit is wrong on purpose, so the rule leaves it out.
    fake = new FakeChatProvider("anthropic", () => ({
      confere_tipo: "sim",
      tipo_identificado: "RG",
      legivel: true,
      nome_no_documento: "MARIA DA SILVA",
      dados_lidos: {
        nome_completo: "Maria da Silva",
        cpf: "529.982.247-24",
        data_nascimento: "1990-04-30",
        nacionalidade: "Brasileira",
        cep: "",
        logradouro: "",
        numero: "",
        complemento: "",
        bairro: "",
        cidade: "",
        uf: "",
      },
      trechos: [],
      observacoes: "",
      // The same answer read as a paper of the firm: its e-mail is in the paper's words, its telephone is not.
      do_escritorio: "sim",
      dados_do_escritorio: {
        cep: "",
        logradouro: "",
        numero: "",
        complemento: "",
        bairro: "",
        cidade: "",
        uf: "",
        email: "contato@exemplo.test",
        telefone: "(62) 3000-0001",
        oab_sociedade_uf: "GO",
        oab_sociedade_numero: "1234",
        cnpj: "",
      },
    }));
    setAiProviders(() => fake);
    // A firm of its own, so its run counts in no other test's day.
    const [person] = await admin<{ id: string }[]>`select tests.person('ia.leitura') as id`;
    const [firm] = await admin<{ id: string }[]>`select tests.firm('Escritório IA Leitura', ${person!.id}) as id`;
    const firmC = firm!.id;
    const store = new FakeObjectStore();
    replaceObjectStore(() => store);
    const bytes = new TextEncoder().encode("%PDF-1.4 um documento de teste");
    const file = async (
      state: "stored" | "rejected",
      reading = "identity",
      mime = "application/pdf",
      content: Uint8Array = bytes,
    ) => {
      const id = randomUUID();
      const path = `org/${firmC}/reading/${id}`;
      await admin`
        insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, sha256, state, measured_at,
          rejected_reason, finished_at)
        values (${id}, ${firmC}, 'firm-files', ${path}, 'reading', 'documento', ${mime}, ${content.length},
          ${state === "stored" ? "b".repeat(64) : null}, ${state}, now(),
          ${state === "rejected" ? "type_not_allowed" : null}, now())`;
      if (state === "stored") store.place(path, content, mime);
      const [read] = await admin<{ id: string }[]>`
        insert into ai.document_reads (org_id, file_id, reading) values (${firmC}, ${id}, ${reading}) returning id`;
      await admin`select private.enqueue('ai.document_read', ${read!.id}, ${firmC}, '{}'::jsonb)`;
      return read!.id;
    };
    running.push(
      await startWorker({
        process: "t-ia-leitura",
        lanes: ["ai-interactive"],
        kinds: [
          {
            kind: "ai.document_read",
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
    const good = await file("stored");
    const bad = await file("rejected");
    const rowOf = async (id: string) => {
      const [found] = await admin<
        {
          status: string;
          code: string | null;
          result: { person?: unknown; matches?: boolean } | null;
          run_task: string | null;
          subject: string | null;
        }[]
      >`
        select d.status, d.code, d.result, r.task as run_task, r.subject_type as subject
        from ai.document_reads d left join ai.runs r on r.id = d.run_id where d.id = ${id}`;
      return found;
    };
    const done = await until(
      () => rowOf(good),
      (found) => found?.status !== "waiting",
    );
    expect(done).toMatchObject({ status: "done", code: null, run_task: TASK, subject: "document_read" });
    expect(done?.result?.matches).toBe(true);
    expect(done?.result?.person).toEqual({
      values: { full_name: "Maria da Silva", birth_date: "1990-04-30", nationality: "brasileira" },
      read: ["full_name", "birth_date", "nationality"],
    });
    const failed = await until(
      () => rowOf(bad),
      (found) => found?.status !== "waiting",
    );
    expect(failed).toMatchObject({ status: "failed", code: "type_not_allowed", run_task: null });
    expect(fake.calls.length).toBe(1);
    const [message] = fake.calls[0]!.messages;
    expect(message?.content).toMatch(/^Tipo de documento que foi dito: documento de identidade/u);
    expect(message?.attachments?.[0]).toMatchObject({ kind: "document", mime: "application/pdf" });
    expect(Buffer.from(message?.attachments?.[0]?.dataBase64 ?? "", "base64").toString()).toBe(
      "%PDF-1.4 um documento de teste",
    );

    // A Word document of the firm: its words go in the message, and the answer is checked against them.
    const word = zipSync({
      "word/document.xml": strToU8(
        "<w:document><w:body><w:p><w:r><w:t>contato@exemplo.test</w:t></w:r></w:p></w:body>",
      ),
    });
    const paper = await file(
      "stored",
      "firm_paper",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      word,
    );
    const read = await until(
      () => rowOf(paper),
      (found) => found?.status !== "waiting",
    );
    expect(read).toMatchObject({ status: "done", run_task: "escritorio.documento.leitura" });
    expect(read?.result).toMatchObject({
      matches: true,
      office: { email: "contato@exemplo.test", society_uf: "GO", society_number: "1234" },
    });
    const asked = fake.calls[1]?.messages[0];
    expect(asked?.content).toContain("Nome do escritório: Escritório IA Leitura.");
    expect(asked?.content).toContain("<documento>\ncontato@exemplo.test\n</documento>");
    expect(asked?.attachments ?? []).toEqual([]);
    const [filled] = await admin<{ email: string; phone: string | null; fields: string[] }[]>`
      select email, phone, read -> 'fields' as fields from core.firm_profile where org_id = ${firmC}`;
    expect(filled).toEqual({ email: "contato@exemplo.test", phone: null, fields: ["email", "society"] });
  });

  it("takes at most two trips to the ledger once the version is in memory, and records the run priced by model", async () => {
    let trips = 0;
    const counting = new Proxy(work, {
      apply(target, self, args) {
        trips += 1;
        return Reflect.apply(target, self, args);
      },
    });
    const deps = { store: new SqlRunStore(counting), provider: () => fake };
    const request = { orgId: firmA, task: TASK, lane: "ai-interactive" as const, input: { arquivo: "conta-1" } };
    expect((await runTask(deps, request)).kind).toBe("finished");
    expect(trips).toBe(3);
    trips = 0;
    const second = await runTask(deps, { ...request, input: { arquivo: "conta-2" } });
    expect(second.kind).toBe("finished");
    expect(trips).toBe(2);
    const [day] = await admin<{ calls: number; unpriced_calls: number; model: string }[]>`
      select calls, unpriced_calls, model from ai.spend_days where org_id = ${firmA} and task = ${TASK}`;
    expect(day).toEqual({ calls: 2, unpriced_calls: 2, model: "fake" });
  });

  it("pays nothing again for the same content, and another firm's is its own run", async () => {
    await worker();
    await admin`select private.enqueue('tests.leitura', 'doc-1', ${firmA}, '{"arquivo": "rg-1"}')`;
    await until(
      async () => results.length,
      (n) => n >= 1,
    );
    await admin`select private.enqueue('tests.leitura', 'doc-1', ${firmA}, '{"arquivo": "rg-1"}')`;
    await until(
      async () => results.length,
      (n) => n >= 2,
    );
    await admin`select private.enqueue('tests.leitura', 'doc-1', ${firmB}, '{"arquivo": "rg-1"}')`;
    await until(
      async () => results.length,
      (n) => n >= 3,
    );
    expect(results.map((r) => (r as { kind: string }).kind)).toEqual(["finished", "replayed", "finished"]);
    expect(fake.calls.length).toBe(2);
  });

  it("defers a job whose provider refused the platform's account, without spending its attempt", async () => {
    fake.failNextWith(Object.assign(new Error("invalid x-api-key"), { status: 401 }));
    await worker();
    await admin`select private.enqueue('tests.leitura', 'doc-2', ${firmA}, '{"arquivo": "rg-2"}')`;
    const job = await until(
      async () => {
        const [row] = await admin<{ state: string; attempts: number; last_error_code: string | null }[]>`
          select state, attempts, last_error_code from ops.jobs where kind = 'tests.leitura' and key = 'doc-2'`;
        return row;
      },
      (row) => row?.last_error_code === "provider_down",
    );
    expect(job).toEqual({ state: "queued", attempts: 0, last_error_code: "provider_down" });
    const [health] = await admin<{ down: boolean; check: boolean }[]>`
      select (select down_since is not null from ai.provider_health where provider = 'anthropic') as down,
             exists (select 1 from ops.jobs where kind = 'ai.provider_check' and key = 'anthropic') as check`;
    expect(health).toEqual({ down: true, check: true });
    const [run] = await admin<{ status: string; error_code: string }[]>`
      select status, error_code from ai.runs where org_id = ${firmA} and subject_id = 'doc-2'`;
    expect(run).toEqual({ status: "failed", error_code: "provider_account" });
  });

  it("brings back an answer that waits for a person where the firm has a person decide, never where OneJur does", async () => {
    await admin`
      insert into ai.firm_autonomy (org_id, decision, mode) values (${firmA}, 'document_check', 'approval')
      on conflict (org_id, decision) do update set mode = excluded.mode`;
    const deps = { store: new SqlRunStore(work), provider: () => fake };
    const request = {
      task: "caso.documento.conferencia",
      lane: "ai-background" as const,
      input: { arquivo: "rg-9" },
      subjectType: "file",
      subjectId: "f-9",
    };
    const waits = await runTask(deps, { ...request, orgId: firmA });
    const acts = await runTask(deps, { ...request, orgId: firmB });
    expect(waits.kind === "finished" && typeof waits.approval).toBe("string");
    expect(acts.kind === "finished" && acts.approval).toBeNull();
    const [line] = await admin<{ kind: string }[]>`
      select kind from ops.attention where org_id = ${firmA} and subject_type = 'approval'`;
    expect(line).toEqual({ kind: "ai.approval_waiting" });
  });

  it("meets the output contract of every task in force with the stand-in's answer", async () => {
    const versions = await admin<{ task: string; output_schema: Record<string, unknown> }[]>`
      select task, output_schema from ai.prompt_versions where is_active`;
    expect(versions.length).toBeGreaterThanOrEqual(51);
    for (const version of versions) {
      const answer = await fake.generateStructured(
        { model: "fake", systemPrompt: "x", maxTokens: 16, effort: null },
        [{ role: "user", content: "{}" }],
        { name: "contrato", schema: version.output_schema },
        () => {},
      );
      expect(typeof answer, version.task).toBe("object");
      expect(missingRequired(version.output_schema, answer as Record<string, unknown>), version.task).toEqual([]);
    }
  });
});
