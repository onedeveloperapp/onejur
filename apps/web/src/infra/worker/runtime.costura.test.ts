// The worker's seam (docs/PLANO.md 4.8): the runtime against the embedded database through the real postgres.js
// client, each connection in the worker's role. Run by npm run test:costura, which gives EMBEDDED_DB_URL.
import postgres, { type Sql } from "postgres";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { startWorker as start, WorkerLeaseHeld, type RunningWorker, type WorkerOptions } from "./runtime.ts";
import type { Handler, WorkerKind } from "./types.ts";

const url = process.env.EMBEDDED_DB_URL;
const opened: Sql[] = [];
const running: RunningWorker[] = [];
const asWorker = { connection: { options: "-c role=app_worker" } } as const;
const open = (max: number, role = true) => {
  const sql = postgres(url ?? "", { max, prepare: false, onnotice: () => {}, ...(role ? asWorker : {}) });
  opened.push(sql);
  return sql;
};
const startWorker = async (options: WorkerOptions) => {
  const worker = await start(options);
  running.push(worker);
  return worker;
};

/** A pool that counts the statements it is given, as the idle budget is counted. */
function counted(sql: Sql) {
  const counter = { n: 0 };
  const proxy = new Proxy(sql, {
    apply(target, self, args) {
      counter.n += 1;
      return Reflect.apply(target as never, self, args);
    },
  }) as Sql;
  return { sql: proxy, counter };
}

const kind = (handler: Handler): WorkerKind => ({
  kind: "tests.eco",
  lane: "core",
  trigger: "E",
  leaseSeconds: 30,
  maxAttempts: 3,
  backoffSeconds: [1, 2],
  handler,
});

describe.skipIf(!url)("the worker against the database", () => {
  let admin: Sql;
  beforeAll(() => {
    admin = open(1, false);
  });
  afterEach(async () => {
    for (const worker of running.splice(0)) await worker.stop(5_000).catch(() => {});
    for (const sql of opened.splice(0)) if (sql !== admin) await sql.end({ timeout: 5 }).catch(() => {});
  });
  afterAll(async () => {
    await admin.end({ timeout: 5 });
  });

  const waitFor = async (check: () => Promise<boolean>, ms = 5_000) => {
    const until = Date.now() + ms;
    while (Date.now() < until) {
      if (await check()) return true;
      await new Promise((r) => setTimeout(r, 50));
    }
    return false;
  };

  it("wakes on the database's NOTIFY and runs the handler within a second", async () => {
    const work = open(3);
    const session = open(3);
    const seen: string[] = [];
    const worker = await startWorker({
      process: "t-wake",
      lanes: ["core"],
      kinds: [kind(async ({ job }) => void seen.push(job.key))],
      work,
      session,
      tickMs: 60_000,
    });
    await new Promise((r) => setTimeout(r, 300)); // the first turn has passed and it sleeps
    const enqueued = Date.now();
    await admin`select private.enqueue('tests.eco', 'acordar:1', null)`;
    expect(await waitFor(async () => seen.includes("acordar:1"), 3_000)).toBe(true);
    expect(Date.now() - enqueued).toBeLessThan(1_000);
    // The handler runs before the transaction that records the run commits: the record is awaited, not assumed.
    expect(
      await waitFor(
        async () => (await admin`select 1 from ops.job_runs where key = 'acordar:1' and outcome = 'done'`).length > 0,
      ),
    ).toBe(true);
    await worker.stop();
    await work.end();
    await session.end();
  });

  it("idle, it makes one statement per tick and never reserves", async () => {
    const { sql: work, counter } = counted(open(2));
    const session = open(3);
    const claims = { n: 0 };
    const worker = await startWorker({
      process: "t-idle",
      lanes: ["core"],
      kinds: [kind(async () => void (claims.n += 1))],
      work,
      session,
      tickMs: 100,
    });
    await new Promise((r) => setTimeout(r, 400)); // the first turn may claim and ask next_due once
    const before = counter.n;
    await new Promise((r) => setTimeout(r, 1_000));
    const during = counter.n - before;
    expect(during).toBeGreaterThanOrEqual(8);
    expect(during).toBeLessThanOrEqual(12); // about ten ticks, one statement each
    expect(claims.n).toBe(0);
    await worker.stop();
    await work.end();
    await session.end();
  });

  it("never asks over and over for due work that no lane of its own takes", async () => {
    const { sql: work, counter } = counted(open(2));
    const session = open(3);
    // A kind it knows on a lane another process takes (as the copies' lane is), already due.
    const elsewhere: WorkerKind = { ...kind(async () => {}), kind: "filing.login_check", lane: "browser" };
    const worker = await startWorker({
      process: "t-elsewhere",
      lanes: ["core"],
      kinds: [kind(async () => {}), elsewhere],
      work,
      session,
      tickMs: 60_000,
    });
    await admin`select private.enqueue('filing.login_check', 'outra-raia:1', null)`;
    await new Promise((r) => setTimeout(r, 300)); // it woke, asked once and went back to sleep
    const before = counter.n;
    await new Promise((r) => setTimeout(r, 1_000));
    expect(counter.n - before).toBeLessThanOrEqual(2);
    await worker.stop();
    await admin`delete from ops.jobs where kind = 'filing.login_check' and key = 'outra-raia:1'`;
    await work.end();
    await session.end();
  });

  it("tries a failed job again with the kind's wait, then closes it", async () => {
    const work = open(3);
    const session = open(3);
    let calls = 0;
    const worker = await startWorker({
      process: "t-retry",
      lanes: ["core"],
      kinds: [
        kind(async () => {
          calls += 1;
          if (calls === 1) throw Object.assign(new Error("fora do ar"), { code: "vendor_down" });
        }),
      ],
      work,
      session,
      tickMs: 200,
    });
    await admin`select private.enqueue('tests.eco', 'falha:1', null)`;
    expect(
      await waitFor(async () => (await admin`select 1 from ops.job_runs where key = 'falha:1'`).length >= 2, 6_000),
    ).toBe(true);
    const runs = await admin`select outcome, error_code from ops.job_runs where key = 'falha:1' order by id`;
    expect(runs.map((r) => [r.outcome, r.error_code])).toEqual([
      ["retry", "vendor_down"],
      ["done", null],
    ]);
    await worker.stop();
    await work.end();
    await session.end();
  });

  it("applies the handler's effect in the transaction that closes the job", async () => {
    const work = open(3);
    const session = open(3);
    const worker = await startWorker({
      process: "t-apply",
      lanes: ["core"],
      kinds: [
        kind(async ({ job }) => async (tx) => {
          await tx`select private.record_audit('tests.system_only', null, 'teste', ${job.key})`;
        }),
      ],
      work,
      session,
    });
    await admin`select private.enqueue('tests.eco', 'efeito:1', null)`;
    expect(
      await waitFor(async () => (await admin`select 1 from ops.job_runs where key = 'efeito:1'`).length > 0, 3_000),
    ).toBe(true);
    const [event] = await admin`select actor_type from ops.audit_events where entity_id = 'efeito:1'`;
    expect(event?.actor_type).toBe("system");
    await worker.stop();
    await work.end();
    await session.end();
  });

  it("refuses a second process of the same kind on one database", async () => {
    const work = open(2);
    const session = open(3);
    const first = await startWorker({ process: "t-lease", lanes: ["core"], kinds: [], work, session });
    const otherSession = open(3);
    await expect(
      startWorker({ process: "t-lease", lanes: ["core"], kinds: [], work, session: otherSession }),
    ).rejects.toBeInstanceOf(WorkerLeaseHeld);
    await first.stop();
    await work.end();
    await session.end();
    await otherSession.end();
  });

  it("waits for the job in progress when it stops", async () => {
    const work = open(3);
    const session = open(3);
    let finished = false;
    const worker = await startWorker({
      process: "t-stop",
      lanes: ["core"],
      kinds: [
        kind(async () => {
          await new Promise((r) => setTimeout(r, 600));
          finished = true;
        }),
      ],
      work,
      session,
    });
    await admin`select private.enqueue('tests.eco', 'parar:1', null)`;
    await waitFor(
      async () => (await admin`select 1 from ops.jobs where key = 'parar:1' and state = 'running'`).length > 0,
    );
    await worker.stop();
    expect(finished).toBe(true);
    const [run] = await admin`select outcome from ops.job_runs where key = 'parar:1'`;
    expect(run?.outcome).toBe("done");
    await work.end();
    await session.end();
  });

  it("folds the marks a moment after a write and tells the firm's private channel", async () => {
    const work = open(3);
    const session = open(3);
    const worker = await startWorker({
      process: "t-marks",
      lanes: ["core"],
      kinds: [],
      work,
      session,
      foldMarks: true,
    });
    const [firm] = await admin<
      { id: string }[]
    >`insert into core.firms (name, stand_ins_since) values ('Escritório de Costura', now()) returning id`;
    const folded = await waitFor(
      async () =>
        (await admin`select 1 from ops.firm_marks where org_id = ${firm!.id} and topic = 'configuracao' and rev = 1`)
          .length > 0,
      3_000,
    );
    expect(folded).toBe(true);
    const [dirty] = await admin`select count(*)::int as n from ops.dirty_firms where org_id = ${firm!.id}`;
    expect(dirty?.n).toBe(0);
    const [sent] = await admin`select count(*)::int as n from realtime.messages where topic = ${"firm:" + firm!.id}`;
    expect(sent?.n).toBe(1);
    await worker.stop();
    await work.end();
    await session.end();
  });
});
