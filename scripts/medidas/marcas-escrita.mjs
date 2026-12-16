#!/usr/bin/env node
// Measure 8 (docs/PLANO.md 13): what the marks cost a write. On a copy of the test template, two tables alike, one
// with the generated statement triggers of a table that moves a mark and one without: a write of one row (the 95th
// percentile, with the firm already dirty and with the firm turned dirty at each write, which notifies), an import of
// 5,000 rows of 5,000 cases in one statement, and the commits per second of 8 and 16 writers at once, of one firm and
// of a firm each, with the worker folding and without. Writes the numbers into budgets.json ("marks").
//   node scripts/db/embedded.mjs --no-tests --then "node scripts/medidas/marcas-escrita.mjs"
import fs from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { ROOT } from "../db/lib.mjs";
import { pct } from "./env.mjs";

const url = process.env.EMBEDDED_DB_URL;
if (!url) throw new Error("Run through the embedded runner (see the header).");
const options = { prepare: false, onnotice: () => {} };
const admin = postgres(url, { ...options, max: 1 });

const ms = (t) => Number((performance.now() - t).toFixed(3));
const round = (n, d = 2) => Number(n.toFixed(d));
const median = (values) => pct(values, 50);

await admin.unsafe(`
  create schema medida;
  create table medida.com (id bigint generated always as identity primary key, org_id uuid not null, case_id uuid, v int not null);
  create table medida.sem (id bigint generated always as identity primary key, org_id uuid not null, case_id uuid, v int not null);
  insert into ops.mark_sources (table_name, state, topic, firm_column, case_column, case_topic)
  values ('medida.com', 'marks', 'medida', 'org_id', 'case_id', 'medida');
  create trigger marks_insert after insert on medida.com referencing new table as new_rows
    for each statement execute function private.mark_rows();
  create trigger marks_update after update on medida.com referencing new table as new_rows
    for each statement execute function private.mark_rows();
  create trigger marks_delete after delete on medida.com referencing old table as old_rows
    for each statement execute function private.mark_rows();
`);
const firms = (
  await admin`
  insert into core.firms (name, stand_ins_since) select 'Escritório da Medida ' || g, now() from generate_series(1, 16) g returning id`
).map((r) => r.id);
await admin`select worker.fold_marks(1000)`;

// ---------- One row ----------

async function oneRow(table, { flip }) {
  const times = [];
  for (let i = 0; i < 600; i += 1) {
    if (flip) await admin`select worker.fold_marks(1000)`;
    const t = performance.now();
    await admin`insert into ${admin(table)} (org_id, case_id, v) values (${firms[0]}, gen_random_uuid(), ${i})`;
    if (i >= 100) times.push(ms(t)); // the first hundred warm the plans and the caches
  }
  return { p50: round(pct(times, 50), 3), p95: round(pct(times, 95), 3) };
}
const single = {
  without: await oneRow("medida.sem", { flip: false }),
  with_dirty: await oneRow("medida.com", { flip: false }),
  with_notify: await oneRow("medida.com", { flip: true }),
};

// ---------- An import of 5,000 rows ----------

async function importRows(table) {
  const times = [];
  for (let i = 0; i < 7; i += 1) {
    await admin`select worker.fold_marks(1000)`;
    const t = performance.now();
    await admin`
      insert into ${admin(table)} (org_id, case_id, v)
      select ${firms[1]}, gen_random_uuid(), g from generate_series(1, 5000) g`;
    if (i >= 2) times.push(ms(t));
  }
  return round(median(times), 1);
}
const imports = { without: await importRows("medida.sem"), with: await importRows("medida.com") };

// ---------- Writers at once ----------

async function writers(count, table, { oneFirm, folding }) {
  const pools = Array.from({ length: count }, () => postgres(url, { ...options, max: 1 }));
  const folder = postgres(url, { ...options, max: 1 });
  let stop = false;
  let commits = 0;
  const seconds = 4;
  const fold = (async () => {
    while (folding && !stop) {
      await folder`select worker.fold_marks(1000)`;
      await new Promise((r) => setTimeout(r, 300));
    }
  })();
  const started = performance.now();
  await Promise.all(
    pools.map(async (sql, w) => {
      const firm = oneFirm ? firms[2] : firms[w % firms.length];
      while (performance.now() - started < seconds * 1000) {
        await sql`insert into ${sql(table)} (org_id, case_id, v) values (${firm}, gen_random_uuid(), ${w})`;
        commits += 1;
      }
    }),
  );
  stop = true;
  await fold;
  await Promise.all([...pools, folder].map((sql) => sql.end({ timeout: 5 })));
  await admin`select worker.fold_marks(1000)`;
  return Math.round(commits / seconds);
}
const concurrent = {};
for (const count of [8, 16]) {
  concurrent[count] = {
    without: await writers(count, "medida.sem", { oneFirm: false, folding: false }),
    one_firm: await writers(count, "medida.com", { oneFirm: true, folding: false }),
    one_firm_folding: await writers(count, "medida.com", { oneFirm: true, folding: true }),
    a_firm_each_folding: await writers(count, "medida.com", { oneFirm: false, folding: true }),
  };
}
await admin.end({ timeout: 5 });

// ---------- The record ----------

const marks = {
  about:
    "Measure 8 (docs/PLANO.md 13), on the embedded PostgreSQL 17 of this machine, so the numbers compare a table with the marks' triggers against one without, never against the hosted project. Milliseconds of one autocommitted insert (p50 and p95, after 100 to warm), the median of five imports of 5,000 rows of 5,000 cases in one statement, and commits per second of 8 and 16 writers for 4 s. The budget is the overhead: a row's p95 with the marks at most rowOverheadMs over the one without, an import at most importRatio times it, and the writers at most writerLoss slower.",
  budget: { rowOverheadMs: 1, importRatio: 3.5, writerLoss: 0.5 },
  measured: new Date().toISOString().slice(0, 10),
  single_row_ms: single,
  import_5000_ms: imports,
  commits_per_second: concurrent,
};
const file = path.join(ROOT, "budgets.json");
const budgets = JSON.parse(fs.readFileSync(file, "utf8"));
budgets.marks = marks;
fs.writeFileSync(file, `${JSON.stringify(budgets, null, 2)}\n`);
console.log(
  JSON.stringify({ single_row_ms: single, import_5000_ms: imports, commits_per_second: concurrent }, null, 2),
);
