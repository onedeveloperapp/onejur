// A batch filed by OneJur's own browser, a real Chromium against the embedded database and the stand-in court (parity
// TB-088 to TB-097; docs/PLANO.md F6, pronto 3): the lawyer gives their court login, sealed for the browser alone, and the
// browser checks it at once; the lawyer approves the batch, the browser signs in with that login and asks the court's
// code through OneJur, takes it once, fills the lawsuit's screen and, OneJur still learning the system, holds it at the
// court's summary with a picture of it for the lawyer's word; once confirmed, it sends, keeps the court's receipt and the
// number, and the path it followed becomes the system's trusted one. An invented firm, lawyer and client; no request
// leaves the machine. Run by npm run test:costura, which gives EMBEDDED_DB_URL.
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generateCourtKeyPair } from "@onejur/connectors";
import { FakeObjectStore } from "@onejur/storage";
import { build } from "esbuild";
import { PDFDocument } from "pdf-lib";
import { chromium } from "playwright-core";
import postgres, { type Sql } from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Claims } from "../../../infra/db.ts";
import { replaceObjectStore } from "../../../infra/storage.ts";
import { startWorker, type RunningWorker } from "../../../infra/worker/runtime.ts";
import { browserHandlers } from "./browser.ts";
import { kinds } from "./kinds.ts";

const url = process.env.EMBEDDED_DB_URL;
const asWorker = { connection: { options: "-c role=app_worker" } } as const;
const here = path.dirname(fileURLToPath(import.meta.url));

/** Whether Chromium of this playwright-core is installed here: a machine without it skips the walk. */
function chromiumHere(): boolean {
  try {
    // Headless, Playwright runs its headless shell, installed beside the full Chromium under the same revision.
    const exe = chromium.executablePath();
    const shell = /^(.*[\\/])chromium-(\d+)[\\/]/u.exec(exe);
    return existsSync(exe) || (shell !== null && existsSync(`${shell[1]}chromium_headless_shell-${shell[2]}`));
  } catch {
    return false;
  }
}

describe.skipIf(!url || !chromiumHere())("OneJur's browser files a batch at the stand-in court", () => {
  let admin: Sql;
  let work: Sql;
  let session: Sql;
  let store: FakeObjectStore;
  const running: RunningWorker[] = [];
  const pair = generateCourtKeyPair();
  const saved = {
    vault: process.env.VAULT_KEYS,
    pub: process.env.COURT_LOGIN_PUBLIC_KEYS,
    priv: process.env.COURT_LOGIN_KEYS,
  };

  beforeAll(async () => {
    process.env.APP_DATABASE_URL = url;
    process.env.DATABASE_SSL = "off";
    process.env.VAULT_KEYS = `1:${randomBytes(32).toString("base64")}`;
    process.env.COURT_LOGIN_PUBLIC_KEYS = `1:${pair.publicKey}`;
    process.env.COURT_LOGIN_KEYS = `1:${pair.privateKey}`;
    admin = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
    work = postgres(url ?? "", { max: 4, prepare: false, onnotice: () => {}, ...asWorker });
    session = postgres(url ?? "", { max: 2, prepare: false, onnotice: () => {}, ...asWorker });
    store = new FakeObjectStore();
    replaceObjectStore(() => store);
  });

  afterAll(async () => {
    for (const worker of running.splice(0)) await worker.stop(10_000).catch(() => {});
    replaceObjectStore(null);
    process.env.VAULT_KEYS = saved.vault;
    process.env.COURT_LOGIN_PUBLIC_KEYS = saved.pub;
    process.env.COURT_LOGIN_KEYS = saved.priv;
    await admin`delete from ops.jobs where kind like 'filing.%'`;
    await work.end({ timeout: 5 });
    await session.end({ timeout: 5 });
    await admin.end({ timeout: 5 });
  });

  async function until<T>(read: () => Promise<T>, done: (value: T) => boolean, ms = 60_000): Promise<T> {
    const deadline = Date.now() + ms;
    for (;;) {
      const value = await read();
      if (done(value) || Date.now() > deadline) return value;
      await new Promise((r) => setTimeout(r, 200));
    }
  }

  it("checks the login, asks the code, holds the summary for the word, files and trusts the path", async () => {
    const db = await import("../../../infra/db.ts");
    const custody = await import("../../../infra/custody.ts");
    const page = await build({
      entryPoints: [path.join(here, "..", "robot", "page-script.ts")],
      bundle: true,
      platform: "browser",
      format: "iife",
      write: false,
      logLevel: "warning",
    });
    const handlers = browserHandlers({
      launch: () => chromium.launch({ headless: true }),
      pageScript: page.outputFiles[0]!.text,
    });

    const [person] = await admin<{ id: string }[]>`select tests.person('navegador.a') as id`;
    const [firm] = await admin<{ id: string }[]>`select tests.firm('Escritório Navegador A', ${person!.id}) as id`;
    const [sess] = await admin<{ id: string }[]>`
      insert into auth.sessions (id, user_id, created_at, updated_at, aal)
      values (gen_random_uuid(), ${person!.id}, now(), now(), 'aal2') returning id`;
    const claims: Claims = { sub: person!.id, role: "authenticated", aal: "aal2", session_id: sess!.id };
    // The firm allows OneJur's browser (none automated before it says its ways), and the lawyer chose it.
    await admin`insert into filing.firm_settings (org_id, ways, decided_by, decided_at)
      values (${firm!.id}, array['browser', 'hand'], ${person!.id}, now())`;
    await admin`insert into filing.lawyer_ways (user_id, org_id, system_key, way)
      values (${person!.id}, ${firm!.id}, 'TJGO:projudi', 'browser')`;
    await admin`delete from ref.screen_maps where system_key = 'projudi-tjgo'`;

    running.push(
      await startWorker({
        process: "t-navegador",
        lanes: ["browser"],
        kinds: kinds
          .filter((k) => k.lane === "browser")
          .map((k) => ({ ...k, backoffSeconds: [1], handler: handlers[k.kind]! })),
        work,
        session,
        tickMs: 60_000,
      }),
    );

    // The lawyer gives their court login: sealed with the browser's public key, and checked by the browser at once.
    const { result: begun } = await db.write(claims, async (tx) => {
      const [row] = await tx<{ s: { connection_id: string; org_id: string } }[]>`
        select api.begin_custody('court_login', 'court.tjgo.projudi', 'TJGO projudi') as s`;
      return row!.s;
    });
    const place = { orgId: begun.org_id, connectionId: begun.connection_id, ownerId: person!.id };
    expect(
      await custody.serverCustody().sealCourtLogin(place, { login: "52998224725", password: "senha de teste" }),
    ).toEqual({ kind: "sealed", replaced: false });
    const check = await until(
      () => admin<{ court_check: string | null }[]>`
        select court_check from core.connections where id = ${begun.connection_id}`,
      (rows) => rows[0]?.court_check !== null,
    );
    expect(check[0]!.court_check).toBe("verified");

    // A lawsuit ready, its package built and checked, with its petition in the store.
    const [opened] = await admin<{ id: string }[]>`
      insert into cases.cases (org_id, number, origin, responsible_id, opened_by)
      values (${firm!.id}, 1, 'hand', ${person!.id}, ${person!.id}) returning id`;
    const [lawsuit] = await admin<{ id: string }[]>`
      insert into lawsuits.lawsuits (org_id, case_id, court, kind, comarca, origin, status, confirmed_at, opponent_name,
        opponent_doc)
      values (${firm!.id}, ${opened!.id}, 'TJGO', 'juizado', 'Anápolis', 'plan', 'planned', now(),
        'Empresa Ré de Teste Ltda', '11222333000181') returning id`;
    await admin`insert into lawsuits.lawyers (lawsuit_id, org_id, user_id) values (${lawsuit!.id}, ${firm!.id}, ${person!.id})`;
    const petition = await PDFDocument.create();
    petition.addPage().drawText("Peticao inicial de teste");
    const pdf = await petition.save();
    const [file] = await admin<{ id: string; path: string }[]>`
      insert into docs.files (org_id, bucket, path, purpose, name, mime, bytes, sha256, state, pages, measured_at, finished_at)
      select ${firm!.id}::uuid, 'firm-files', 'org/' || ${firm!.id} || '/filing_package/' || g, 'filing_package',
             '01-peticao-inicial.pdf', 'application/pdf', ${pdf.byteLength}, repeat('d', 64), 'stored', 1, now(), now()
      from gen_random_uuid() g returning id, path`;
    store.place(file!.path, pdf, "application/pdf");
    const [pkg] = await admin<{ id: string }[]>`
      insert into filing.packages (org_id, lawsuit_id, case_id, system, status, built_for, built_at, hold_rule)
      values (${firm!.id}, ${lawsuit!.id}, ${opened!.id}, 'projudi', 'built', private.lawsuit_fingerprint(${lawsuit!.id}),
        now(), 'protocolo-segura-v1')
      returning id`;
    await admin`insert into filing.package_items (package_id, org_id, position, kind, label, name, source_key, file_id, bytes)
      values (${pkg!.id}, ${firm!.id}, 1, 'petition', 'Petição inicial', '01-peticao-inicial.pdf', 'piece:x', ${file!.id},
        ${pdf.byteLength})`;

    // The lawyer approves the batch for OneJur's browser; the court asks its code, asked of the lawyer through OneJur.
    const { result: batch } = await db.write(claims, async (tx) => {
      const [row] = await tx<{ b: string }[]>`select api.batch_approve('TJGO', 'projudi', ${[pkg!.id]}::uuid[]) as b`;
      return row!.b;
    });
    const asked = await until(
      () => admin<{ waiting_for: string | null; code_kind: string | null }[]>`
        select waiting_for, code_kind from filing.batches where id = ${batch}`,
      (rows) => rows[0]?.waiting_for === "code",
    );
    expect(asked[0]).toEqual({ waiting_for: "code", code_kind: "email" });
    const { result: where } = await db.write(claims, async (tx) => {
      const [row] = await tx<
        { p: { org_id: string; connection_id: string } }[]
      >`select api.batch_code_place(${batch}::uuid) as p`;
      return row!.p;
    });
    expect(
      await custody
        .serverCustody()
        .sealBatchCode(
          { orgId: where.org_id, connectionId: where.connection_id, ownerId: person!.id },
          batch,
          "123456",
        ),
    ).toEqual({ kind: "sealed", replaced: false });

    // OneJur still learns the system: the filing stops at the court's summary, nothing sent, with its picture kept.
    const held = await until(
      () => admin<{ id: string; held: boolean; summary: string | null; state: string }[]>`
        select id, held_at is not null as held, summary_file_id as summary, state
        from filing.submissions where batch_id = ${batch}`,
      (rows) => rows[0]?.held === true,
    );
    expect(held[0]).toMatchObject({ held: true, state: "reserved" });
    expect(held[0]!.summary).not.toBeNull();
    const [lawsuitBefore] = await admin<
      { status: string }[]
    >`select status from lawsuits.lawsuits where id = ${lawsuit!.id}`;
    expect(lawsuitBefore!.status).toBe("planned");

    // The lawyer confirms over the picture; the browser sends, keeps the receipt and the number.
    await db.write(claims, (tx) => tx`select api.submission_confirm(${held[0]!.id}::uuid)`);
    const filed = await until(
      () =>
        admin<
          { status: string; cnj: string | null }[]
        >`select status, cnj from lawsuits.lawsuits where id = ${lawsuit!.id}`,
      (rows) => rows[0]?.status === "filed",
    );
    const [after] = await admin<{ state: string; failure: string | null; reason: string | null }[]>`
      select s.state, s.failure, b.stopped_reason as reason from filing.submissions s
      join filing.batches b on b.id = s.batch_id where s.batch_id = ${batch}`;
    expect(after).toMatchObject({ state: "filed" });
    expect(filed[0]!.cnj).toMatch(/^[0-9]{9}2099/u);
    const [receipt] = await admin<{ file_id: string | null; number: string }[]>`
      select file_id, number from filing.receipts where lawsuit_id = ${lawsuit!.id}`;
    expect(receipt!.number).toBe(filed[0]!.cnj);
    expect(receipt!.file_id).not.toBeNull();
    const done = await until(
      () => admin<{ status: string }[]>`select status from filing.batches where id = ${batch}`,
      (rows) => rows[0]?.status === "done",
    );
    expect(done[0]!.status).toBe("done");
    // The path followed while learning, confirmed by the lawyer and taken by the court, is now the trusted one.
    const maps = await admin<
      { status: string }[]
    >`select status from ref.screen_maps where system_key = 'projudi-tjgo'`;
    expect(maps.map((m) => m.status)).toEqual(["trusted"]);
    // The court login was opened twice: to check it, and for this batch.
    const uses = await admin<{ purpose: string; status: string }[]>`
      select purpose, status from core.custody_uses where connection_id = ${begun.connection_id} order by opened_at`;
    expect(uses.map((u) => u.purpose)).toEqual(["login.check", "filing.batch"]);
  }, 180_000);
});
