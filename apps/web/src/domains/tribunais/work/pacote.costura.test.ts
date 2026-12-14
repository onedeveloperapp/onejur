// The filing package built by the worker against the embedded database (docs/PLANO.md F6, pronto 2; parity TB-072,
// TB-073): the issued petition and a claimant's accepted document (a photo) read from the store; the photo made a PDF,
// both ordered and named for the TJGO's Projudi and stored; then the one rule reads what holds the package (the power
// of attorney still unsigned). An invented firm and client. Run by npm run test:costura, which gives EMBEDDED_DB_URL.
import { FakeObjectStore } from "@onejur/storage";
import { PDFDocument } from "pdf-lib";
import postgres, { type Sql } from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { replaceObjectStore } from "../../../infra/storage.ts";
import { startWorker, type RunningWorker } from "../../../infra/worker/runtime.ts";
import { handlers } from "./handlers.ts";
import { kinds } from "./kinds.ts";

const url = process.env.EMBEDDED_DB_URL;
const asWorker = { connection: { options: "-c role=app_worker" } } as const;

/** A small photo, as a client sends one. */
async function photoJpeg(): Promise<Uint8Array> {
  const sharp = (await import("sharp")).default;
  return sharp({ create: { width: 64, height: 48, channels: 3, background: "#808080" } })
    .jpeg()
    .toBuffer();
}

describe.skipIf(!url)("the filing package", () => {
  let admin: Sql;
  let work: Sql;
  let session: Sql;
  let store: FakeObjectStore;
  const running: RunningWorker[] = [];

  beforeAll(async () => {
    admin = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
    work = postgres(url ?? "", { max: 3, prepare: false, onnotice: () => {}, ...asWorker });
    session = postgres(url ?? "", { max: 2, prepare: false, onnotice: () => {}, ...asWorker });
    store = new FakeObjectStore();
    replaceObjectStore(() => store);
  });

  afterAll(async () => {
    for (const worker of running.splice(0)) await worker.stop(5_000).catch(() => {});
    replaceObjectStore(null);
    await admin`delete from ops.jobs where kind like 'filing.%'`;
    await work.end({ timeout: 5 });
    await session.end({ timeout: 5 });
    await admin.end({ timeout: 5 });
  });

  async function until<T>(read: () => Promise<T>, done: (value: T) => boolean): Promise<T> {
    const deadline = Date.now() + 20_000;
    for (;;) {
      const value = await read();
      if (done(value) || Date.now() > deadline) return value;
      await new Promise((r) => setTimeout(r, 50));
    }
  }

  async function storedFile(firm: string, purpose: string, bytes: Uint8Array, mime: string, pages: number | null) {
    const [file] = await admin<{ id: string; path: string }[]>`
      insert into docs.files (org_id, bucket, path, purpose, name, mime, bytes, sha256, state, pages, measured_at, finished_at)
      select ${firm}::uuid, 'firm-files', 'org/' || ${firm} || '/' || ${purpose} || '/' || g, ${purpose}, 'arquivo',
             ${mime}, ${bytes.byteLength}, repeat('a', 64), 'stored', ${pages}, now(), now()
      from gen_random_uuid() g
      returning id, path`;
    store.place(file!.path, bytes, mime);
    return file!.id;
  }

  it("orders, names and stores the files, and says what holds the package", async () => {
    running.push(
      await startWorker({
        process: "t-pacote",
        lanes: ["render", "core"],
        kinds: kinds
          .filter((k) => k.kind === "filing.build_package" || k.kind === "filing.package_check")
          .map((k) => ({ ...k, backoffSeconds: [1], handler: handlers[k.kind]! })),
        work,
        session,
        tickMs: 60_000,
      }),
    );
    const [person] = await admin<{ id: string }[]>`select tests.person('pacote.a') as id`;
    const [firm] = await admin<{ id: string }[]>`select tests.firm('Escritório Pacote A', ${person!.id}) as id`;
    const [opened] = await admin<{ id: string }[]>`
      insert into cases.cases (org_id, number, origin, responsible_id, opened_by)
      values (${firm!.id}, 1, 'hand', ${person!.id}, ${person!.id}) returning id`;
    const [who] = await admin<{ id: string }[]>`
      insert into core.people (org_id, full_name, cpf) values (${firm!.id}, 'Joana Exemplo da Silva', '52998224725')
      returning id`;
    const [party] = await admin<{ id: string }[]>`
      insert into cases.parties (case_id, org_id, person_id, role) values (${opened!.id}, ${firm!.id}, ${who!.id}, 'author')
      returning id`;
    const [lawsuit] = await admin<{ id: string }[]>`
      insert into lawsuits.lawsuits (org_id, case_id, court, kind, comarca, origin, status, confirmed_at, opponent_name)
      values (${firm!.id}, ${opened!.id}, 'TJGO', 'juizado', 'Anápolis', 'plan', 'planned', now(), 'Empresa Exemplo Ltda.')
      returning id`;
    await admin`insert into lawsuits.claimants (lawsuit_id, org_id, party_id, reason)
      values (${lawsuit!.id}, ${firm!.id}, ${party!.id}, 'adult')`;
    await admin`insert into lawsuits.lawyers (lawsuit_id, org_id, user_id) values (${lawsuit!.id}, ${firm!.id}, ${person!.id})`;
    const petition = await PDFDocument.create();
    petition.addPage().drawText("Petição inicial de teste");
    const pdf = await petition.save();
    const pieceFile = await storedFile(firm!.id, "issued", pdf, "application/pdf", 1);
    await admin`insert into lawsuits.pieces (org_id, lawsuit_id, case_id, kind, status, version, file_id, issued_at)
      values (${firm!.id}, ${lawsuit!.id}, ${opened!.id}, 'peticao', 'issued', 1, ${pieceFile}, now())`;
    const photo = await storedFile(firm!.id, "upload", await photoJpeg(), "image/jpeg", null);
    await admin`insert into docs.case_documents (org_id, case_id, party_id, kind, file_id, source, state, decided_how, decided_at)
      values (${firm!.id}, ${opened!.id}, ${party!.id}, 'identity', ${photo}, 'firm', 'accepted', 'person', now())`;

    const [asked] = await admin<{ id: string }[]>`select private.package_start(${lawsuit!.id}, true) as id`;
    const built = await until(
      () => admin<{ status: string; holds: string[]; hold_rule: string | null }[]>`
        select status, holds, hold_rule from filing.packages where id = ${asked!.id}`,
      (rows) => rows[0]?.hold_rule !== null && rows[0]?.hold_rule !== undefined,
    );
    expect(built[0]).toMatchObject({ status: "built", hold_rule: "protocolo-segura-v1" });
    // The TJGO's Projudi takes each file signed: the files wait for the lawyer's cloud signature too.
    expect(built[0]!.holds).toEqual(["power_missing", "files_to_sign"]);
    const items = await admin<{ name: string; kind: string; stored: boolean }[]>`
      select i.name, i.kind, f.state = 'stored' as stored from filing.package_items i
      join docs.files f on f.id = i.file_id where i.package_id = ${asked!.id} order by i.position`;
    expect(items.map((i) => i.kind)).toEqual(["petition", "identity"]);
    expect(items[0]!.name).toMatch(/^01-peticao-inicial\.pdf$/u);
    expect(items[1]!.name).toMatch(/^02-documento-de-identidade-joana-exemplo-da-silva\.pdf$/u);
    expect(items.every((i) => i.stored)).toBe(true);
  });
});
