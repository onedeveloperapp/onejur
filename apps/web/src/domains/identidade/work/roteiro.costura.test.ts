// The script of an area written by the worker against the embedded database (parity ID-036): approving the profile
// owes the first script of each own area, the job writes it through the executor with the stand-in, and the draft
// lands within the rules, on the record of OneJur's work, while the writing goes; the model reads the area, the firm
// and its profile, never the job's id; the papers the firm sent go with it (a PDF attached, a Word document as its
// words) and are taken back once the script is written; an answer with no kind of case fails the writing with its code and writes no
// version. Run by npm run test:costura, which gives EMBEDDED_DB_URL.
import { FakeChatProvider } from "@onejur/ai/fake";
import { forgetVersions } from "@onejur/ai";
import { FakeObjectStore } from "@onejur/storage/fake";
import { strToU8, zipSync } from "fflate";
import { randomUUID } from "node:crypto";
import postgres, { type Sql } from "postgres";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { setAiProviders } from "../../../infra/ai.ts";
import { replaceObjectStore } from "../../../infra/storage.ts";
import { startWorker, type RunningWorker } from "../../../infra/worker/runtime.ts";
import { handlers } from "./handlers.ts";

const url = process.env.EMBEDDED_DB_URL;
const asWorker = { connection: { options: "-c role=app_worker" } } as const;

describe.skipIf(!url)("the script of an area", () => {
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
    replaceObjectStore(null);
    await admin`delete from ops.jobs where kind = 'core.area_script'`;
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

  /** A firm of its own with one area and an approved profile, its first script owed as approving the profile owes it. */
  async function firmWithProfile(name: string): Promise<{ firm: string; area: string }> {
    const [person] = await admin<{ id: string }[]>`select tests.person(${`roteiro.${name}`}) as id`;
    const [firm] = await admin<
      { id: string }[]
    >`select tests.firm(${`Escritório Roteiro ${name}`}, ${person!.id}) as id`;
    await admin`
      insert into core.firm_operation (org_id, states, channels, hours_from, hours_to, saturdays, answered_at)
      values (${firm!.id}, '{GO}', '{indicacao}', '08:00', '18:00', false, now())
      on conflict (org_id) do update set answered_at = now()`;
    const [area] = await admin<{ id: string }[]>`
      insert into core.firm_areas (org_id, law_area, name, source)
      values (${firm!.id}, 'familia', 'Família e sucessões', 'person') returning id`;
    await admin`
      insert into core.firm_personalities (org_id, version, profile, examples, status, approved_at)
      values (${firm!.id}, 1, '{"tratamento": "voce", "tom": "proximo", "tamanho": "curtas"}'::jsonb,
              '[{"situacao": "a", "mensagem": "b"}]'::jsonb, 'approved', now())`;
    await admin`select private.area_scripts_first(${firm!.id}::uuid, ${person!.id}::uuid)`;
    return { firm: firm!.id, area: area!.id };
  }

  async function worker(fake: FakeChatProvider) {
    const handler = handlers["core.area_script"];
    if (!handler) throw new Error("core.area_script has no handler");
    forgetVersions();
    setAiProviders(() => fake);
    running.push(
      await startWorker({
        process: "t-roteiro",
        lanes: ["ai-interactive"],
        kinds: [
          {
            kind: "core.area_script",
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

  it("writes the first draft within the rules, on the record of OneJur's work", async () => {
    const fake = new FakeChatProvider();
    await worker(fake);
    const { firm, area } = await firmWithProfile("a");
    const draft = await until(
      async () => {
        const [row] = await admin<{ version: number; kinds: number; run: boolean; problem: string | null }[]>`
          select version, jsonb_array_length(script -> 'tipos') as kinds, run_id is not null as run,
                 private.area_script_problem(script) as problem
          from core.area_scripts where area_id = ${area} and status = 'draft'`;
        return row;
      },
      (row) => row !== undefined,
    );
    expect(draft).toEqual({ version: 1, kinds: 1, run: true, problem: null });
    const [left] = await admin<{ writings: number; work: number; audit: number }[]>`
      select (select count(*)::int from core.area_script_writings where area_id = ${area}) as writings,
             (select count(*)::int from ops.work_ledger
              where org_id = ${firm} and kind = 'core.area_script_written') as work,
             (select count(*)::int from ops.audit_events
              where org_id = ${firm} and action = 'core.area_script_written') as audit`;
    expect(left).toEqual({ writings: 0, work: 1, audit: 1 });
    // What the model read is the area, the firm and its profile, and no job id.
    const told = JSON.parse(fake.calls[0]?.messages[0]?.content as string) as Record<string, unknown>;
    expect(Object.keys(told).sort()).toEqual([
      "area",
      "documentos",
      "escritorio",
      "pedido_de_mudanca",
      "perfil",
      "processos",
      "roteiro_anterior",
    ]);
    expect((told.area as { nome: string }).nome).toBe("Família e sucessões");
    expect((told.perfil as { tratamento: string }).tratamento).toBe("voce");
  });

  it("reads the papers the firm sent, a PDF attached and a Word document as its words, and takes them back", async () => {
    const store = new FakeObjectStore();
    replaceObjectStore(() => store);
    const fake = new FakeChatProvider();
    const { firm, area } = await firmWithProfile("c");
    // The first writing, asked by the profile, is left aside: the papers come with the next.
    await admin`delete from ops.jobs where kind = 'core.area_script' and key = ${area}`;
    const paper = async (name: string, mime: string, content: Uint8Array) => {
      const id = randomUUID();
      const path = `org/${firm}/area_script/${id}`;
      await admin`
        insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, sha256, state, measured_at,
          finished_at)
        values (${id}, ${firm}, 'firm-files', ${path}, 'area_script', ${name}, ${mime}, ${content.length},
          ${"c".repeat(64)}, 'stored', now(), now())`;
      store.place(path, content, mime);
      await admin`insert into core.area_script_papers (area_id, file_id, org_id) values (${area}, ${id}, ${firm})`;
      return id;
    };
    const pdf = await paper("peticao.pdf", "application/pdf", new TextEncoder().encode("%PDF-1.4 uma petição"));
    const word = await paper(
      "contrato.docx",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      zipSync({
        "word/document.xml": strToU8(
          "<w:document><w:body><w:p><w:r><w:t>Honorários de 30% do proveito</w:t></w:r></w:p></w:body>",
        ),
      }),
    );
    await worker(fake);
    await admin`select private.enqueue('core.area_script', ${area}, ${firm}::uuid)`;
    await until(
      async () => {
        const [row] = await admin<{ n: number }[]>`
          select count(*)::int as n from core.area_scripts where area_id = ${area} and status = 'draft'`;
        return row?.n ?? 0;
      },
      (n) => n > 0,
    );
    const asked = fake.calls[0]?.messages[0];
    const told = JSON.parse(asked?.content as string) as { documentos: unknown[] };
    expect(told.documentos).toEqual([
      { nome: "peticao.pdf", anexado: true },
      { nome: "contrato.docx", texto: "Honorários de 30% do proveito" },
    ]);
    expect(asked?.attachments?.map((one) => [one.kind, one.mime])).toEqual([["document", "application/pdf"]]);
    const [left] = await admin<{ papers: number; due: number }[]>`
      select (select count(*)::int from core.area_script_papers where area_id = ${area}) as papers,
             (select count(*)::int from docs.files where id in (${pdf}, ${word}) and take_back_at <= now()) as due`;
    expect(left).toEqual({ papers: 0, due: 2 });
  });

  it("fails the writing with its code when the answer brings no kind of case, and writes no version", async () => {
    const fake = new FakeChatProvider("anthropic", (output) => {
      const schema = output.schema as { required: string[] };
      return Object.fromEntries(
        schema.required.map((key) => [
          key,
          ["tipos", "perguntas", "etapas", "tarefas", "tribunais", "sensiveis"].includes(key) ? [] : "",
        ]),
      );
    });
    await worker(fake);
    const { area } = await firmWithProfile("b");
    const writing = await until(
      async () => {
        const [row] = await admin<{ status: string; code: string | null }[]>`
          select status, code from core.area_script_writings where area_id = ${area}`;
        return row;
      },
      (row) => row?.status === "failed",
    );
    expect(writing).toEqual({ status: "failed", code: "output_unreadable" });
    const [versions] = await admin<{ n: number }[]>`
      select count(*)::int as n from core.area_scripts where area_id = ${area}`;
    expect(versions?.n).toBe(0);
  });
});
