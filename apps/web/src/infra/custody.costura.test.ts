// The custodies end to end against the embedded database (parity ID-059, ID-060; docs/PLANO.md F1, "selar, abrir
// para um uso declarado e encerrar uma custódia no cofre, com o simulador"): a lawyer of firm A starts their cloud
// signature and their court login; the app seals the first with VAULT_KEYS and the second with the browser's public
// key, so it never reads the login back; the worker opens the signature for the files it declares, and only the
// browser's keys open the login, for a batch, with the court's code taken once; every use is kept with what came of
// it; a sócio ends a custody and the lawyer is told; the lawyer leaving the firm ends the rest. Firm B opens nothing.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { generateCourtKeyPair } from "@onejur/connectors";
import postgres, { type Sql } from "postgres";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Claims } from "./db.ts";

const url = process.env.EMBEDDED_DB_URL;
const asWorker = { connection: { options: "-c role=app_worker" } } as const;
const VAULT = `1:${randomBytes(32).toString("base64")}`;
const PAIR = generateCourtKeyPair();
const LOGIN = { login: "12345678909", password: "senha-de-ensaio-que-ninguem-le" };
const sha = (text: string) => createHash("sha256").update(text).digest("hex");

describe.skipIf(!url)("the custodies", () => {
  let admin: Sql;
  let work: Sql;
  let db: typeof import("./db.ts");
  let custody: typeof import("./custody.ts");
  let ids: { firmA: string; firmB: string; partner: string; lawyer: string; other: string };
  const saved = {
    vault: process.env.VAULT_KEYS,
    pub: process.env.COURT_LOGIN_PUBLIC_KEYS,
    priv: process.env.COURT_LOGIN_KEYS,
  };

  beforeAll(async () => {
    process.env.APP_DATABASE_URL = url;
    process.env.DATABASE_SSL = "off";
    db = await import("./db.ts");
    custody = await import("./custody.ts");
    admin = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
    work = postgres(url ?? "", { max: 2, prepare: false, onnotice: () => {}, ...asWorker });
    const [people] = await admin`
      select tests.person('custodia.socia') as partner, tests.person('custodia.advogada') as lawyer,
             tests.person('custodia.b') as other`;
    const [firms] = await admin`
      select tests.firm('Escritório Custódia A', ${people!.partner}) as firm_a,
             tests.firm('Escritório Custódia B', ${people!.other}) as firm_b`;
    await admin`select tests.member(${firms!.firm_a}, ${people!.lawyer}, 'advogado')`;
    ids = {
      firmA: firms!.firm_a,
      firmB: firms!.firm_b,
      partner: people!.partner,
      lawyer: people!.lawyer,
      other: people!.other,
    };
  });

  afterEach(() => {
    process.env.VAULT_KEYS = saved.vault;
    process.env.COURT_LOGIN_PUBLIC_KEYS = saved.pub;
    process.env.COURT_LOGIN_KEYS = saved.priv;
  });

  afterAll(async () => {
    await admin`delete from ops.jobs where kind in ('custody.code_expire', 'core.connection_expire')`;
    await work.end({ timeout: 5 });
    await admin.end({ timeout: 5 });
  });

  const signedIn = async (person: string): Promise<Claims> => {
    const [row] = await admin`
      insert into auth.sessions (id, user_id, created_at, updated_at, aal)
      values (gen_random_uuid(), ${person}, now(), now(), 'aal2') returning id`;
    return { sub: person, role: "authenticated", aal: "aal2", session_id: row!.id as string };
  };

  async function begin(claims: Claims, kind: "cloud_signature" | "court_login", provider: string, label: string) {
    const { result } = await db.write(claims, async (tx) => {
      const [row] = await tx<{ started: { connection_id: string; org_id: string } }[]>`
        select api.begin_custody(${kind}, ${provider}, ${label}) as started`;
      return row!.started;
    });
    return { orgId: result.org_id, connectionId: result.connection_id, ownerId: claims.sub };
  }

  const stateOf = async (connectionId: string) => {
    const [row] = await admin<{ status: string; last_error: string | null }[]>`
      select status, last_error from core.connections where id = ${connectionId}`;
    return row!;
  };

  it("seals, opens for a declared use and ends a custody, with the simulator's keys", async () => {
    process.env.VAULT_KEYS = VAULT;
    process.env.COURT_LOGIN_PUBLIC_KEYS = `1:${PAIR.publicKey}`;
    process.env.COURT_LOGIN_KEYS = `1:${PAIR.privateKey}`;
    const lawyer = await signedIn(ids.lawyer);
    const sig = await begin(lawyer, "cloud_signature", "psc.simulador", "Simulador");
    const court = await begin(lawyer, "court_login", "court.tjgo.projudi", "TJGO · Projudi");

    // The app seals: the signature for a day, the login with the browser's public key.
    const app = custody.serverCustody();
    const until = new Date(Date.now() + 86_400_000).toISOString();
    expect(await app.sealCloudSignature(sig, { access_token: "sessao-do-simulador" }, until)).toEqual({
      kind: "sealed",
      replaced: false,
    });
    expect(await app.sealCourtLogin({ ...court, ownerId: ids.partner }, LOGIN)).toEqual({
      kind: "refused",
      code: "not_found",
    });
    expect(await app.sealCourtLogin(court, LOGIN)).toEqual({ kind: "sealed", replaced: false });
    const [kept] = await admin<{ ciphertext: string; scheme: string }[]>`
      select ciphertext, scheme from custody.secrets where connection_id = ${court.connectionId}`;
    expect(kept?.scheme).toBe("court");
    expect(Buffer.from(kept!.ciphertext, "base64").toString("utf8")).not.toContain(LOGIN.password);
    expect(await app.openCourtLogin(court, { purpose: "login.check" })).toEqual({ kind: "refused", code: "no_keys" });

    // The worker opens the signature for the files it declares, once tested; firm B opens nothing.
    const worker = custody.workerCustody(work);
    const check = await worker.openCloudSignature(sig, { purpose: "authorization.check", documents: [sha("teste")] });
    expect(check.kind === "opened" && check.payload.access_token).toBe("sessao-do-simulador");
    if (check.kind === "opened") await worker.finish(sig, check.useId, { ok: true, count: 1 });
    const files = [sha("peticao inicial"), sha("procuracao")];
    const pkg = randomUUID();
    const signing = await worker.openCloudSignature(sig, {
      purpose: "filing.package",
      subjectId: pkg,
      documents: files,
    });
    expect(signing.kind).toBe("opened");
    if (signing.kind === "opened") await worker.finish(sig, signing.useId, { ok: true, count: 2 });
    expect(
      await worker.openCloudSignature(
        { orgId: ids.firmB, connectionId: sig.connectionId },
        { purpose: "filing.package", subjectId: pkg, documents: files },
      ),
    ).toEqual({ kind: "refused", code: "not_found" });
    const uses = await admin<{ purpose: string; status: string; item_count: number; document_hashes: string[] }[]>`
      select purpose, status, item_count, document_hashes from core.custody_uses
      where connection_id = ${sig.connectionId} order by purpose`;
    expect(uses).toEqual([
      { purpose: "authorization.check", status: "done", item_count: 1, document_hashes: [sha("teste")] },
      { purpose: "filing.package", status: "done", item_count: 2, document_hashes: files },
    ]);

    // Only the browser's keys open the login, for a batch, with the court's code the lawyer typed taken once.
    const batch = randomUUID();
    expect(await app.sealBatchCode(court, batch, "481516")).toEqual({ kind: "sealed", replaced: false });
    const browser = custody.workerCustody(work, true);
    const opened = await browser.openCourtLogin(court, { purpose: "filing.batch", subjectId: batch });
    expect(opened.kind === "opened" && opened.payload).toEqual(LOGIN);
    expect(await browser.takeBatchCode(court, batch)).toBe("481516");
    expect(await browser.takeBatchCode(court, batch)).toBeNull();
    if (opened.kind === "opened") await browser.finish(court, opened.useId, { ok: false, errorCode: "court_refused" });
    await browser.end(court, "court_refused");
    expect(await stateOf(court.connectionId)).toEqual({ status: "disconnected", last_error: "court_refused" });
    const [bell] = await admin<{ n: number }[]>`
      select count(*)::int as n from msg.notifications
      where user_id = ${ids.lawyer} and message_key = 'identidade.custody_ended'`;
    expect(bell?.n).toBe(1);

    // A sócio ends the signature at once; the lawyer reads why.
    const partner = await signedIn(ids.partner);
    const { result: ended } = await db.write(partner, async (tx) => {
      const [row] = await tx<{ outcome: string }[]>`select api.end_custody(${sig.connectionId}) as outcome`;
      return row!.outcome;
    });
    expect(ended).toBe("ended");
    expect(await stateOf(sig.connectionId)).toEqual({ status: "disconnected", last_error: "by_firm" });
    expect(
      await worker.openCloudSignature(sig, { purpose: "filing.package", subjectId: pkg, documents: files }),
    ).toEqual({ kind: "refused", code: "disconnected" });
    const { result: seen } = await db.write(lawyer, async (tx) => {
      const [row] = await tx<{ view: { connections: { custody: string | null; status: string }[] } }[]>`
        select api.firm_connections_view() as view`;
      return row!.view.connections.filter((c) => c.custody !== null).map((c) => c.status);
    });
    expect(seen).toEqual(["disconnected", "disconnected"]);

    // The lawyer gives the login again and then leaves the firm: it ends with them.
    const again = await begin(lawyer, "court_login", "court.tjgo.projudi", "TJGO · Projudi");
    expect(again.connectionId).toBe(court.connectionId);
    expect(await app.sealCourtLogin(again, LOGIN)).toEqual({ kind: "sealed", replaced: false });
    await admin`delete from core.memberships where user_id = ${ids.lawyer}`;
    expect(await stateOf(court.connectionId)).toEqual({ status: "disconnected", last_error: "left_firm" });
    const [left] = await admin<{ n: number }[]>`
      select count(*)::int as n from custody.secrets where connection_id = ${court.connectionId}`;
    expect(left?.n).toBe(0);
  });
});
