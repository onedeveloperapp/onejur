// The vault end to end against the embedded database (parity ID-045, ID-058; docs/PLANO.md F1, "conectar e
// desconectar"): who manages firm A starts an account, the server seals its token with VAULT_KEYS, opens it for a
// declared purpose and reports how a call went; the worker discards it at its validity, reseals it under a newer key
// when one comes, and discards what a key that left sealed; ending the account discards the token at once. Firm B
// never opens A's token, and the database never holds it in the clear.
import { randomBytes } from "node:crypto";
import postgres, { type Sql } from "postgres";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Claims } from "./db.ts";
import { registry } from "./worker/registry.ts";
import { startWorker, type RunningWorker } from "./worker/runtime.ts";

const url = process.env.EMBEDDED_DB_URL;
const asWorker = { connection: { options: "-c role=app_worker" } } as const;
const K1 = randomBytes(32).toString("base64");
const K2 = randomBytes(32).toString("base64");
const K3 = randomBytes(32).toString("base64");
const TOKEN = "token-do-simulador-que-ninguem-le";

describe.skipIf(!url)("the vault", () => {
  let admin: Sql;
  let work: Sql;
  let session: Sql;
  let db: typeof import("./db.ts");
  let vault: typeof import("./vault.ts");
  let ids: { firmA: string; firmB: string; personA: string; personB: string };
  const running: RunningWorker[] = [];
  const keysBefore = process.env.VAULT_KEYS;

  beforeAll(async () => {
    process.env.APP_DATABASE_URL = url;
    process.env.DATABASE_SSL = "off";
    db = await import("./db.ts");
    vault = await import("./vault.ts");
    admin = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
    work = postgres(url ?? "", { max: 3, prepare: false, onnotice: () => {}, ...asWorker });
    session = postgres(url ?? "", { max: 2, prepare: false, onnotice: () => {}, ...asWorker });
    const [people] = await admin`
      select tests.person('cofre.a') as person_a, tests.person('cofre.b') as person_b`;
    const [firms] = await admin`
      select tests.firm('Escritório Cofre A', ${people!.person_a}) as firm_a,
             tests.firm('Escritório Cofre B', ${people!.person_b}) as firm_b`;
    ids = { firmA: firms!.firm_a, firmB: firms!.firm_b, personA: people!.person_a, personB: people!.person_b };
  });

  afterEach(async () => {
    for (const worker of running.splice(0)) await worker.stop(5_000).catch(() => {});
    process.env.VAULT_KEYS = keysBefore;
  });

  afterAll(async () => {
    await admin`delete from ops.jobs where kind in ('custody.rekey', 'core.connection_expire')`;
    await work.end({ timeout: 5 });
    await session.end({ timeout: 5 });
    await admin.end({ timeout: 5 });
  });

  const signedIn = async (person: string): Promise<Claims> => {
    const [row] = await admin`
      insert into auth.sessions (id, user_id, created_at, updated_at, aal)
      values (gen_random_uuid(), ${person}, now(), now(), 'aal2') returning id`;
    return { sub: person, role: "authenticated", aal: "aal2", session_id: row!.id as string };
  };

  /** What a vendor's card does once a person starts: the account's row, where the server then seals. */
  async function begin(claims: Claims, account: string) {
    const { result } = await db.write(claims, async (tx) => {
      const [row] = await tx<{ started: { connection_id: string; org_id: string } }[]>`
        select api.begin_connection('simulador', ${account}, 'Simulador') as started`;
      return row!.started;
    });
    return { orgId: result.org_id, connectionId: result.connection_id };
  }

  /** A worker of the vault's two kinds. */
  async function worker() {
    const kinds = registry().filter((k) => k.kind === "core.connection_expire" || k.kind === "custody.rekey");
    running.push(
      await startWorker({ process: "t-cofre", lanes: ["maintenance"], kinds, work, session, tickMs: 60_000 }),
    );
  }

  async function until<T>(read: () => Promise<T>, done: (value: T) => boolean): Promise<T> {
    const end = Date.now() + 10_000;
    for (;;) {
      const value = await read();
      if (done(value) || Date.now() > end) return value;
      await new Promise((r) => setTimeout(r, 50));
    }
  }

  const sealOf = async (connectionId: string) => {
    const [row] = await admin<{ key_version: number; ciphertext: string }[]>`
      select key_version, ciphertext from custody.secrets where connection_id = ${connectionId}`;
    return row ?? null;
  };
  const stateOf = async (connectionId: string) => {
    const [row] = await admin<{ status: string; last_error: string | null }[]>`
      select status, last_error from core.connections where id = ${connectionId}`;
    return row!;
  };

  it("seals a token, opens it for a purpose only for its own firm, and ends it at once", async () => {
    process.env.VAULT_KEYS = `1:${K1}`;
    const a = await signedIn(ids.personA);
    const where = await begin(a, "conta-jornada");
    const server = vault.serverVault()!;
    expect(await server.seal(where, { access_token: TOKEN })).toEqual({ kind: "sealed", replaced: false });
    expect(await server.seal(where, { senha: "x" })).toEqual({ kind: "refused", code: "credential_field" });

    const kept = await sealOf(where.connectionId);
    expect(kept?.key_version).toBe(1);
    expect(Buffer.from(kept!.ciphertext, "base64").toString("utf8")).not.toContain(TOKEN);

    const opened = await server.open(where, "simulador.send");
    expect(opened.kind === "opened" && opened.payload.access_token).toBe(TOKEN);
    expect(await server.open({ orgId: ids.firmB, connectionId: where.connectionId }, "simulador.send")).toEqual({
      kind: "refused",
      code: "not_found",
    });
    const [read] = await admin<{ metadata: Record<string, string> }[]>`
      select metadata from ops.audit_events where action = 'core.vault_read' and entity_id = ${where.connectionId}`;
    expect(read?.metadata).toEqual({ provider: "simulador", purpose: "simulador.send" });

    await server.report(where, false, "token_revoked");
    expect(await stateOf(where.connectionId)).toEqual({ status: "error", last_error: "token_revoked" });
    await server.report(where, true);
    expect(await stateOf(where.connectionId)).toEqual({ status: "connected", last_error: null });

    const b = await signedIn(ids.personB);
    const { result: seen } = await db.write(b, async (tx) => {
      const [row] = await tx<{ view: { connections: unknown[] } }[]>`select api.firm_connections_view() as view`;
      return row!.view.connections.length;
    });
    expect(seen).toBe(0);

    await db.write(a, (tx) => tx`select api.disconnect_connection(${where.connectionId})`);
    expect(await sealOf(where.connectionId)).toBeNull();
    expect(await server.open(where, "simulador.send")).toEqual({ kind: "refused", code: "disconnected" });
  });

  it("discards a token at its validity, by the worker at the kept instant", async () => {
    process.env.VAULT_KEYS = `1:${K1}`;
    const where = await begin(await signedIn(ids.personA), "conta-validade");
    const expiresAt = new Date(Date.now() + 1_500).toISOString();
    expect(await vault.serverVault()!.seal(where, { access_token: TOKEN }, { expiresAt })).toEqual({
      kind: "sealed",
      replaced: false,
    });
    await worker();
    const state = await until(
      () => stateOf(where.connectionId),
      (s) => s.status === "expired",
    );
    expect(state.status).toBe("expired");
    expect(await sealOf(where.connectionId)).toBeNull();
  });

  it("reseals under a newer key when the worker sees it, and discards what only a key that left opened", async () => {
    process.env.VAULT_KEYS = `1:${K1}`;
    const a = await signedIn(ids.personA);
    const old = await begin(a, "conta-rotacao");
    expect((await vault.serverVault()!.seal(old, { access_token: TOKEN })).kind).toBe("sealed");

    // Key 2 comes: the worker announces it, and custody.rekey reseals the token under it.
    process.env.VAULT_KEYS = `2:${K2},1:${K1}`;
    await worker();
    expect(await vault.announceVaultKey(work)).toBe(true);
    const resealed = await until(
      () => sealOf(old.connectionId),
      (s) => s?.key_version === 2,
    );
    expect(resealed?.key_version).toBe(2);
    process.env.VAULT_KEYS = `2:${K2}`;
    const opened = await vault.serverVault()!.open(old, "simulador.send");
    expect(opened.kind === "opened" && opened.payload.access_token).toBe(TOKEN);
    expect(await vault.announceVaultKey(work)).toBe(false);

    // Key 2 leaves before anything is resealed under key 3: the token it sealed is discarded, and the account says so.
    process.env.VAULT_KEYS = `3:${K3}`;
    expect(await vault.announceVaultKey(work)).toBe(true);
    const lost = await until(
      () => stateOf(old.connectionId),
      (s) => s.last_error === "key_lost",
    );
    expect(lost).toEqual({ status: "error", last_error: "key_lost" });
    expect(await sealOf(old.connectionId)).toBeNull();
  });
});
