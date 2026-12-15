// The hiring's work against the embedded database (parity TR-069, TR-072): OneJur reads a résumé through the executor
// with the stand-in, the PDF with its picture blanked and the Word document as its words, never the candidate's name,
// and keeps one mark per criterion; a file that cannot go without its picture is never sent and the reading says why;
// and the résumé a candidate sent in the WhatsApp conversation is copied into a file of the hiring, joined by its hash,
// and read next. Run by npm run test:costura, which gives EMBEDDED_DB_URL.
import { createHash, randomUUID } from "node:crypto";
import { forgetVersions } from "@onejur/ai";
import { FakeChatProvider } from "@onejur/ai/fake";
import { FakeObjectStore } from "@onejur/storage/fake";
import { strToU8, zipSync } from "fflate";
import { PDFDocument, PDFName, PDFStream, StandardFonts } from "pdf-lib";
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
/** One red pixel as a PNG: the résumé's "photo". */
const PIXEL = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg=="),
  (c) => c.charCodeAt(0),
);

async function resumeWithPhoto(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 400]);
  page.drawText("Candidata Exemplo Teste, OAB/GO ativa", {
    x: 40,
    y: 340,
    size: 12,
    font: await doc.embedFont(StandardFonts.Helvetica),
  });
  page.drawImage(await doc.embedPng(PIXEL), { x: 300, y: 300, width: 80, height: 80 });
  return doc.save();
}

/** The widths of the images a PDF holds: a blanked one has only 1 by 1. */
async function imageSizes(bytes: Uint8Array): Promise<string[]> {
  const doc = await PDFDocument.load(bytes);
  const sizes: string[] = [];
  for (const [, object] of doc.context.enumerateIndirectObjects()) {
    if (object instanceof PDFStream && object.dict.lookup(PDFName.of("Subtype")) === PDFName.of("Image")) {
      sizes.push(`${object.dict.lookup(PDFName.of("Width"))}x${object.dict.lookup(PDFName.of("Height"))}`);
    }
  }
  return sizes;
}

describe.skipIf(!url)("the hiring's work", () => {
  let admin: Sql;
  let work: Sql;
  let session: Sql;
  const running: RunningWorker[] = [];
  const firms: string[] = [];

  beforeAll(async () => {
    admin = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
    work = postgres(url ?? "", { max: 3, prepare: false, onnotice: () => {}, ...asWorker });
    session = postgres(url ?? "", { max: 2, prepare: false, onnotice: () => {}, ...asWorker });
  });

  afterEach(async () => {
    for (const worker of running.splice(0)) await worker.stop(5_000).catch(() => {});
    setAiProviders(null);
    replaceObjectStore(null);
    await admin`delete from ops.jobs where kind in ('work.resume_read', 'work.resume_from_conversation')`;
  });

  afterAll(async () => {
    await admin.begin(async (tx) => {
      await tx`select set_config('app.erasure', 'on', true)`;
      await tx`delete from ops.audit_events where org_id = any(${firms}::uuid[])`;
      await tx`delete from core.firms where id = any(${firms}::uuid[])`;
    });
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

  /** A firm of its own with an open vacancy of two criteria. */
  async function openVacancy(name: string): Promise<{ firm: string; vacancy: string; criteria: string[] }> {
    const [person] = await admin<{ id: string }[]>`select tests.person(${`vagas.${name}`}) as id`;
    const [firm] = await admin<{ id: string }[]>`select tests.firm(${`Escritório Vagas ${name}`}, ${person!.id}) as id`;
    firms.push(firm!.id);
    const [vacancy] = await admin<{ id: string }[]>`
      insert into work.vacancies (org_id, title) values (${firm!.id}, 'Advogada júnior') returning id`;
    const criteria = await admin<{ id: string }[]>`
      insert into work.vacancy_criteria (org_id, vacancy_id, position, text, rule_version)
      values (${firm!.id}, ${vacancy!.id}, 1, 'OAB ativa', 'vaga-v1'),
             (${firm!.id}, ${vacancy!.id}, 2, 'Inglês intermediário', 'vaga-v1')
      returning id`;
    const token = randomUUID().replaceAll("-", "");
    const [link] = await admin<{ id: string }[]>`
      insert into core.access_links (org_id, purpose, token_hash, token, subject_type, subject_id)
      values (${firm!.id}, 'vacancy', sha256(convert_to(${token}, 'UTF8')), ${token}, 'vacancy', ${vacancy!.id})
      returning id`;
    await admin`
      update work.vacancies set status = 'open', link_id = ${link!.id}, rule_version = 'vaga-v1', opened_at = now()
      where id = ${vacancy!.id}`;
    return { firm: firm!.id, vacancy: vacancy!.id, criteria: criteria.map((c) => c.id) };
  }

  /** A résumé kept in the store and a candidate waiting OneJur's reading of it. */
  async function candidate(
    store: FakeObjectStore,
    v: { firm: string; vacancy: string },
    mime: string,
    bytes: Uint8Array,
  ): Promise<string> {
    const file = randomUUID();
    const path = `org/${v.firm}/hiring/${file}`;
    await admin`
      insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, sha256, state, measured_at, finished_at)
      values (${file}, ${v.firm}, 'firm-files', ${path}, 'hiring', 'curriculo', ${mime}, ${bytes.length},
        ${createHash("sha256").update(bytes).digest("hex")}, 'stored', now(), now())`;
    store.place(path, bytes, mime);
    const [row] = await admin<{ id: string }[]>`
      insert into work.candidates (org_id, vacancy_id, name, email, source, resume_file_id, reading)
      values (${v.firm}, ${v.vacancy}, 'Candidata Exemplo Teste', 'candidata@exemplo.test', 'site', ${file}, 'waiting')
      returning id`;
    return row!.id;
  }

  async function worker(kind: string, fake?: FakeChatProvider) {
    const declared = kinds.find((k) => k.kind === kind)!;
    forgetVersions();
    if (fake) setAiProviders(() => fake);
    running.push(
      await startWorker({
        process: "t-vagas",
        lanes: [declared.lane],
        kinds: [{ ...declared, backoffSeconds: [1], handler: handlers[kind]! }],
        work,
        session,
        tickMs: 60_000,
      }),
    );
  }

  const readingOf = async (id: string) => {
    const [row] = await admin<{ reading: string; code: string | null }[]>`
      select reading, reading_code as code from work.candidates where id = ${id}`;
    return row!;
  };

  it("reads a PDF without its picture and keeps one mark per criterion, never the person's name", async () => {
    const store = new FakeObjectStore();
    replaceObjectStore(() => store);
    const fake = new FakeChatProvider("anthropic", () => ({
      criterios: [
        { numero: 1, estado: "atendido", trecho: "OAB/GO ativa" },
        { numero: 2, estado: "nao_informado", trecho: "" },
      ],
    }));
    const v = await openVacancy("a");
    const id = await candidate(store, v, "application/pdf", await resumeWithPhoto());
    await worker("work.resume_read", fake);
    await admin`select private.enqueue('work.resume_read', ${id}, ${v.firm}::uuid)`;
    expect(
      (
        await until(
          () => readingOf(id),
          (r) => r.reading !== "waiting",
        )
      ).reading,
    ).toBe("read");
    const marks = await admin<{ state: string; excerpt: string | null }[]>`
      select m.state, m.excerpt from work.candidate_marks m join work.vacancy_criteria c on c.id = m.criterion_id
      where m.candidate_id = ${id} order by c.position`;
    expect(marks).toEqual([
      { state: "met", excerpt: "OAB/GO ativa" },
      { state: "unknown", excerpt: null },
    ]);
    const asked = fake.calls[0]!.messages[0]!;
    expect(asked.content).toBe("Critérios da vaga:\n1. OAB ativa\n2. Inglês intermediário");
    const sent = Uint8Array.from(Buffer.from(asked.attachments![0]!.dataBase64!, "base64"));
    expect((await imageSizes(sent)).filter((size) => size !== "1x1")).toEqual([]);
    const [ledger] = await admin<{ n: number }[]>`
      select count(*)::int as n from ops.work_ledger where org_id = ${v.firm} and kind = 'work.resume_read'`;
    expect(ledger!.n).toBe(1);
  });

  it("reads a Word document as its words alone", async () => {
    const store = new FakeObjectStore();
    replaceObjectStore(() => store);
    const fake = new FakeChatProvider("anthropic", () => ({ criterios: [] }));
    const v = await openVacancy("b");
    const docx = zipSync({
      "word/document.xml": strToU8(
        "<w:document><w:body><w:p><w:r><w:t>Inglês intermediário, dois anos de prática</w:t></w:r></w:p></w:body></w:document>",
      ),
      "word/media/image1.png": PIXEL,
    });
    const id = await candidate(store, v, DOCX, docx);
    await worker("work.resume_read", fake);
    await admin`select private.enqueue('work.resume_read', ${id}, ${v.firm}::uuid)`;
    expect(
      (
        await until(
          () => readingOf(id),
          (r) => r.reading !== "waiting",
        )
      ).reading,
    ).toBe("read");
    const asked = fake.calls[0]!.messages[0]!;
    expect(asked.attachments ?? []).toEqual([]);
    expect(asked.content).toContain("Currículo:\nInglês intermediário, dois anos de prática");
    const [marks] = await admin<{ states: string[] }[]>`
      select array_agg(state order by state) as states from work.candidate_marks where candidate_id = ${id}`;
    expect(marks!.states).toEqual(["unknown", "unknown"]);
  });

  it("never sends a file that cannot go without its picture, and says why", async () => {
    const store = new FakeObjectStore();
    replaceObjectStore(() => store);
    const fake = new FakeChatProvider();
    const v = await openVacancy("c");
    const doc = await PDFDocument.create();
    const page = doc.addPage([200, 200]);
    page.node.set(
      PDFName.of("Contents"),
      doc.context.register(doc.context.stream("q 50 0 0 50 10 10 cm BI /W 1 /H 1 /CS /G /BPC 8 ID ÿ EI Q")),
    );
    const id = await candidate(store, v, "application/pdf", await doc.save());
    await worker("work.resume_read", fake);
    await admin`select private.enqueue('work.resume_read', ${id}, ${v.firm}::uuid)`;
    expect(
      await until(
        () => readingOf(id),
        (r) => r.reading !== "waiting",
      ),
    ).toEqual({
      reading: "failed",
      code: "inline_images",
    });
    expect(fake.calls).toEqual([]);
  });

  it("copies the résumé sent in the conversation into the hiring, joined by its hash, and reads it next", async () => {
    const store = new FakeObjectStore();
    replaceObjectStore(() => store);
    const v = await openVacancy("d");
    const bytes = await resumeWithPhoto();
    const media = randomUUID();
    const mediaPath = `org/${v.firm}/upload/${media}`;
    await admin`
      insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, sha256, state, measured_at, finished_at)
      values (${media}, ${v.firm}, 'firm-files', ${mediaPath}, 'upload', 'cv.pdf', 'application/pdf', ${bytes.length},
        ${createHash("sha256").update(bytes).digest("hex")}, 'stored', now(), now())`;
    store.place(mediaPath, bytes, "application/pdf");
    const [number] = await admin<{ id: string }[]>`
      insert into msg.numbers (org_id, provider, phone_number_id, display_phone)
      values (${v.firm}, 'simulator', ${`sim-vagas-${media.slice(0, 8)}`}, '5562900000301') returning id`;
    const [conv] = await admin<{ id: string }[]>`
      insert into msg.conversations (org_id, number_id, wa_id, profile_name)
      values (${v.firm}, ${number!.id}, '5562999990077', 'Pessoa Do Zap Teste') returning id`;
    await admin`
      insert into msg.messages (org_id, conversation_id, number_id, direction, kind, state, author, media_file_id)
      values (${v.firm}, ${conv!.id}, ${number!.id}, 'in', 'document', 'received', 'client', ${media})`;
    const [added] = await admin<{ r: { code: string; candidate: string } }[]>`
      select private.candidate_from_conversation(${v.firm}::uuid, ${conv!.id}::uuid, ${v.vacancy}::uuid) as r`;
    expect(added!.r.code).toBe("added");
    await worker("work.resume_from_conversation");
    const joined = await until(
      async () => {
        const [row] = await admin<{ file: string | null; reading: string }[]>`
          select resume_file_id as file, reading from work.candidates where id = ${added!.r.candidate}`;
        return row!;
      },
      (row) => row.file !== null,
    );
    expect(joined.reading).toBe("waiting");
    const [copy] = await admin<{ path: string; sha256: string; state: string; purpose: string }[]>`
      select path, sha256, state, purpose from docs.files where id = ${joined.file}`;
    expect(copy!.state).toBe("stored");
    expect(copy!.purpose).toBe("hiring");
    expect(copy!.sha256).toBe(createHash("sha256").update(bytes).digest("hex"));
    const kept = await store.read(copy!.path);
    expect(kept.ok && Buffer.from(kept.bytes).equals(Buffer.from(bytes))).toBe(true);
    const [next] = await admin<{ n: number }[]>`
      select count(*)::int as n from ops.jobs where kind = 'work.resume_read' and key = ${added!.r.candidate}`;
    expect(next!.n).toBe(1);
  });
});
