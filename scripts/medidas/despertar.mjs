#!/usr/bin/env node
// Measure 3 from the worker's own container (docs/PLANO.md 13.1): how long a job waits between its enqueue and its
// reservation by the worker on the VPS, woken by LISTEN through the session pooler. Both instants come from the
// database's clock (the enqueue's now() and the run's started_at), so no clock of a machine enters the count.
//   node scripts/medidas/despertar.mjs [count]
import postgres from "postgres";
import { pct, readEnv, safeError } from "./env.mjs";

const count = Number(process.argv[2] ?? 10);
const sql = postgres(readEnv("DATABASE_SESSION_URL"), { max: 1, prepare: false, ssl: "require", onnotice: () => {} });
const tag = `medida-despertar-${Date.now()}`;
try {
  const waits = [];
  for (let i = 0; i < count; i += 1) {
    const key = `${tag}:${i}`;
    const [{ at }] = await sql`select now() as at, private.enqueue('ops.health_probe', ${key}, null) as id`;
    let run;
    for (let t = 0; t < 50 && !run; t += 1) {
      await new Promise((r) => setTimeout(r, 100));
      [run] = await sql`select started_at, finished_at from ops.job_runs where key = ${key}`;
    }
    if (run) waits.push(run.started_at.getTime() - at.getTime());
    await new Promise((r) => setTimeout(r, 300));
  }
  console.log(
    `enqueue to reservation, ${waits.length}/${count} reserved: p50 ${pct(waits, 50)} ms, p95 ${pct(waits, 95)} ms, max ${Math.max(...waits)} ms`,
  );
  const [beat] =
    await sql`select process, host is not null as has_host, left(commit, 8) as commit, now() - at as age from ops.worker_beats where process = 'worker'`;
  console.log(
    `beat of ${beat?.process}: commit ${beat?.commit}, ${beat?.age ? `${Math.round(Number(beat.age.seconds ?? 0))} s ago` : "none"}`,
  );
} catch (error) {
  console.error(`wake measurement failed: ${safeError(error)}`);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
