// The operator's loaders read by an operator (docs/PLANO.md 4.8): every loader that reads through operatorRead is
// called by an operator with the second factor, through the real db module, and answers. The trips test calls them as
// a firm's person, whom admin refuses, so a read the operator's own role cannot make passed there unseen: the task's
// page of /admin/ia read ai.tasks outside admin.ai_task and failed for every task (the walk of F2, 2026-12-11).
// Against the embedded database (npm run test:costura).
import postgres, { type Sql } from "postgres";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Claims } from "./db.ts";

const url = process.env.EMBEDDED_DB_URL;

describe.skipIf(!url)("the operator's loaders, read by an operator", () => {
  let admin: Sql;
  let who: Claims;
  let firm: string;
  let partner: string;
  let ia: typeof import("../domains/ia/index.ts");
  let operador: typeof import("../domains/operador/index.ts");

  beforeAll(async () => {
    process.env.APP_DATABASE_URL = url;
    process.env.DATABASE_SSL = "off";
    ia = await import("../domains/ia/index.ts");
    operador = await import("../domains/operador/index.ts");
    admin = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
    const [people] = await admin<{ operator: string; partner: string }[]>`
      select tests.person('leituras.operador') as operator, tests.person('leituras.socia') as partner`;
    partner = people!.partner;
    await admin`insert into ops.operators (user_id) values (${people!.operator}) on conflict do nothing`;
    const [made] = await admin<{ id: string }[]>`select tests.firm('Escritório Leituras', ${partner}) as id`;
    firm = made!.id;
    const [session] = await admin<{ id: string }[]>`
      insert into auth.sessions (id, user_id, created_at, updated_at, aal)
      values (gen_random_uuid(), ${people!.operator}, now(), now(), 'aal2') returning id`;
    who = { sub: people!.operator, role: "authenticated", aal: "aal2", session_id: session!.id };
  });

  afterAll(async () => {
    if (!admin) return;
    await admin.begin(async (tx) => {
      await tx`select set_config('app.erasure', 'on', true)`;
      await tx`delete from core.firms where id = ${firm}`;
    });
    await admin.end({ timeout: 5 });
  });

  // What the server is doing while a read waits, said when one fails (a read that stopped answering only on CI,
  // 2026-12-12).
  afterEach(async (context) => {
    if (context.task.result?.state !== "fail" || !admin) return;
    const rows = await admin`
      select pid, state, wait_event_type, wait_event, left(query, 120) as query, now() - query_start as running
      from pg_stat_activity where backend_type = 'client backend' and pid <> pg_backend_pid()`;
    console.error(JSON.stringify(rows));
    const sizes = await admin`
      select (select count(*) from ai.runs) as runs, (select count(*) from ai.prompt_versions) as versions,
             (select count(*) from pg_inherits where inhparent = 'ai.runs'::regclass) as partitions,
             (select setting from pg_settings where name = 'jit') as jit,
             (select string_agg(relname || ':' || n_live_tup, ',' order by n_live_tup desc)
              from pg_stat_user_tables where schemaname = 'ai') as ai_tables`;
    console.error(JSON.stringify(sizes));
    const pieces: Record<string, string> = {
      task: "select * from ai.tasks x where x.key = 'caso.relato.cronologia'",
      modules: "select count(*) from ref.modules m where 'caso.relato.cronologia' = any (m.version_tasks)",
      models: "select count(*) from ref.settings s, jsonb_object_keys(s.value -> 'models') m where s.key = 'ai_prices'",
      keys: "select jsonb_object_agg(h.provider, h.has_key) from ai.provider_health h",
      versions: `select count(*), sum((select count(*) from ai.runs r where r.version_id = v.id)) from ai.prompt_versions v
                 where v.task = 'caso.relato.cronologia'`,
      operator: "select private.operator_ok()",
    };
    for (const [name, text] of Object.entries(pieces)) {
      const started = Date.now();
      try {
        await admin.begin(async (tx) => {
          await tx`set local statement_timeout = '5s'`;
          await tx.unsafe(text);
        });
        console.error(`${name}: ${Date.now() - started} ms`);
      } catch (error) {
        console.error(`${name}: ${(error as Error).message} after ${Date.now() - started} ms`);
      }
    }
  });

  it("answers the AI console of /admin/ia", async () => {
    const read = await ia.readAiConsole(who);
    expect(read.viewer.operator).toBe(true);
  });

  it("answers a task's page of /admin/ia", async () => {
    expect((await ia.readAiTask(who, "caso.relato.cronologia"))?.key).toBe("caso.relato.cronologia");
    expect(await ia.readAiTask(who, "tarefa.que.nao.existe")).toBeNull();
  });

  it("answers a firm's month of /admin/ia", async () => {
    await expect(ia.readFirmAiMonth(who, firm)).resolves.toBeTruthy();
  });

  it("answers /admin/modulos", async () => {
    expect((await ia.readModuleVersions(who)).modules.map((m) => m.key)).toContain("passageiro");
  });

  it("answers every page of the operator's console", async () => {
    await expect(operador.readFoundingInvitations(who)).resolves.toBeTruthy();
    await expect(operador.readAccounts(who, { filter: "all", search: "", page: 1 })).resolves.toBeTruthy();
    await expect(operador.readFirms(who, { filter: "all", search: "", page: 1 })).resolves.toBeTruthy();
    expect((await operador.readFirmAccount(who, firm)).account).not.toBeNull();
    await expect(operador.readFirmModules(who, firm)).resolves.toBeTruthy();
    await expect(operador.readAuditEvents(who, { search: "", page: 1, firm: null })).resolves.toBeTruthy();
    await expect(operador.readAccessEvents(who, { search: "", page: 1 })).resolves.toBeTruthy();
    await expect(operador.readBillingPlans(who)).resolves.toBeTruthy();
    await expect(operador.readPlatformNumbers(who)).resolves.toBeTruthy();
    await expect(operador.readAccountDeletion(who, partner)).resolves.toBeTruthy();
  });
});
