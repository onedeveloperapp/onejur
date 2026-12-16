#!/usr/bin/env node
// The synthetic load (docs/PLANO.md F9; 4.8): seeds one firm of 5,000 cases (its clients, a share of them in court with
// deadlines and hearings) and 50 firms of ten cases for the worker, all invented and named as load ("Pessoa Carga
// 0001", firms "Carga Sintética ..."); measures the worker (busy on the hourly net of the cases' state, then idle) and
// the loaders of /inicio and /casos for the big firm, through apps/web/src/infra/carga.test.ts; and deletes what it
// seeded, found by its mark: the firms named "Carga Sintética" made by people of @carga.exemplo.test.
//
//   node scripts/db/embedded.mjs --no-tests --then "node scripts/medidas/carga.mjs --target embedded"
//   node scripts/medidas/carga.mjs --target dev [--cases 5000] [--firms 50] [--keep] [--out file.json]
//   node scripts/medidas/carga.mjs --target dev --cleanup
//
// --target is required and names the database: embedded (EMBEDDED_DB_URL, given by the embedded runner), dev
// (DATABASE_URL of apps/web/.env.local) or staging (CARGA_DATABASE_URL, with CARGA_APP_DATABASE_URL, CARGA_SUPABASE_URL
// and CARGA_SUPABASE_SECRET_KEY). The database must say it is that one (ops.environment: testes, desenvolvimento,
// homologacao); one marked producao is always refused. The free development project is not a place for load tests
// (docs/PLANO.md 3.1): run it there only when asked, once, and it cleans up after itself. It prints no credential.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import postgres from "postgres";
import { ROOT } from "../db/lib.mjs";
import { readEnv, safeError } from "./env.mjs";

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);

const TARGETS = { embedded: "testes", dev: "desenvolvimento", staging: "homologacao" };
const target = value("--target", null);
if (!target || !(target in TARGETS)) {
  console.error("Say which database: --target embedded | dev | staging. Production is never a target.");
  process.exit(2);
}
const CASES = Number(value("--cases", 5000));
const FIRMS = Number(value("--firms", 50));
const MARK_FIRM = "Carga Sintética";
const MARK_MAIL = "@carga.exemplo.test";
const run = Date.now().toString(36);

function connection() {
  if (target === "embedded") {
    if (!process.env.EMBEDDED_DB_URL)
      throw new Error("EMBEDDED_DB_URL is not set: run under scripts/db/embedded.mjs --then.");
    return { url: process.env.EMBEDDED_DB_URL, app: null, ssl: false };
  }
  if (target === "dev") return { url: readEnv("DATABASE_URL"), app: readEnv("APP_DATABASE_URL"), ssl: "require" };
  const url = process.env.CARGA_DATABASE_URL;
  const app = process.env.CARGA_APP_DATABASE_URL;
  if (!url || !app) throw new Error("CARGA_DATABASE_URL and CARGA_APP_DATABASE_URL name the staging database.");
  return { url, app, ssl: "require" };
}

/** The admin API of the hosted project, for the invented people (the embedded one has no service). */
function authAdmin() {
  if (target === "embedded") return null;
  const base = new URL(target === "dev" ? readEnv("SUPABASE_URL") : process.env.CARGA_SUPABASE_URL).origin;
  const secret = target === "dev" ? readEnv("SUPABASE_SECRET_KEY") : process.env.CARGA_SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("CARGA_SUPABASE_SECRET_KEY is not set.");
  return async (pathname, method, body) => {
    const r = await fetch(`${base}${pathname}`, {
      method,
      headers: { apikey: secret, authorization: `Bearer ${secret}`, "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!r.ok)
      throw new Error(`${method} ${pathname.split("?")[0].replace(/[0-9a-f-]{36}/gu, ":id")} answered ${r.status}`);
    const text = await r.text();
    return text ? JSON.parse(text) : null;
  };
}

const { url, app, ssl } = connection();
const sql = postgres(url, { max: 4, prepare: false, ssl, onnotice: () => {}, connect_timeout: 20 });
const admin = authAdmin();
const say = (line) => console.log(line);
const clock = () => {
  const started = performance.now();
  return () => Math.round(performance.now() - started);
};

async function checkTarget() {
  const [row] = await sql`
    select case when to_regclass('ops.environment') is null then null else (select name from ops.environment) end as name`;
  if (row?.name === "producao") throw new Error("This database is marked producao: never a target.");
  if (row?.name !== TARGETS[target]) {
    throw new Error(
      `This database is marked ${row?.name ?? "nothing"}, and --target ${target} asks ${TARGETS[target]}.`,
    );
  }
}

/** An invented person of the load, confirmed, with a verified second factor (D3), as the test fixture makes one. */
async function person(n) {
  const email = `carga.${String(n).padStart(2, "0")}.${run}${MARK_MAIL}`;
  const name = n === 0 ? "Sócia Carga" : `Sócia Carga ${String(n).padStart(2, "0")}`;
  let id;
  if (admin) {
    const made = await admin("/auth/v1/admin/users", "POST", {
      email,
      password: `Ca-${run}-${Math.random().toString(36).slice(2)}`,
      email_confirm: true,
      user_metadata: { display_name: name },
    });
    id = made.id;
  } else {
    [{ id }] = await sql`
      insert into auth.users (id, email, aud, role, created_at, updated_at, email_confirmed_at, raw_user_meta_data)
      values (gen_random_uuid(), ${email}, 'authenticated', 'authenticated', now(), now(), now(),
        ${sql.json({ display_name: name })})
      returning id`;
  }
  await sql`
    insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
    values (gen_random_uuid(), ${id}, 'totp', 'verified', now(), now())`;
  return id;
}

/** A firm of the load with its partner, its setup answered and its areas. */
async function firm(owner, name) {
  const [f] =
    await sql`insert into core.firms (name, created_by, setup_answered_at, stand_ins_since) values (${name}, ${owner}, now(), now()) returning id`;
  await sql`
    insert into core.memberships (org_id, user_id, role, firm_function, setup_answered_at)
    values (${f.id}, ${owner}, 'owner', 'socio', now())`;
  await sql`
    insert into core.firm_entitlements (org_id, plan_key, source, limits)
    select ${f.id}, key, 'founding', limits from billing.plans where key = 'cortesia'`;
  const areas = await sql`
    insert into core.firm_areas (org_id, law_area, name, source)
    values (${f.id}, 'consumidor', 'Consumidor', 'person'), (${f.id}, 'civel', 'Cível', 'person') returning id`;
  return { id: f.id, areas: areas.map((a) => a.id) };
}

/**
 * The cases of a firm in a few set statements: the people, the cases spread over the last year, each with its author;
 * a share in court (lawsuits of 2099 with their check digits), each with a deadline, and some with a hearing.
 */
async function cases(org, owner, areas, count, courtShare, offset = 0) {
  await sql`
    insert into core.people (org_id, full_name, phone, city, uf, created_by)
    select ${org}, 'Pessoa Carga ' || lpad((${offset} + i)::text, 4, '0'), '6299' || lpad(i::text, 7, '0'), 'Goiânia', 'GO',
      ${owner}
    from generate_series(1, ${count}) i`;
  await sql`
    insert into cases.cases (org_id, number, area_id, origin, responsible_id, opened_by, opened_at, stage_since)
    select ${org}, i, (${areas}::uuid[])[1 + i % 2], 'hand', ${owner}, ${owner}, now() - (i % 365) * interval '1 day',
      now() - (i % 365) * interval '1 day'
    from generate_series(1, ${count}) i`;
  await sql`
    insert into cases.parties (case_id, org_id, person_id, role)
    select c.id, c.org_id, p.id, 'author'
    from cases.cases c
    join core.people p on p.org_id = c.org_id and p.full_name = 'Pessoa Carga ' || lpad((${offset} + c.number)::text, 4, '0')
    where c.org_id = ${org}`;
  const inCourt = Math.floor(count * courtShare);
  if (inCourt === 0) return;
  // NNNNNNN DD 2099 8 09 OOOO: the check digits by the CNJ's rule (Resolução 65/2008), modulo 97.
  await sql`
    insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status, filed_on, opponent_name)
    select c.org_id, c.id,
      n || lpad((98 - ((n || '2099' || '8' || '09' || '0001')::numeric * 100 % 97))::text, 2, '0') || '2099809' || '0001',
      'TJGO', 'juizado', 'Goiânia', 'import', 'filed', current_date - (c.number % 300), 'Empresa Carga Ltda.'
    from cases.cases c
    cross join lateral (select lpad((${offset} * 10 + c.number)::text, 7, '0') as n) x
    where c.org_id = ${org} and c.number <= ${inCourt}`;
  await sql`update cases.cases set stage = 'filed' where org_id = ${org} and number <= ${inCourt}`;
  await sql`
    insert into lawsuits.lawyers (lawsuit_id, org_id, user_id)
    select l.id, l.org_id, ${owner} from lawsuits.lawsuits l where l.org_id = ${org}`;
  await sql`
    insert into lawsuits.deadlines (org_id, lawsuit_id, case_id, title, days, trigger, start_on, origin, status, due_on,
      confirmed_on, internal_on)
    select l.org_id, l.id, l.case_id, 'Réplica à contestação', 15, 'day', current_date - 10, 'person', 'open',
      current_date + (c.number % 60) - 10, current_date + (c.number % 60) - 10, current_date + (c.number % 60) - 12
    from lawsuits.lawsuits l join cases.cases c on c.id = l.case_id where l.org_id = ${org}`;
  await sql`
    insert into lawsuits.hearings (org_id, lawsuit_id, case_id, kind, starts_at, mode, origin, attendee_user)
    select l.org_id, l.id, l.case_id, 'conciliacao',
      date_trunc('day', now()) + (c.number % 30) * interval '1 day' + interval '14 hours', 'videoconferencia', 'person',
      ${owner}
    from lawsuits.lawsuits l join cases.cases c on c.id = l.case_id where l.org_id = ${org} and c.number % 10 = 0`;
}

async function seed() {
  const time = clock();
  const owner = await person(0);
  const big = await firm(owner, `${MARK_FIRM} · Escritório Grande ${run}`);
  await cases(big.id, owner, big.areas, CASES, 0.4);
  say(`seeded the big firm: ${CASES} cases, ${Math.floor(CASES * 0.4)} in court (${time()} ms)`);
  const small = clock();
  for (let n = 1; n <= FIRMS; n += 1) {
    const one = await person(n);
    const f = await firm(one, `${MARK_FIRM} · Escritório ${String(n).padStart(2, "0")} ${run}`);
    await cases(f.id, one, f.areas, 10, 0.3, n * 10_000);
  }
  say(`seeded ${FIRMS} firms of 10 cases each (${small()} ms)`);
  const [counted] = await sql`
    select (select count(*)::int from cases.cases c join core.firms f on f.id = c.org_id where f.name like ${`${MARK_FIRM}%`}) as cases,
      (select count(*)::int from lawsuits.lawsuits l join core.firms f on f.id = l.org_id where f.name like ${`${MARK_FIRM}%`}) as lawsuits,
      (select count(*)::int from lawsuits.deadlines d join core.firms f on f.id = d.org_id where f.name like ${`${MARK_FIRM}%`}) as deadlines,
      (select count(*)::int from lawsuits.hearings h join core.firms f on f.id = h.org_id where f.name like ${`${MARK_FIRM}%`}) as hearings`;
  say(`in all: ${JSON.stringify(counted)}`);
  return { firm: big.id, person: owner, seedMs: time() };
}

/** Deletes what any run of the load seeded in this database, found by its mark. */
async function cleanup() {
  const time = clock();
  const people = (await sql`select id from auth.users where email like ${`%${MARK_MAIL}`}`).map((r) => r.id);
  const firms = people.length
    ? (
        await sql`select id from core.firms where name like ${`${MARK_FIRM}%`} and created_by = any(${people}::uuid[])`
      ).map((r) => r.id)
    : [];
  if (firms.length) await sql`delete from ops.jobs where org_id = any(${firms}::uuid[])`;
  await sql.begin(async (tx) => {
    await tx`select set_config('app.erasure', 'on', true)`;
    if (firms.length) await tx`delete from ops.audit_events where org_id = any(${firms}::uuid[])`;
    if (firms.length) await tx`delete from core.firms where id = any(${firms}::uuid[])`;
    if (people.length) await tx`delete from ops.audit_events where actor_id = any(${people}::uuid[])`;
  });
  for (const id of people) {
    if (admin) await admin(`/auth/v1/admin/users/${id}`, "DELETE").catch(() => null);
    else await sql`delete from auth.users where id = ${id}`;
  }
  const [left] = await sql`
    select (select count(*)::int from auth.users where email like ${`%${MARK_MAIL}`}) as people,
      (select count(*)::int from core.firms where name like ${`${MARK_FIRM}%`}) as firms`;
  say(
    `cleanup: ${firms.length} firms and ${people.length} people deleted, left ${JSON.stringify(left)} (${time()} ms)`,
  );
  return left;
}

function measure(seeded) {
  const out = value("--out", path.join(os.tmpdir(), `onejur-carga-${target}-${run}.json`));
  const vitest = path.join(ROOT, "node_modules", "vitest", "vitest.mjs");
  const done = spawnSync(process.execPath, [vitest, "run", "--root", "apps/web", "src/infra/carga.test.ts"], {
    cwd: ROOT,
    stdio: "inherit",
    env: {
      ...process.env,
      CARGA_TARGET: target,
      CARGA_DB_URL: url,
      CARGA_APP_URL: app ?? "",
      CARGA_SSL: ssl ? "on" : "off",
      CARGA_FIRM: seeded.firm,
      CARGA_PERSON: seeded.person,
      CARGA_OUT: out,
    },
  });
  if (done.status !== 0 || !fs.existsSync(out)) throw new Error("The measure failed (see the test's lines above).");
  const result = JSON.parse(fs.readFileSync(out, "utf8"));
  say(JSON.stringify({ target, seedMs: seeded.seedMs, ...result }, null, 2));
  say(`written to ${out}`);
}

try {
  await checkTarget();
  if (flag("--cleanup")) {
    await cleanup();
  } else {
    let seeded;
    try {
      seeded = await seed();
      measure(seeded);
    } finally {
      if (!flag("--keep")) await cleanup();
    }
  }
} catch (error) {
  console.error(`the load stopped: ${error instanceof Error && !error.code ? error.message : safeError(error)}`);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
