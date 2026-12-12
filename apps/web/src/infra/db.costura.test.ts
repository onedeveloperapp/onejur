// The command's path (docs/PLANO.md F0, "pronto quando"): through the real db module, one transaction that audits,
// opens what waits for a person, records what OneJur did and enqueues a job, and answers with the marks that moved.
// Against the embedded database (npm run test:costura), with the fixture's kinds and two firms.
import postgres, { type Sql } from "postgres";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

const url = process.env.EMBEDDED_DB_URL;

describe.skipIf(!url)("a command through the db module", () => {
  let admin: Sql;
  let ids: { firmA: string; firmB: string; personA: string; personB: string };
  let db: typeof import("./db.ts");

  beforeAll(async () => {
    process.env.APP_DATABASE_URL = url;
    process.env.DATABASE_SSL = "off";
    db = await import("./db.ts");
    admin = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
    const [row] = await admin`
      with a as (select tests.person('caminho.a') as id), b as (select tests.person('caminho.b') as id)
      select (select id from a) as person_a, (select id from b) as person_b`;
    const [firms] = await admin`
      select tests.firm('Escritório Caminho A', ${row!.person_a}) as firm_a, tests.firm('Escritório Caminho B', ${row!.person_b}) as firm_b`;
    ids = { firmA: firms!.firm_a, firmB: firms!.firm_b, personA: row!.person_a, personB: row!.person_b };
  });

  afterAll(async () => {
    await admin.end({ timeout: 5 });
  });

  // What the server is doing while a command waits, said when one fails (a command that stopped answering only on
  // CI, 2026-12-12).
  afterEach(async (context) => {
    if (context.task.result?.state !== "fail") return;
    const probe = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
    const rows = await probe`
      select pid, backend_type, state, wait_event_type, wait_event, left(query, 160) as query,
             now() - query_start as running
      from pg_stat_activity where pid <> pg_backend_pid() and state is distinct from 'idle'`;
    console.error(JSON.stringify(rows));
    const parts = await probe`
      select c.relnamespace::regnamespace || '.' || c.relname as parent, count(*) as partitions
      from pg_inherits i join pg_class c on c.oid = i.inhparent group by 1 order by 2 desc limit 8`;
    console.error(JSON.stringify(parts));
    const big = await probe`
      select schemaname || '.' || relname as t, n_live_tup from pg_stat_user_tables order by n_live_tup desc limit 10`;
    console.error(JSON.stringify(big));
    await probe.end({ timeout: 5 });
  });

  const signedIn = async (person: string) => {
    const [session] = await admin`
      insert into auth.sessions (id, user_id, created_at, updated_at, aal) values (gen_random_uuid(), ${person}, now(), now(), 'aal2')
      returning id`;
    return { sub: person, role: "authenticated", aal: "aal2" as const, session_id: session!.id as string };
  };

  it("audits, opens attention, records the work and enqueues, in one transaction that answers with the marks", async () => {
    const claims = await signedIn(ids.personA);
    const { viewer, result, marks } = await db.write(claims, async (tx, viewer) => {
      const [done] = await tx<{ audit: number; attention: number; work: number; job: number }[]>`
        select private.record_audit('tests.probe', ${viewer.org_id}, 'caso', 'c1') as audit,
               private.attention_open('tests.aviso', ${viewer.org_id}, 'caso', 'c1') as attention,
               private.record_work('tests.feito', ${viewer.org_id}, null, 'caso', 'c1') as work,
               private.enqueue('tests.periodico', 'caminho:c1', ${viewer.org_id}) as job`;
      return done;
    });
    expect(viewer.org_id).toBe(ids.firmA);
    expect(result).toMatchObject({
      audit: expect.anything(),
      attention: expect.anything(),
      work: expect.anything(),
      job: expect.anything(),
    });
    expect(marks.atencao).toBeGreaterThanOrEqual(1);
    expect(marks.ledger).toBeGreaterThanOrEqual(1);
    const [counts] = await admin`
      select (select count(*)::int from ops.audit_events where entity_id = 'c1' and org_id = ${ids.firmA}) as audit,
             (select count(*)::int from ops.attention where subject_id = 'c1' and org_id = ${ids.firmA}) as attention,
             (select count(*)::int from ops.work_ledger where subject_id = 'c1' and org_id = ${ids.firmA}) as work,
             (select count(*)::int from ops.jobs where key = 'caminho:c1' and org_id = ${ids.firmA}) as job`;
    expect(counts).toEqual({ audit: 1, attention: 1, work: 1, job: 1 });
  });

  it("rolls everything back when one part refuses, and never writes for another firm", async () => {
    const claims = await signedIn(ids.personA);
    await expect(
      db.write(claims, async (tx, viewer) => {
        await tx`select private.attention_open('tests.aviso', ${viewer.org_id}, 'caso', 'c2')`;
        await tx`select private.record_audit('tests.probe', ${ids.firmB}, 'caso', 'c2')`;
      }),
    ).rejects.toMatchObject({ code: "42501" });
    const [left] = await admin`select count(*)::int as n from ops.attention where subject_id = 'c2'`;
    expect(left!.n).toBe(0);
  });

  it("reads a page's parts in one pipeline after my_viewer, under the firm's policies", async () => {
    const claims = await signedIn(ids.personB);
    const { viewer, results } = await db.read(
      claims,
      // The firm has lines of its own (its setup); none of another firm reaches it.
      (tx) => [tx<{ n: number }[]>`select count(*)::int as n from ops.attention where org_id <> ${ids.firmB}`] as const,
    );
    expect(viewer.code).toBe("ok");
    expect(viewer.org_id).toBe(ids.firmB);
    expect(results[0][0]!.n).toBe(0);
  });

  it("refuses a command from a session that ended", async () => {
    const claims = await signedIn(ids.personA);
    await admin`delete from auth.sessions where id = ${claims.session_id}`;
    await expect(db.write(claims, async () => "never")).rejects.toMatchObject({ code: "session_ended" });
  });
});
