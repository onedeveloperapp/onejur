// The files of a package signed with a lawyer's cloud signature, by the worker against the embedded database and the
// stand-in of the PSC (parity TB-074, TB-076; custody 1): the lawyer authorizes OneJur at the PSC and the token is
// sealed in the vault for that lawyer; the worker opens the custody only for the package's files, the PSC signs their
// digests, and each attached .p7s is kept beside its file and reads back as the file signed by the lawyer's certificate.
// An invented firm, lawyer and client. Run by npm run test:costura, which gives EMBEDDED_DB_URL.
import { randomBytes } from "node:crypto";
import { readAttachedCms } from "@onejur/documents/cms";
import { challengeOf, newVerifier } from "@onejur/psc/pkce";
import { FakeObjectStore } from "@onejur/storage";
import { PDFDocument } from "pdf-lib";
import postgres, { type Sql } from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Claims } from "../../../infra/db.ts";
import { replaceObjectStore } from "../../../infra/storage.ts";
import { startWorker, type RunningWorker } from "../../../infra/worker/runtime.ts";
import { handlers } from "./handlers.ts";
import { kinds } from "./kinds.ts";

const url = process.env.EMBEDDED_DB_URL;
const asWorker = { connection: { options: "-c role=app_worker" } } as const;

describe.skipIf(!url)("the signed package", () => {
  let admin: Sql;
  let work: Sql;
  let session: Sql;
  let store: FakeObjectStore;
  const running: RunningWorker[] = [];
  const saved = { vault: process.env.VAULT_KEYS, fake: process.env.PSC_FAKE };

  beforeAll(async () => {
    process.env.APP_DATABASE_URL = url;
    process.env.DATABASE_SSL = "off";
    process.env.VAULT_KEYS = `1:${randomBytes(32).toString("base64")}`;
    process.env.PSC_FAKE = "1";
    admin = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
    work = postgres(url ?? "", { max: 3, prepare: false, onnotice: () => {}, ...asWorker });
    session = postgres(url ?? "", { max: 2, prepare: false, onnotice: () => {}, ...asWorker });
    store = new FakeObjectStore();
    replaceObjectStore(() => store);
  });

  afterAll(async () => {
    for (const worker of running.splice(0)) await worker.stop(5_000).catch(() => {});
    replaceObjectStore(null);
    process.env.VAULT_KEYS = saved.vault;
    if (saved.fake === undefined) delete process.env.PSC_FAKE;
    else process.env.PSC_FAKE = saved.fake;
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

  it("signs each file with the lawyer's certificate, opening the custody for those files alone", async () => {
    const db = await import("../../../infra/db.ts");
    const custody = await import("../../../infra/custody.ts");
    const { pscProvider } = await import("../../../infra/psc.ts");
    const [person] = await admin<{ id: string }[]>`select tests.person('assinatura.a') as id`;
    const [firm] = await admin<{ id: string }[]>`select tests.firm('Escritório Assinatura A', ${person!.id}) as id`;
    const [sess] = await admin<{ id: string }[]>`
      insert into auth.sessions (id, user_id, created_at, updated_at, aal)
      values (gen_random_uuid(), ${person!.id}, now(), now(), 'aal2') returning id`;
    const claims: Claims = { sub: person!.id, role: "authenticated", aal: "aal2", session_id: sess!.id };
    await admin`insert into core.lawyer_cpfs (user_id, org_id, cpf) values (${person!.id}, ${firm!.id}, '52998224725')`;
    const { result: begun } = await db.write(claims, async (tx) => {
      const [row] = await tx<{ s: { connection_id: string; org_id: string } }[]>`
        select api.begin_custody('cloud_signature', 'psc.birdid', 'BirdID') as s`;
      return row!.s;
    });
    // The lawyer authorizes at the stand-in of the PSC, which answers at once, and the token is sealed for them.
    // The invented firm runs on its simulators (tests.firm), as api.psc_pending_save says to the app.
    const psc = await pscProvider(
      {
        provider: "birdid",
        base_url: "https://api.birdid.com.br/v0",
        hash_encoding: "hex",
        token_body: "json",
      },
      true,
    );
    expect(psc).not.toBeNull();
    const verifier = newVerifier();
    const back = new URL(
      psc!.provider.authorizeUrl({
        clientId: psc!.clientId,
        redirectUri: "http://localhost/api/psc/retorno",
        state: "estado-da-costura",
        codeChallenge: challengeOf(verifier),
        scope: "signature_session",
        loginHint: "52998224725",
      }),
    );
    const token = await psc!.provider.exchangeCode({
      clientId: psc!.clientId,
      clientSecret: psc!.clientSecret,
      code: back.searchParams.get("code") ?? "",
      redirectUri: "http://localhost/api/psc/retorno",
      codeVerifier: verifier,
    });
    const [certificate] = await psc!.provider.certificates(token.accessToken);
    const sealed = await custody.serverCustody().sealCloudSignature(
      { orgId: begun.org_id, connectionId: begun.connection_id, ownerId: person!.id },
      {
        access_token: token?.accessToken ?? "sem-token",
        alias: certificate?.alias ?? "x",
        serial: "serial-de-teste",
      },
      new Date(Date.now() + 86_400_000).toISOString(),
    );
    expect(sealed.kind).toBe("sealed");

    running.push(
      await startWorker({
        process: "t-assinatura",
        lanes: ["external", "core"],
        kinds: kinds
          .filter((k) => k.kind === "filing.sign_package" || k.kind === "filing.package_check")
          .map((k) => ({ ...k, backoffSeconds: [1], handler: handlers[k.kind]! })),
        work,
        session,
        tickMs: 60_000,
      }),
    );
    const [opened] = await admin<{ id: string }[]>`
      insert into cases.cases (org_id, number, origin, responsible_id, opened_by)
      values (${firm!.id}, 1, 'hand', ${person!.id}, ${person!.id}) returning id`;
    const [lawsuit] = await admin<{ id: string }[]>`
      insert into lawsuits.lawsuits (org_id, case_id, court, kind, comarca, origin, status, confirmed_at)
      values (${firm!.id}, ${opened!.id}, 'TJGO', 'juizado', 'Anápolis', 'plan', 'planned', now()) returning id`;
    await admin`insert into lawsuits.lawyers (lawsuit_id, org_id, user_id) values (${lawsuit!.id}, ${firm!.id}, ${person!.id})`;
    const petition = await PDFDocument.create();
    petition.addPage().drawText("Petição inicial de teste");
    const pdf = await petition.save();
    const [file] = await admin<{ id: string; path: string }[]>`
      insert into docs.files (org_id, bucket, path, purpose, name, mime, bytes, sha256, state, pages, measured_at, finished_at)
      select ${firm!.id}::uuid, 'firm-files', 'org/' || ${firm!.id} || '/filing_package/' || g, 'filing_package',
             '01-peticao-inicial.pdf', 'application/pdf', ${pdf.byteLength}, repeat('c', 64), 'stored', 1, now(), now()
      from gen_random_uuid() g returning id, path`;
    store.place(file!.path, pdf, "application/pdf");
    const [pkg] = await admin<{ id: string }[]>`
      insert into filing.packages (org_id, lawsuit_id, case_id, system, status, built_for, built_at)
      values (${firm!.id}, ${lawsuit!.id}, ${opened!.id}, 'projudi', 'built', private.lawsuit_fingerprint(${lawsuit!.id}), now())
      returning id`;
    await admin`insert into filing.package_items (package_id, org_id, position, kind, label, name, source_key, file_id, bytes)
      values (${pkg!.id}, ${firm!.id}, 0, 'petition', 'Petição inicial', '01-peticao-inicial.pdf', 'piece:x', ${file!.id}, ${pdf.byteLength})`;
    await admin`select private.enqueue('filing.sign_package', ${pkg!.id}, ${firm!.id}::uuid)`;

    const signed = await until(
      () => admin<{ signed_file_id: string | null; signed_by: string | null }[]>`
        select signed_file_id, signed_by from filing.package_items where package_id = ${pkg!.id}`,
      (rows) => rows[0]?.signed_file_id !== null && rows[0]?.signed_file_id !== undefined,
    );
    expect(signed[0]!.signed_by).toBe(person!.id);
    const [p7s] = await admin<{ path: string; state: string }[]>`
      select path, state from docs.files where id = ${signed[0]!.signed_file_id}`;
    expect(p7s!.state).toBe("stored");
    const read = await readAttachedCms(store.objects.get(p7s!.path)!.bytes);
    expect(Buffer.from(read.content).equals(Buffer.from(pdf))).toBe(true);
    // The custody was opened once, for that file alone, and what came of it is kept.
    const uses = await admin<
      { purpose: string; document_hashes: string[]; status: string; item_count: number | null }[]
    >`
      select purpose, document_hashes, status, item_count from core.custody_uses where connection_id = ${begun.connection_id}`;
    expect(uses).toHaveLength(1);
    expect(uses[0]).toMatchObject({ purpose: "filing.package", document_hashes: ["c".repeat(64)], item_count: 1 });
  });
});
