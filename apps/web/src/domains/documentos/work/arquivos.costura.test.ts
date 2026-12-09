// The firm's files end to end against the embedded database (parity CA-055 and CA-056): a person reserves through
// the db module, the app signs the address, the browser PUTs the bytes, the person says so, and the worker, woken by
// the queue, measures them and keeps or rejects the file, removing rejected bytes; Storage is the store in memory,
// which keeps the provider's contract (packages/storage). Two firms: B never opens A's file.
import { measureFile } from "@onejuri/documents/measure";
import { FakeObjectStore, putSigned } from "@onejuri/storage";
import postgres, { type Sql } from "postgres";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Claims } from "../../../infra/db.ts";
import { objectStore, replaceObjectStore } from "../../../infra/storage.ts";
import { registry } from "../../../infra/worker/registry.ts";
import { startWorker, type RunningWorker } from "../../../infra/worker/runtime.ts";
import { finishWork, reserveWork } from "../commands.ts";
import { readFileToOpen } from "../queries.ts";

const url = process.env.EMBEDDED_DB_URL;
const asWorker = { connection: { options: "-c role=app_worker" } } as const;
const PDF = new TextEncoder().encode("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
const PAGE = new TextEncoder().encode("<!doctype html><html><body>%PDF-1.4</body></html>");

describe.skipIf(!url)("the firm's files", () => {
  let admin: Sql;
  let work: Sql;
  let session: Sql;
  let db: typeof import("../../../infra/db.ts");
  let ids: { firmA: string; firmB: string; personA: string; personB: string };
  let store: FakeObjectStore;
  const running: RunningWorker[] = [];

  beforeAll(async () => {
    process.env.APP_DATABASE_URL = url;
    process.env.DATABASE_SSL = "off";
    db = await import("../../../infra/db.ts");
    admin = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
    work = postgres(url ?? "", { max: 3, prepare: false, onnotice: () => {}, ...asWorker });
    session = postgres(url ?? "", { max: 2, prepare: false, onnotice: () => {}, ...asWorker });
    const [people] = await admin`
      select tests.person('arquivos.a') as person_a, tests.person('arquivos.b') as person_b`;
    const [firms] = await admin`
      select tests.firm('Escritório Arquivos A', ${people!.person_a}) as firm_a,
             tests.firm('Escritório Arquivos B', ${people!.person_b}) as firm_b`;
    ids = { firmA: firms!.firm_a, firmB: firms!.firm_b, personA: people!.person_a, personB: people!.person_b };
    // A purpose with a small limit, so a file over it needs no 30 MB in memory.
    await admin`
      insert into ref.file_purposes (purpose, people, max_bytes, mimes, description)
      values ('tests_pequeno', true, 100, array['application/pdf'], 'Um propósito de teste com limite pequeno.')
      on conflict (purpose) do nothing`;
  });

  afterEach(async () => {
    for (const worker of running.splice(0)) await worker.stop(5_000).catch(() => {});
    replaceObjectStore(null);
  });

  afterAll(async () => {
    // The measure this file let die, and the one it lost, raised their alerts; the next file reads the alerts as its own.
    await admin`delete from ops.alerts where kind in ('job_dead', 'work_reconciled') and key = 'docs.file_measure'`;
    await work.end({ timeout: 5 });
    await session.end({ timeout: 5 });
    await admin.end({ timeout: 5 });
  });

  const signedIn = async (person: string): Promise<Claims> => {
    const [row] = await admin`
      insert into auth.sessions (id, user_id, created_at, updated_at, aal)
      values (gen_random_uuid(), ${person}, now(), now(), 'aal1') returning id`;
    return { sub: person, role: "authenticated", aal: "aal1", session_id: row!.id as string };
  };

  /** Storage in memory, in the app's place. */
  function memoryStore() {
    store = new FakeObjectStore({ maxBytes: 1024 });
    replaceObjectStore(() => store);
  }

  /** A worker of the documents' lanes, with Storage in memory (and the hourly net, when a test asks for it). */
  async function worker(options: { extra?: readonly string[]; keepStore?: boolean } = {}) {
    if (!options.keepStore) memoryStore();
    const kinds = registry().filter(
      (k) => k.kind.startsWith("docs.") || k.kind === "ops.storage_remove" || options.extra?.includes(k.kind),
    );
    running.push(
      await startWorker({
        process: "t-arquivos",
        lanes: ["core", "maintenance"],
        kinds,
        work,
        session,
        tickMs: 60_000,
      }),
    );
  }

  /** What a page does: reserve, sign, PUT, finish. Answers the file's id and path. */
  async function send(claims: Claims, purpose: string, name: string, bytes: Uint8Array, mime = "application/pdf") {
    const { result: reserved } = await db.write(claims, (tx) =>
      reserveWork({ purpose, name, mime, bytes: bytes.byteLength }, { tx }),
    );
    const signed = await objectStore(reserved.bucket).signUpload(reserved.path);
    if (!signed.ok) throw new Error(signed.code);
    expect(await putSigned(signed.url, bytes, mime, store.fetch)).toEqual({ ok: true });
    const { result: state } = await db.write(claims, (tx) => finishWork({ fileId: reserved.fileId }, { tx }));
    expect(state).toBe("measuring");
    return reserved;
  }

  async function settled(fileId: string) {
    const until = Date.now() + 8_000;
    for (;;) {
      const [row] = await admin<{ state: string; rejected_reason: string | null; sha256: string | null }[]>`
        select state, rejected_reason, sha256 from docs.files where id = ${fileId}`;
      if (row && row.state !== "reserved") return row;
      if (Date.now() > until) return row ?? null;
      await new Promise((r) => setTimeout(r, 50));
    }
  }

  async function removed(path: string) {
    const until = Date.now() + 8_000;
    while (store.objects.has(path) && Date.now() < until) await new Promise((r) => setTimeout(r, 50));
    return !store.objects.has(path);
  }

  it("keeps a PDF the browser sent, measured by the worker, and opens it only to its own firm", async () => {
    await worker();
    const a = await signedIn(ids.personA);
    const file = await send(a, "upload", "Contrato de teste.pdf", PDF);
    expect(file.path).toBe(`org/${ids.firmA}/upload/${file.fileId}`);
    expect(await settled(file.fileId)).toEqual({
      state: "stored",
      rejected_reason: null,
      sha256: (await measureFile(PDF)).sha256,
    });
    const opened = await readFileToOpen(a, file.fileId);
    expect(opened.file).toEqual({
      bucket: "firm-files",
      path: file.path,
      name: "Contrato de teste.pdf",
      mime: "application/pdf",
    });
    const signed = await objectStore().signDownload(file.path, 60, opened.file!.name);
    expect(signed.ok).toBe(true);
    const b = await signedIn(ids.personB);
    expect((await readFileToOpen(b, file.fileId)).file).toBeNull();
  });

  it("measures a file whose measure the queue lost, once the hourly net asks again", async () => {
    memoryStore();
    const a = await signedIn(ids.personA);
    // Sent and finished with no worker running, then the queue loses the measure.
    const file = await send(a, "upload", "Perdido.pdf", PDF);
    await admin`delete from ops.jobs where kind = 'docs.file_measure' and key = ${file.fileId}`;
    // The net of this one kind, as the hourly run fans it out (the fan-out itself is pgTAP's: ops/conciliadores).
    await admin`select private.enqueue('ops.reconcile', 'docs.file_measure')`;
    await worker({ extra: ["ops.reconcile"], keepStore: true });
    expect(await settled(file.fileId)).toMatchObject({ state: "stored", rejected_reason: null });
    const [alert] = await admin<{ code: string }[]>`
      select code from ops.alerts where kind = 'work_reconciled' and key = 'docs.file_measure'`;
    expect(alert?.code).toBe("1");
    await admin`delete from ops.alerts where kind = 'work_reconciled' and key = 'docs.file_measure'`;
  });

  it("rejects a page renamed to .pdf, and its bytes leave the bucket", async () => {
    await worker();
    const a = await signedIn(ids.personA);
    const file = await send(a, "upload", "pagina.pdf", PAGE);
    expect(await settled(file.fileId)).toMatchObject({ state: "rejected", rejected_reason: "type_not_allowed" });
    expect(await removed(file.path)).toBe(true);
    expect((await readFileToOpen(a, file.fileId)).file).toBeNull();
  });

  it("rejects a file over its purpose's limit by its size alone, unread", async () => {
    await worker();
    const a = await signedIn(ids.personA);
    const { result: reserved } = await db.write(a, (tx) =>
      reserveWork({ purpose: "tests_pequeno", name: "grande.pdf", mime: "application/pdf", bytes: 90 }, { tx }),
    );
    // The browser sends more than it declared: the bucket takes it, the purpose does not.
    store.place(reserved.path, new Uint8Array(500), "application/pdf");
    await db.write(a, (tx) => finishWork({ fileId: reserved.fileId }, { tx }));
    expect(await settled(reserved.fileId)).toMatchObject({ state: "rejected", rejected_reason: "too_large" });
    expect(await removed(reserved.path)).toBe(true);
  });

  it("a person who said the bytes were up when none arrived gets the file rejected, not kept empty", async () => {
    await worker();
    const a = await signedIn(ids.personA);
    const { result: reserved } = await db.write(a, (tx) =>
      reserveWork({ purpose: "upload", name: "nada.pdf", mime: "application/pdf", bytes: 10 }, { tx }),
    );
    await db.write(a, (tx) => finishWork({ fileId: reserved.fileId }, { tx }));
    expect(await settled(reserved.fileId)).toMatchObject({ state: "rejected", rejected_reason: "not_uploaded" });
  });

  it("a Storage that refuses the key kills the measure at once, with its code, and keeps the reservation", async () => {
    await worker();
    const a = await signedIn(ids.personA);
    const { result: reserved } = await db.write(a, (tx) =>
      reserveWork({ purpose: "upload", name: "chave.pdf", mime: "application/pdf", bytes: PDF.byteLength }, { tx }),
    );
    const signed = await objectStore().signUpload(reserved.path);
    if (!signed.ok) throw new Error(signed.code);
    await putSigned(signed.url, PDF, "application/pdf", store.fetch);
    // The worker's next call meets a refusal, as a wrong key answers.
    store.script("refused");
    await db.write(a, (tx) => finishWork({ fileId: reserved.fileId }, { tx }));
    const until = Date.now() + 8_000;
    let job: { state: string; last_error_code: string | null } | undefined;
    while (Date.now() < until) {
      [job] = await admin<{ state: string; last_error_code: string | null }[]>`
        select state, last_error_code from ops.jobs where kind = 'docs.file_measure' and key = ${reserved.fileId}`;
      if (job?.state === "dead") break;
      await new Promise((r) => setTimeout(r, 50));
    }
    expect(job).toEqual({ state: "dead", last_error_code: "storage_refused" });
    const [row] = await admin`select state from docs.files where id = ${reserved.fileId}`;
    expect(row?.state).toBe("reserved");
  });
});
