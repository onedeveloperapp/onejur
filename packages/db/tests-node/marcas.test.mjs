// The marks' NOTIFY (docs/PLANO.md 4.2): only the transaction that turns a firm from clean to dirty notifies, so an
// ordinary commit sends none. On a copy of the test template: npm run test:db:tools.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import postgres from "postgres";

const url = process.env.EMBEDDED_DB_URL;
if (!url) throw new Error("Run through the embedded runner: npm run test:db:tools");
const admin = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
const listener = postgres(url, { max: 1, prepare: false, onnotice: () => {} });

after(async () => {
  await listener.end({ timeout: 5 });
  await admin.end({ timeout: 5 });
});

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

test("one NOTIFY per firm turned dirty, none while it stays dirty, and one again after the fold", async () => {
  const heard = [];
  await listener.listen("marcas", (payload) => heard.push(payload));
  const [firm] = await admin`insert into core.firms (name) values ('Escritório das Marcas') returning id`;
  await pause(300);
  assert.deepEqual(heard, [firm.id], "the firm's creation turned it dirty: one notify");
  await admin`update core.firms set name = 'Escritório das Marcas 2' where id = ${firm.id}`;
  await admin`update core.firms set name = 'Escritório das Marcas 3' where id = ${firm.id}`;
  await pause(300);
  assert.equal(heard.length, 1, "two more commits while dirty notify nothing");
  await admin`select worker.fold_marks()`;
  await admin`update core.firms set name = 'Escritório das Marcas 4' where id = ${firm.id}`;
  await pause(300);
  assert.equal(heard.length, 2, "after the fold, the next write notifies once");
});
