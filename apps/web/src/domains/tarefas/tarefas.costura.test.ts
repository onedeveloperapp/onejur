// The tasks and the POPs through the app's own code against the embedded database (parity TR-035, TR-A08): the limits of
// a task declared once, the command's schema, the database's command and the column's check refusing the same text past
// the same number (a title of 161 letters is refused everywhere, never cut; one of 160 is kept); and the POP of a case
// opened applied by OneJur, the worker's handler counting each step's day by the rule tarefa-v1 over the case's place and
// the database making the tasks with the rule's version. An invented firm, person and case. Run by npm run test:costura,
// which gives EMBEDDED_DB_URL.
import { popDays, TASK_LIMITS, TASK_RULE_VERSION } from "@onejur/rules/tarefa";
import postgres, { type Sql } from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Claims } from "../../infra/db.ts";
import type { JobContext, JobRow } from "../../infra/worker/types.ts";
import { TASK_FIELDS } from "./commands.ts";
import { handlers } from "./work/handlers.ts";

const url = process.env.EMBEDDED_DB_URL;
const asWorker = { connection: { options: "-c role=app_worker" } } as const;

describe.skipIf(!url)("the tasks and the POPs", () => {
  let admin: Sql;
  let work: Sql;
  let firm = "";
  let person = "";
  let claims: Claims;

  beforeAll(async () => {
    process.env.APP_DATABASE_URL = url;
    process.env.DATABASE_SSL = "off";
    admin = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
    work = postgres(url ?? "", { max: 2, prepare: false, onnotice: () => {}, ...asWorker });
    const [p] = await admin<{ id: string }[]>`select tests.person('tarefas.a') as id`;
    person = p!.id;
    const [f] = await admin<{ id: string }[]>`select tests.firm('Escritório Tarefas A', ${person}) as id`;
    firm = f!.id;
    const [s] = await admin<{ id: string }[]>`
      insert into auth.sessions (id, user_id, created_at, updated_at, aal)
      values (gen_random_uuid(), ${person}, now(), now(), 'aal2') returning id`;
    claims = { sub: person, role: "authenticated", aal: "aal2", session_id: s!.id };
  });

  afterAll(async () => {
    if (!admin) return;
    await admin`delete from ops.jobs where kind like 'work.pop%'`;
    await admin.begin(async (tx) => {
      await tx`select set_config('app.erasure', 'on', true)`;
      await tx`delete from core.firms where id = ${firm}`;
    });
    await work.end({ timeout: 5 });
    await admin.end({ timeout: 5 });
  });

  it("holds a task's limits once: the schema, the command and the column refuse past the same number", async () => {
    expect(TASK_FIELDS.safeParse({ title: "a".repeat(TASK_LIMITS.title) }).success).toBe(true);
    expect(TASK_FIELDS.safeParse({ title: "a".repeat(TASK_LIMITS.title + 1) }).success).toBe(false);
    expect(TASK_FIELDS.safeParse({ title: "Ok", notes: "n".repeat(TASK_LIMITS.notes + 1) }).success).toBe(false);

    const checks = await admin<{ name: string; def: string }[]>`
      select conname as name, pg_get_constraintdef(oid) as def from pg_constraint
      where conname in ('tasks_title', 'tasks_notes', 'task_checklist_text', 'task_comments_body', 'task_columns_name',
                        'pops_name', 'task_comments_mentions')`;
    const def = (name: string) => checks.find((c) => c.name === name)?.def ?? "";
    expect(def("tasks_title")).toContain(`${TASK_LIMITS.title}`);
    expect(def("tasks_notes")).toContain(`${TASK_LIMITS.notes}`);
    expect(def("task_checklist_text")).toContain(`${TASK_LIMITS.checklistItem}`);
    expect(def("task_comments_body")).toContain(`${TASK_LIMITS.comment}`);
    expect(def("task_columns_name")).toContain(`${TASK_LIMITS.columnName}`);
    expect(def("pops_name")).toContain(`${TASK_LIMITS.popName}`);
    expect(def("task_comments_mentions")).toContain(`${TASK_LIMITS.mentions}`);

    const db = await import("../../infra/db.ts");
    const kept = await db.write(claims, async (tx) => {
      const [row] = await tx<{ id: string }[]>`
        select api.task_save(null, ${tx.json({ title: "a".repeat(TASK_LIMITS.title) })}::jsonb) as id`;
      return row!.id;
    });
    expect(kept.result).toMatch(/^[0-9a-f-]{36}$/u);
    await expect(
      db.write(
        claims,
        (tx) => tx`select api.task_save(null, ${tx.json({ title: "a".repeat(TASK_LIMITS.title + 1) })}::jsonb)`,
      ),
    ).rejects.toMatchObject({ message: "title" });
    await expect(
      admin`insert into work.tasks (org_id, title, column_id, origin)
            select ${firm}, ${"a".repeat(TASK_LIMITS.title + 1)}, c.id, 'internal' from work.task_columns c
            where c.org_id = ${firm} limit 1`,
    ).rejects.toThrow();
  });

  it("applies the POP of a case opened by itself, each step's day counted by the rule", async () => {
    await admin`
      insert into work.pops (org_id, name, trigger, steps, created_at)
      values (${firm}, 'Boas-vindas', 'case_opened', ${admin.json([
        { title: "Conferir os documentos", offset: "D+1u", who: "responsible", checklist: ["Identidade"] },
        { title: "Ligar para o cliente", offset: "D+0", who: "applier" },
      ])}::jsonb, now() - interval '1 hour')`;
    const [opened] = await admin<{ id: string }[]>`
      insert into cases.cases (org_id, number, origin, responsible_id, opened_by)
      values (${firm}, 1, 'hand', ${person}, ${person}) returning id`;
    const [made] = await work<{ n: number }[]>`select worker.pop_on_case_open(${opened!.id}::uuid) as n`;
    expect(made!.n).toBe(1);
    const [run] = await admin<{ id: string; starts_on: string }[]>`
      select id, starts_on::text from work.pop_runs where case_id = ${opened!.id}`;
    const job: JobRow = {
      id: "1",
      kind: "work.pop_apply",
      lane: "core",
      org_id: firm,
      key: run!.id,
      payload: {},
      attempts: 1,
      locked_until: new Date(Date.now() + 60_000),
    };
    const context: JobContext = { job, sql: work, signal: new AbortController().signal, log: () => {} };
    const finish = await handlers["work.pop_apply"]!(context);
    expect(finish).toBeTypeOf("function");
    await work.begin((tx) => finish!(tx));

    const tasks = await admin<{ title: string; due_on: string; rule_version: string; owner_id: string | null }[]>`
      select title, due_on::text, rule_version, owner_id from work.tasks where pop_run_id = ${run!.id} order by step_position`;
    expect(tasks.map((t) => t.title)).toEqual(["Conferir os documentos", "Ligar para o cliente"]);
    const [today] = await admin<{ d: string }[]>`select private.brasilia_today()::text as d`;
    const expected = popDays(
      [{ offset: "D+1u" }, { offset: "D+0" }],
      { startsOn: run!.starts_on, endsOn: run!.starts_on, notBefore: today!.d },
      { years: [], days: [] },
      { proceedingKind: null, system: null, comarca: null },
    ).map((day) => day!.day);
    expect(tasks.map((t) => t.due_on)).toEqual(expected);
    expect(tasks.every((t) => t.rule_version === TASK_RULE_VERSION)).toBe(true);
    expect(tasks[0]!.owner_id).toBe(person);
    const [status] = await admin<{ status: string }[]>`select status from work.pop_runs where id = ${run!.id}`;
    expect(status!.status).toBe("applied");
  });
});
