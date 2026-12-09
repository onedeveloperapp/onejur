// The queue under concurrent reservations (docs/PLANO.md 4.8, the worker's seam), on a copy of the test template:
//   npm run test:db:tools
// Each connection takes the worker's role, as the worker's pool will.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import postgres from "postgres";

const url = process.env.EMBEDDED_DB_URL;
if (!url) throw new Error("Run through the embedded runner: npm run test:db:tools");
const open = (max = 1) => postgres(url, { max, prepare: false, onnotice: () => {} });
const admin = open();
const workers = [];

before(async () => {
  for (let i = 0; i < 4; i += 1) {
    const sql = open();
    await sql`set role app_worker`;
    workers.push(sql);
  }
});

after(async () => {
  for (const sql of workers) await sql.end({ timeout: 5 });
  await admin.end({ timeout: 5 });
});

const claim = (sql, name, limit = 10) =>
  sql`select id, key from worker.claim(${name}, array['tests.eco'], array['core'], ${limit})`;

test("two reservations at once: each job goes to exactly one worker", async () => {
  await admin`update ops.lanes set concurrency = 8 where lane = 'core'`;
  for (let round = 0; round < 20; round += 1) {
    const key = `dupla:${round}`;
    await admin`select private.enqueue('tests.eco', ${key}, null)`;
    const [a, b] = await Promise.all([claim(workers[0], "wA"), claim(workers[1], "wB")]);
    assert.equal(a.length + b.length, 1, `round ${round}: one reservation, not ${a.length + b.length}`);
    const taker = a.length ? "wA" : "wB";
    const [{ ok }] = await admin`select worker.finish(${(a[0] ?? b[0]).id}, ${taker}) as ok`;
    assert.equal(ok, true);
  }
});

test("an event while its subject runs makes exactly one more run, after the first", async () => {
  await admin`select private.enqueue('tests.eco', 'turno:1', null)`;
  const [first] = await claim(workers[0], "wA");
  assert.equal(first.key, "turno:1");
  await Promise.all(
    [0, 1, 2, 3, 4].map((i) => workers[(i % 3) + 1]`select private.enqueue('tests.eco', 'turno:1', null)`),
  );
  const [{ waiting }] =
    await admin`select count(*)::int as waiting from ops.jobs where key = 'turno:1' and state = 'queued'`;
  assert.equal(waiting, 1, "five events while it ran wait as one");
  const during = await Promise.all([claim(workers[1], "wB"), claim(workers[2], "wC")]);
  assert.equal(during.flat().length, 0, "nothing of the subject runs while it runs");
  await admin`select worker.finish(${first.id}, 'wA')`;
  const next = await Promise.all([claim(workers[1], "wB"), claim(workers[2], "wC")]);
  assert.equal(next.flat().length, 1, "exactly one more run");
  const [second] = next.flat();
  await admin`select worker.finish(${second.id}, ${next[0].length ? "wB" : "wC"})`;
  const after = await claim(workers[3], "wD");
  assert.equal(after.length, 0, "and no third");
});

test("concurrent reservations never go past a lane's concurrency", async () => {
  await admin`update ops.lanes set concurrency = 3 where lane = 'core'`;
  for (let i = 0; i < 10; i += 1) await admin`select private.enqueue('tests.eco', ${`lote:${i}`}, null)`;
  const taken = await Promise.all(workers.map((sql, i) => claim(sql, `w${i}`, 10)));
  assert.equal(taken.flat().length, 3, `three running, not ${taken.flat().length}`);
  await admin`update ops.lanes set concurrency = 8 where lane = 'core'`;
});
