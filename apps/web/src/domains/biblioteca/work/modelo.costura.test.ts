// A model made of a document of the firm, by the worker against the embedded database (parity IA-055): a Word
// document is read word for word, its file forgotten, and the marking (the stand-in AI) prepares the model, which
// OneJur saves by itself, prepared, when nothing is left to look at; the AI never reads the CPF of the document nor the
// file's name; a model that still writes the client's CPF waits for a person, saying why. An invented firm and client;
// the stand-in store. Run by npm run test:costura, which gives EMBEDDED_DB_URL.
import { randomUUID } from "node:crypto";
import { forgetVersions } from "@onejur/ai";
import { FakeChatProvider } from "@onejur/ai/fake";
import { textDocx } from "@onejur/documents/docx-write";
import { FakeObjectStore } from "@onejur/storage";
import postgres, { type Sql } from "postgres";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { setAiProviders } from "../../../infra/ai.ts";
import { replaceObjectStore } from "../../../infra/storage.ts";
import { startWorker, type RunningWorker } from "../../../infra/worker/runtime.ts";
import { handlers } from "./handlers.ts";
import { kinds } from "./kinds.ts";

const url = process.env.EMBEDDED_DB_URL;
const asWorker = { connection: { options: "-c role=app_worker" } } as const;
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const DOCUMENT = [
  "PROCURAÇÃO",
  "OUTORGANTE: Joana Exemplo da Silva, brasileira, CPF 123.456.789-09.",
  "Poderes para o foro em geral, com a cláusula ad judicia.",
].join("\n\n");

/** The marking's answer: the client's paragraph becomes the mark, or, with `left`, keeps her CPF. */
const marking = (left: boolean) => ({
  documento: "procuracao",
  tipo_de_peca: "nenhum",
  problema: "todos",
  o_que_e: "uma procuração",
  faltas: [],
  perguntas: [],
  tipo_de_processo: "ambos",
  nome: "Procuração do escritório",
  trocas: [
    left
      ? {
          de: 2,
          ate: 2,
          motivo: "o nome do cliente",
          texto: "",
          trechos: [{ antes: "Joana Exemplo da Silva", depois: "[[NOME]]" }],
        }
      : { de: 2, ate: 2, motivo: "o cliente", texto: "OUTORGANTE: [[OUTORGANTE]].", trechos: [] },
  ],
  paragrafos_do_escritorio: [],
  dados_do_escritorio: {
    sociedade: "",
    cnpj: "",
    registro_da_sociedade: "",
    advogados: [],
    endereco: { logradouro: "", numero: "", complemento: "", bairro: "", cidade: "", uf: "" },
  },
  pessoas: ["Joana Exemplo da Silva", "Joana"],
  observacoes: [],
});

describe.skipIf(!url)("a model made of a document", () => {
  let admin: Sql;
  let work: Sql;
  let session: Sql;
  let store: FakeObjectStore;
  const running: RunningWorker[] = [];

  beforeAll(async () => {
    admin = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
    work = postgres(url ?? "", { max: 3, prepare: false, onnotice: () => {}, ...asWorker });
    session = postgres(url ?? "", { max: 2, prepare: false, onnotice: () => {}, ...asWorker });
  });

  afterEach(async () => {
    for (const worker of running.splice(0)) await worker.stop(5_000).catch(() => {});
    replaceObjectStore(null);
    setAiProviders(null);
    await admin`delete from ops.jobs where kind like 'docs.model_import_%' or kind = 'ops.storage_remove'`;
  });

  afterAll(async () => {
    await work.end({ timeout: 5 });
    await session.end({ timeout: 5 });
    await admin.end({ timeout: 5 });
  });

  async function until<T>(read: () => Promise<T>, done: (value: T) => boolean): Promise<T> {
    const deadline = Date.now() + 15_000;
    for (;;) {
      const value = await read();
      if (done(value) || Date.now() > deadline) return value;
      await new Promise((r) => setTimeout(r, 50));
    }
  }

  async function worker(fake: FakeChatProvider) {
    forgetVersions();
    setAiProviders(() => fake);
    store = new FakeObjectStore();
    replaceObjectStore(() => store);
    running.push(
      await startWorker({
        process: "t-modelo",
        lanes: ["ai-background", "ai-interactive"],
        kinds: kinds
          .filter((k) => k.kind !== "docs.model_import_expire")
          .map((k) => ({ ...k, backoffSeconds: [1], handler: handlers[k.kind]! })),
        work,
        session,
        tickMs: 60_000,
      }),
    );
  }

  /** A firm of its own whose sócia sent a Word document to become a model, the request made. */
  async function requestOf(name: string): Promise<{ firm: string; request: string; file: string }> {
    const [person] = await admin<{ id: string }[]>`select tests.person(${`modelo.${name}`}) as id`;
    const [firm] = await admin<
      { id: string }[]
    >`select tests.firm(${`Escritório Modelo ${name}`}, ${person!.id}) as id`;
    const file = randomUUID();
    const path = `org/${firm!.id}/model_source/${file}`;
    const bytes = textDocx(DOCUMENT);
    await admin`
      insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, sha256, state, measured_at,
        finished_at)
      values (${file}, ${firm!.id}, 'firm-files', ${path}, 'model_source', 'procuracao-joana.docx', ${DOCX},
        ${bytes.length}, ${"d".repeat(64)}, 'stored', now(), now())`;
    store.place(path, bytes, DOCX);
    const [request] = await admin<{ id: string }[]>`
      insert into docs.model_imports (org_id, file_id, source, expected, requested_by)
      values (${firm!.id}, ${file}, 'docx', 'procuracao', ${person!.id}) returning id`;
    await admin`select private.enqueue('docs.model_import_transcribe', ${request!.id}, ${firm!.id}::uuid, '{}'::jsonb)`;
    return { firm: firm!.id, request: request!.id, file };
  }

  async function stateOf(request: string) {
    const [row] = await admin<
      { status: string; held: string | null; model_id: string | null; failure: string | null }[]
    >`
      select status, held, model_id, failure from docs.model_imports where id = ${request}`;
    return row;
  }

  it("reads the Word document, forgets it, and saves the model OneJur prepared, never showing the AI the CPF", async () => {
    const fake = new FakeChatProvider("anthropic", () => marking(false));
    await worker(fake);
    const { request, file } = await requestOf("a");
    const done = await until(
      () => stateOf(request),
      (row) => row?.status === "saved" || row?.status === "failed" || row?.status === "ready",
    );
    expect(done).toMatchObject({ status: "saved", held: null });
    const [model] = await admin<{ body: string; prepared: boolean; is_default: boolean; created_by: string | null }[]>`
      select body, prepared, is_default, created_by from docs.models where id = ${done!.model_id}`;
    expect(model).toEqual({
      body: [
        "PROCURAÇÃO",
        "OUTORGANTE: [[OUTORGANTE]].",
        "Poderes para o foro em geral, com a cláusula ad judicia.",
      ].join("\n\n"),
      prepared: true,
      is_default: true,
      created_by: null,
    });
    const [forgotten] = await admin<{ n: number }[]>`select count(*)::int as n from docs.files where id = ${file}`;
    expect(forgotten?.n).toBe(0);
    const read = fake.calls.map((call) => String(call.messages[0]?.content ?? "")).join("\n");
    expect(read).toContain("CPF [CPF]");
    expect(read).not.toContain("123.456.789-09");
    expect(read).not.toContain("procuracao-joana");
    const [ledger] = await admin<{ n: number }[]>`
      select count(*)::int as n from ops.work_ledger where kind = 'docs.model_from_document'
        and subject_id = ${done!.model_id}`;
    expect(ledger?.n).toBe(1);
  });

  it("waits for a person when the model still writes the client's CPF, saying why", async () => {
    await worker(new FakeChatProvider("anthropic", () => marking(true)));
    const { request } = await requestOf("b");
    const done = await until(
      () => stateOf(request),
      (row) => row?.status === "saved" || row?.status === "failed" || row?.status === "ready",
    );
    expect(done).toMatchObject({ status: "ready", held: "checks", model_id: null });
    const [checks] = await admin<{ checks: unknown }[]>`select checks from docs.model_imports where id = ${request}`;
    expect(checks?.checks).toEqual([{ kind: "identifier", identifier: "cpf", count: 1 }]);
  });
});
