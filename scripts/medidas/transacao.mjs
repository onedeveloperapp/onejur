#!/usr/bin/env node
// Measure 9 of docs/PLANO.md 13.1, from wherever it runs: one transaction per request through the transaction pooler,
// with prepare off, in three shapes, alone and with ten at once on a pool of five:
//   a) each setting its own statement (the claims and timeouts, set local role, the read): five round trips;
//   b) the role, the claims and the timeouts in one select of set_config, then the read: four;
//   c) as b, with the two statements pipelined inside the transaction: three.
//   node scripts/medidas/transacao.mjs [count]
import postgres from "postgres";
import { hostOf, pct, readEnv, safeError } from "./env.mjs";

const count = Number(process.argv[2] ?? 30);
const url = readEnv("DATABASE_URL");
const claims = JSON.stringify({ sub: "00000000-0000-0000-0000-000000000000", role: "authenticated", aal: "aal1" });

const shapes = {
  a: (tx) =>
    (async () => {
      await tx`select set_config('request.jwt.claims', ${claims}, true), set_config('statement_timeout', '5s', true), set_config('lock_timeout', '2s', true)`;
      await tx.unsafe("set local role authenticated");
      await tx`select current_user as who`;
    })(),
  b: (tx) =>
    (async () => {
      await tx`select set_config('request.jwt.claims', ${claims}, true), set_config('role', 'authenticated', true), set_config('statement_timeout', '5s', true), set_config('lock_timeout', '2s', true)`;
      const [row] = await tx`select current_user as who`;
      if (row.who !== "authenticated") throw new Error("the role was not taken");
    })(),
  c: (tx) => [
    tx`select set_config('request.jwt.claims', ${claims}, true), set_config('role', 'authenticated', true), set_config('statement_timeout', '5s', true), set_config('lock_timeout', '2s', true)`,
    tx`select current_user as who`,
  ],
};

async function oneTransaction(sql, shape) {
  const t = performance.now();
  await sql.begin((tx) => shapes[shape](tx));
  return performance.now() - t;
}

const sql = postgres(url, {
  max: 5,
  prepare: false,
  ssl: "require",
  connect_timeout: 20,
  idle_timeout: 10,
  onnotice: () => {},
});
try {
  await oneTransaction(sql, "a");
  console.log(`host ${hostOf(url)} (transaction pooler, prepare off, pool of 5)`);
  for (const shape of Object.keys(shapes)) {
    const alone = [];
    for (let i = 0; i < count; i += 1) alone.push(await oneTransaction(sql, shape));
    const started = performance.now();
    const together = await Promise.all(Array.from({ length: 10 }, () => oneTransaction(sql, shape)));
    const wall = performance.now() - started;
    console.log(
      `shape ${shape}: alone p50 ${pct(alone, 50).toFixed(0)} ms, p95 ${pct(alone, 95).toFixed(0)} ms; ten at once, all done in ${wall.toFixed(0)} ms (max ${Math.max(...together).toFixed(0)} ms)`,
    );
  }
} catch (error) {
  console.error(`transaction measurement failed: ${safeError(error)}`);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
