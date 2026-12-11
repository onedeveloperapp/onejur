// The firm's letterhead copied by the worker against the embedded database (parity ID-033, IA-062): a PDF the firm
// sent becomes the firm's paper, written at its reserved place, measured and kept, the line to confirm opened, the bell
// rung and the work recorded; a Word document that is none fails with its code and a bell; a paper heavier than its
// purpose allows is said and never kept. An invented firm; the stand-in store and the stand-in office suite. Run by
// npm run test:costura, which gives EMBEDDED_DB_URL.
import { randomUUID } from "node:crypto";
import { fakeConverter } from "@onejur/documents/office";
import { FakeObjectStore } from "@onejur/storage";
import postgres, { type Sql } from "postgres";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { replaceOfficeConverter } from "../../../infra/office.ts";
import { replaceObjectStore } from "../../../infra/storage.ts";
import { startWorker, type RunningWorker } from "../../../infra/worker/runtime.ts";
import { handlers } from "./handlers.ts";

const url = process.env.EMBEDDED_DB_URL;
const asWorker = { connection: { options: "-c role=app_worker" } } as const;
const PDF = "application/pdf";
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

describe.skipIf(!url)("the firm's letterhead, copied", () => {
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
    replaceOfficeConverter(undefined);
    await admin`delete from ops.jobs where kind in ('core.letterhead_convert', 'docs.expire_reservation', 'ai.document_read')`;
    await admin`update ref.file_purposes set max_bytes = 1572864 where purpose = 'letterhead_paper'`;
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

  /** A firm of its own whose person sent a letterhead, already measured and kept, and whose copy waits. */
  async function firmWithLetterhead(name: string, mime: string, bytes: Uint8Array) {
    const [person] = await admin<{ id: string }[]>`select tests.person(${`timbrado.${name}`}) as id`;
    const [firm] = await admin<
      { id: string }[]
    >`select tests.firm(${`Escritório Timbrado ${name}`}, ${person!.id}) as id`;
    const id = randomUUID();
    const path = `org/${firm!.id}/letterhead/${id}`;
    await admin`
      insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, sha256, state, measured_at,
        finished_at)
      values (${id}, ${firm!.id}, 'firm-files', ${path}, 'letterhead', 'timbrado', ${mime}, ${bytes.length},
        ${"c".repeat(64)}, 'stored', now(), now())`;
    store.place(path, bytes, mime);
    await admin`
      insert into core.firm_letterheads (org_id, source_file_id, updated_by)
      values (${firm!.id}, ${id}, ${person!.id})`;
    await admin`select private.enqueue('core.letterhead_convert', ${firm!.id}, ${firm!.id}::uuid, '{}'::jsonb)`;
    return { firm: firm!.id, person: person!.id, source: id };
  }

  async function worker() {
    const handler = handlers["core.letterhead_convert"];
    if (!handler) throw new Error("core.letterhead_convert has no handler");
    store = new FakeObjectStore();
    replaceObjectStore(() => store);
    replaceOfficeConverter(fakeConverter());
    running.push(
      await startWorker({
        process: "t-timbrado",
        lanes: ["render"],
        kinds: [
          {
            kind: "core.letterhead_convert",
            lane: "render",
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

  async function stateOf(firm: string) {
    const [row] = await admin<{ state: string; problem: string | null; paper_file_id: string | null }[]>`
      select state, problem, paper_file_id from core.firm_letterheads where org_id = ${firm}`;
    return row;
  }

  /** A letterhead the firm prints from: two pages of an invented firm's paper, as the stand-in suite draws them. */
  async function paperPdf(): Promise<Uint8Array> {
    const drawn = await fakeConverter().docxToPdf(new Uint8Array());
    if (!drawn.ok) throw new Error("the stand-in suite drew nothing");
    return drawn.pdf;
  }

  it("copies a PDF as the firm's paper: kept at its place, measured, the line to confirm and the bell", async () => {
    await worker();
    const { firm, person } = await firmWithLetterhead("a", PDF, await paperPdf());
    const done = await until(
      () => stateOf(firm),
      (row) => row?.state !== "converting",
    );
    expect(done).toMatchObject({ state: "ready", problem: null });
    const [paper] = await admin<{ purpose: string; state: string; path: string; pages: number | null }[]>`
      select purpose, state, path, pages from docs.files where id = ${done!.paper_file_id}`;
    expect(paper).toMatchObject({ purpose: "letterhead_paper", state: "stored", pages: 2 });
    expect(store.objects.has(paper!.path)).toBe(true);
    const [measure] = await admin<{ kind: string; pages: number; header: number; footer: number }[]>`
      select paper ->> 'kind' as kind, (paper ->> 'pages')::int as pages,
        (paper -> 'first' ->> 'header')::numeric::float8 as header,
        (paper -> 'first' ->> 'footer')::numeric::float8 as footer
      from core.firm_letterheads where org_id = ${firm}`;
    expect(measure).toMatchObject({ kind: "pdf", pages: 2 });
    // The stand-in's first page has its header 90 points tall and its footer 30.
    expect(measure!.header).toBeGreaterThanOrEqual(90);
    expect(measure!.footer).toBeGreaterThanOrEqual(30);
    const [left] = await admin<{ attention: number; bell: number; work: number }[]>`
      select (select count(*)::int from ops.attention
              where org_id = ${firm} and kind = 'core.letterhead_confirm') as attention,
             (select count(*)::int from msg.notifications
              where org_id = ${firm} and user_id = ${person}
                and message_key = 'identidade.notice_letterhead_ready') as bell,
             (select count(*)::int from ops.work_ledger
              where org_id = ${firm} and kind = 'core.letterhead_copied') as work`;
    expect(left).toEqual({ attention: 1, bell: 1, work: 1 });
  });

  it("fails a Word document that is none with its code, a bell and no paper", async () => {
    await worker();
    const { firm, person } = await firmWithLetterhead("b", DOCX, new TextEncoder().encode("isto nao e um Word"));
    const done = await until(
      () => stateOf(firm),
      (row) => row?.state !== "converting",
    );
    expect(done).toEqual({ state: "failed", problem: "not_docx", paper_file_id: null });
    const [bell] = await admin<{ n: number }[]>`
      select count(*)::int as n from msg.notifications
      where org_id = ${firm} and user_id = ${person} and message_key = 'identidade.notice_letterhead_failed'`;
    expect(bell?.n).toBe(1);
  });

  it("says a paper heavier than its purpose allows and keeps none of it", async () => {
    await worker();
    await admin`update ref.file_purposes set max_bytes = 1000 where purpose = 'letterhead_paper'`;
    const { firm } = await firmWithLetterhead("c", PDF, await paperPdf());
    const done = await until(
      () => stateOf(firm),
      (row) => row?.state !== "converting",
    );
    expect(done).toEqual({ state: "failed", problem: "too_heavy", paper_file_id: null });
    const [papers] = await admin<{ n: number }[]>`
      select count(*)::int as n from docs.files where org_id = ${firm} and purpose = 'letterhead_paper'`;
    expect(papers?.n).toBe(0);
  });
});
