// The synthetic load's measure (docs/PLANO.md F9: a firm of 5,000 cases and 50 firms for the worker). Run only by
// scripts/medidas/carga.mjs, which seeds the database and gives CARGA_DB_URL, CARGA_FIRM, CARGA_PERSON and CARGA_OUT;
// skipped by every other run of the tests. Three measures, written to CARGA_OUT:
//   the worker, on the embedded database only (one worker per database: a hosted one has its own): the hourly net of
//     the cases' state asked over every case, the core lane draining it, then idle ticks with their statements;
//   on a hosted database the worker is the deployed one, and only how fast the queue drains is read;
//   the loaders of /inicio and /casos for the big firm's partner, through the app's own query functions and the real
//     db module (its transactions counted), one cold call and five warm ones each.
import { writeFileSync } from "node:fs";
import postgres, { type Sql } from "postgres";
import { describe, expect, it, vi } from "vitest";
import type { Claims } from "./db.ts";

const url = process.env.CARGA_DB_URL;
const firm = process.env.CARGA_FIRM;
const person = process.env.CARGA_PERSON;
const out = process.env.CARGA_OUT;
const embedded = process.env.CARGA_TARGET === "embedded";
const ssl = process.env.CARGA_SSL === "off" ? false : ("require" as const);

// A loader reads its session from the request's cookies; here the big firm's partner stands for it.
const session = vi.hoisted(() => ({ claims: null as Claims | null }));
vi.mock("./session.ts", () => ({
  currentClaims: async () => session.claims,
  authClient: async () => null,
  requestOrigin: async () => "http://localhost",
}));
vi.mock("next/cache", async (original) => ({
  ...(await original<typeof import("next/cache")>()),
  unstable_cache: <T>(work: T) => work,
  revalidateTag: () => undefined,
  revalidatePath: () => undefined,
}));

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
};
const ms = (value: number) => Math.round(value * 10) / 10;
const sleep = (wait: number) => new Promise((resolve) => setTimeout(resolve, wait));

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

async function commits(admin: Sql): Promise<number> {
  const [row] = await admin<{ n: string }[]>`
    select xact_commit::text as n from pg_stat_database where datname = current_database()`;
  return Number(row?.n ?? 0);
}

async function queued(admin: Sql): Promise<number> {
  const [row] = await admin<{ n: number }[]>`
    select count(*)::int as n from ops.jobs where kind = 'cases.state' and state in ('queued', 'running')`;
  return row?.n ?? 0;
}

async function measureWorker(admin: Sql) {
  const started = performance.now();
  const [net] = await admin<{ n: number }[]>`select worker.reconcile_case_state() as n`;
  const reconcileMs = ms(performance.now() - started);
  const asked = net?.n ?? 0;
  if (!embedded) {
    // The deployed worker drains it: only the queue is read, for at most ten minutes.
    const drainStart = performance.now();
    while ((await queued(admin)) > 0 && performance.now() - drainStart < 600_000) await sleep(1000);
    const left = await queued(admin);
    return { reconcileMs, asked, deployed: { drainedMs: ms(performance.now() - drainStart), left } };
  }
  const { startWorker } = await import("./worker/runtime.ts");
  const { registry } = await import("./worker/registry.ts");
  const asWorker = { connection: { options: "-c role=app_worker" } } as const;
  const { sql: work, counter } = counted(postgres(url!, { max: 5, prepare: false, onnotice: () => {}, ...asWorker }));
  const workerSession = postgres(url!, { max: 3, prepare: false, onnotice: () => {}, ...asWorker });
  const before = await commits(admin);
  const busyStart = performance.now();
  const worker = await startWorker({
    process: "carga",
    lanes: ["core"],
    // A process registers the kinds of its own lanes, as the deployed worker and the court browser each do.
    kinds: registry().filter((kind) => kind.lane === "core"),
    work,
    session: workerSession,
    tickMs: 1000,
    log: () => {},
  });
  let polls = 0;
  while ((await queued(admin)) > 0 && performance.now() - busyStart < 900_000) {
    polls += 1;
    await sleep(250);
  }
  const busyMs = performance.now() - busyStart;
  const busyCommits = (await commits(admin)) - before - polls * 2;
  const [runs] = await admin<{ done: number; failed: number }[]>`
    select count(*) filter (where outcome = 'done')::int as done, count(*) filter (where outcome <> 'done')::int as failed
    from ops.job_runs where kind = 'cases.state'`;
  const [states] = await admin<{ n: number }[]>`select count(*)::int as n from cases.case_state`;
  // Idle: what is left is the tick, once a second here (once a minute in production). Its statements are counted on
  // the worker's own pool; the database's commits are not, since the autovacuum after the seed counts among them.
  await sleep(2000);
  const idleBefore = counter.n;
  await sleep(10_000);
  const idleStatements = counter.n - idleBefore;
  const otherLanes = await admin<{ kind: string; n: number }[]>`
    select kind, count(*)::int as n from ops.jobs where state = 'queued' and run_at <= now() group by kind order by kind`;
  await worker.stop(10_000);
  await work.end({ timeout: 5 });
  await workerSession.end({ timeout: 5 });
  return {
    reconcileMs,
    asked,
    busy: {
      jobs: runs?.done ?? 0,
      failed: runs?.failed ?? 0,
      statesStored: states?.n ?? 0,
      drainedMs: ms(busyMs),
      jobsPerSecond: ms(((runs?.done ?? 0) * 1000) / busyMs),
      transactionsPerJob: runs?.done ? ms(busyCommits / runs.done) : null,
    },
    idle: {
      seconds: 10,
      tickMs: 1000,
      statements: idleStatements,
      dueForOtherLanes: Object.fromEntries(otherLanes.map((row) => [row.kind, row.n])),
    },
  };
}

describe.skipIf(!url || !firm || !person || !out)("the synthetic load", () => {
  it(
    "measures the worker and the loaders of /inicio and /casos for the big firm",
    { timeout: 30 * 60_000 },
    async () => {
      process.env.APP_DATABASE_URL = process.env.CARGA_APP_URL || url;
      process.env.DATABASE_SSL = ssl ? "on" : "off";
      const admin = postgres(url!, { max: 2, prepare: false, ssl, onnotice: () => {} });
      try {
        const worker = await measureWorker(admin);

        const db = await import("./db.ts");
        const trabalho = await import("../domains/trabalho/index.ts");
        const plataforma = await import("../domains/plataforma/index.ts");
        const identidade = await import("../domains/identidade/index.ts");
        const casos = await import("../domains/casos/index.ts");
        const [signed] = await admin<{ id: string }[]>`
        insert into auth.sessions (id, user_id, created_at, updated_at, aal)
        values (gen_random_uuid(), ${person!}, now(), now(), 'aal2') returning id`;
        const claims: Claims = { sub: person!, role: "authenticated", aal: "aal2", session_id: signed!.id };
        session.claims = claims;
        const period = trabalho.periodOf(undefined, new Date());
        const month = trabalho.periodOf("30-dias", new Date());
        const list = { view: "abertos", area: null, type: null, query: null, page: 1, size: 25 } as const;
        const loaders: Record<string, () => Promise<unknown>> = {
          "plataforma.readFrame": () => plataforma.readFrame(claims),
          "trabalho.readHomeCases": () => trabalho.readHomeCases(claims),
          "identidade.readSetupFacts": () => identidade.readSetupFacts(claims),
          "trabalho.readNightSummary": () => trabalho.readNightSummary(claims),
          "trabalho.readHomeNumbers (7 dias)": () => trabalho.readHomeNumbers(claims, period.from, period.to),
          "trabalho.readHomeNumbers (30 dias)": () => trabalho.readHomeNumbers(claims, month.from, month.to),
          "trabalho.readWorkTimeline": () => trabalho.readWorkTimeline(claims, period.from),
          "trabalho.readHomeWeek": () => trabalho.readHomeWeek(claims),
          "plataforma.readWaiting": () => plataforma.readWaiting(claims),
          "casos.readCases (abertos, 25)": () => casos.readCases(claims, list),
          "casos.readCases (abertos, 100, página 20)": () => casos.readCases(claims, { ...list, page: 20, size: 100 }),
          "casos.readCases (busca por nome)": () => casos.readCases(claims, { ...list, query: "Pessoa Carga 4321" }),
        };
        const measured: Record<
          string,
          { coldMs: number; warmMedianMs: number; warmMaxMs: number; transactions: number }
        > = {};
        for (const [name, load] of Object.entries(loaders)) {
          const times: number[] = [];
          let transactions = 0;
          for (let run = 0; run < 6; run += 1) {
            const started = performance.now();
            const { result, transactions: n } = await db.counted(load);
            times.push(performance.now() - started);
            transactions = n;
            // A loader that read nothing answers null; one that failed would have thrown.
            expect(result, `${name} answered`).not.toBeUndefined();
          }
          const warm = times.slice(1);
          measured[name] = {
            coldMs: ms(times[0]!),
            warmMedianMs: ms(median(warm)),
            warmMaxMs: ms(Math.max(...warm)),
            transactions,
          };
        }
        // The case list's four reads, each alone, to say which one weighs.
        const parts: Record<string, number> = {};
        for (const [name, statement] of Object.entries({
          "api.cases_list": (tx: Parameters<Parameters<typeof db.read>[1]>[0]) =>
            tx`select * from api.cases_list('abertos', null::uuid, null, null, 1, 25)`,
          "api.cases_counts": (tx: Parameters<Parameters<typeof db.read>[1]>[0]) =>
            tx`select * from api.cases_counts(null::uuid, null)`,
          "api.case_choices": (tx: Parameters<Parameters<typeof db.read>[1]>[0]) =>
            tx`select * from api.case_choices()`,
          "api.case_types": (tx: Parameters<Parameters<typeof db.read>[1]>[0]) =>
            tx`select * from api.case_types(null::uuid)`,
        })) {
          const times: number[] = [];
          for (let run = 0; run < 4; run += 1) {
            const started = performance.now();
            await db.read(claims, (tx) => [statement(tx)] as const);
            times.push(performance.now() - started);
          }
          parts[name] = ms(median(times.slice(1)));
        }
        const [open] = await admin<{ n: number }[]>`
        select count(*)::int as n from cases.cases where org_id = ${firm!}`;
        writeFileSync(
          out!,
          JSON.stringify({ cases: open?.n ?? 0, worker, loaders: measured, caseListParts: parts }, null, 2),
        );
        session.claims = null;
      } finally {
        await admin.end({ timeout: 5 });
      }
    },
  );
});
