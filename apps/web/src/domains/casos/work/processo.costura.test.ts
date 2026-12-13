// The lawsuit of a case planned by the worker against the embedded database (parity TB-016): the job reads the
// claimants and the reference, runs the rule and keeps the plan once: the kind by who claims, the forum at the
// claimant's domicile, the state court and the comarca by the court's table, priority at sixty, the firm's signer. An
// invented firm and client. Run by npm run test:costura, which gives EMBEDDED_DB_URL.
import postgres, { type Sql } from "postgres";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { startWorker, type RunningWorker } from "../../../infra/worker/runtime.ts";
import { handlers } from "./handlers.ts";

const url = process.env.EMBEDDED_DB_URL;
const asWorker = { connection: { options: "-c role=app_worker" } } as const;

describe.skipIf(!url)("the planned lawsuit", () => {
  let admin: Sql;
  let work: Sql;
  let session: Sql;
  const running: RunningWorker[] = [];

  beforeAll(async () => {
    admin = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
    work = postgres(url ?? "", { max: 3, prepare: false, onnotice: () => {}, ...asWorker });
    session = postgres(url ?? "", { max: 2, prepare: false, onnotice: () => {}, ...asWorker });
    running.push(
      await startWorker({
        process: "t-processo",
        lanes: ["core"],
        kinds: [
          {
            kind: "lawsuits.plan",
            lane: "core",
            trigger: "E",
            leaseSeconds: 30,
            maxAttempts: 3,
            backoffSeconds: [1],
            handler: handlers["lawsuits.plan"]!,
          },
        ],
        work,
        session,
        tickMs: 60_000,
      }),
    );
  });

  afterEach(async () => {
    await admin`delete from ops.jobs where kind in ('lawsuits.plan', 'cases.state')`;
  });

  afterAll(async () => {
    for (const worker of running.splice(0)) await worker.stop(5_000).catch(() => {});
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

  it("plans the lawsuit of a case from its claimant's record and the courts' tables", async () => {
    const [person] = await admin<{ id: string }[]>`select tests.person('processo.a') as id`;
    const [firm] = await admin<{ id: string }[]>`select tests.firm('Escritório Processo A', ${person!.id}) as id`;
    await admin`insert into core.bar_registrations (user_id, uf, number) values (${person!.id}, 'GO', '54321')`;
    await admin`insert into core.firm_signers (org_id, user_id) values (${firm!.id}, ${person!.id})`;
    const [opened] = await admin<{ id: string }[]>`
      insert into cases.cases (org_id, number, origin, responsible_id, opened_by)
      values (${firm!.id}, 1, 'hand', ${person!.id}, ${person!.id}) returning id`;
    const [who] = await admin<{ id: string }[]>`
      insert into core.people (org_id, full_name, cpf, birth_date, city, uf)
      values (${firm!.id}, 'Maria da Silva Teste', '12345678909', '1960-05-01', 'Anápolis', 'GO') returning id`;
    await admin`
      insert into cases.parties (case_id, org_id, person_id, role)
      values (${opened!.id}, ${firm!.id}, ${who!.id}, 'author')`;
    await admin`select private.enqueue('lawsuits.plan', ${opened!.id}, ${firm!.id}::uuid)`;

    const planned = await until(
      async () => {
        const [row] = await admin<
          { status: string; kind: string; court: string; comarca: string; forum_city: string; confirmed: boolean }[]
        >`
          select status, kind, court, comarca, forum_city, confirmed_at is not null as confirmed
          from lawsuits.lawsuits where case_id = ${opened!.id}`;
        return row;
      },
      (row) => row !== undefined,
    );
    expect(planned).toEqual({
      status: "planned",
      kind: "juizado",
      court: "TJGO",
      comarca: "Anápolis",
      forum_city: "Anápolis",
      confirmed: true,
    });
    const [people] = await admin<{ priority: boolean; lawyers: number }[]>`
      select k.priority, (select count(*)::int from lawsuits.lawyers w where w.lawsuit_id = l.id) as lawyers
      from lawsuits.lawsuits l join lawsuits.claimants k on k.lawsuit_id = l.id where l.case_id = ${opened!.id}`;
    expect(people).toEqual({ priority: true, lawyers: 1 });
  });
});
