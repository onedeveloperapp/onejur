// The firm's management's work, end to end against the embedded database (parity TR-080, TR-056, CA-012): the weekly
// summary reserved once per person and week by the worker's own function, then written by the send of
// ops.email_send through this domain's renderer, with the provider in memory in Resend's place: only numbers, never
// the client's name; the one-click stop in the body and in the headers a mail program reads, which stops it. And the
// closing of a case: the rule fechamento-v1 run by the handler over the facts the database gives, stored once. An
// invented firm and client. Run by npm run test:costura, which gives EMBEDDED_DB_URL.
import { FakeEmailSender } from "@onejur/email";
import postgres, { type Sql } from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { replaceEmailSender } from "../../../infra/email.ts";
import type { JobContext, JobRow } from "../../../infra/worker/types.ts";
import { handlers as platform } from "../../plataforma/work/handlers.ts";
import { handlers } from "./handlers.ts";

const url = process.env.EMBEDDED_DB_URL;
const asWorker = { connection: { options: "-c role=app_worker" } } as const;
const asServer = { connection: { options: "-c role=app_server" } } as const;

const ctxOf = (job: Partial<JobRow> & { key: string; kind: string }, sql: Sql): JobContext => ({
  job: {
    id: "0",
    lane: "core",
    org_id: null,
    payload: {},
    attempts: 1,
    locked_until: new Date(Date.now() + 60_000),
    ...job,
  },
  sql,
  signal: new AbortController().signal,
  log: () => {},
});

describe.skipIf(!url)("the firm's management's work", () => {
  let admin: Sql;
  let work: Sql;
  let server: Sql;
  const firms: string[] = [];
  const saved = { origin: process.env.APP_ORIGIN };

  beforeAll(() => {
    process.env.APP_ORIGIN = "https://onejur.test";
    admin = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
    work = postgres(url ?? "", { max: 2, prepare: false, onnotice: () => {}, ...asWorker });
    server = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {}, ...asServer });
  });

  afterAll(async () => {
    replaceEmailSender(null);
    if (saved.origin === undefined) delete process.env.APP_ORIGIN;
    else process.env.APP_ORIGIN = saved.origin;
    await admin`delete from ops.jobs where org_id = any(${firms}::uuid[])`;
    await admin.begin(async (tx) => {
      await tx`select set_config('app.erasure', 'on', true)`;
      await tx`delete from core.firms where id = any(${firms}::uuid[])`;
    });
    await work.end({ timeout: 5 });
    await server.end({ timeout: 5 });
    await admin.end({ timeout: 5 });
  });

  it("writes the week in numbers once, to who decides, and stops in one click", async () => {
    const fake = new FakeEmailSender();
    replaceEmailSender(fake);
    const [person] = await admin<{ id: string }[]>`select tests.person('resumo.a') as id`;
    const [firm] = await admin<{ id: string }[]>`select tests.firm('Escritório Resumo A', ${person!.id}) as id`;
    firms.push(firm!.id);
    // The Monday of last week in Brasília, and a case opened on its Tuesday for an invented client.
    const [week] = await admin<{ day: string }[]>`
      select (private.brasilia_today() - (extract(isodow from private.brasilia_today())::int - 1) - 7)::text as day`;
    const [opened] = await admin<{ id: string }[]>`
      insert into cases.cases (org_id, number, origin, responsible_id, opened_by, opened_at)
      values (${firm!.id}, 3, 'hand', ${person!.id}, ${person!.id}, private.brasilia_start(${week!.day}::date + 1)
              + interval '10 hours')
      returning id`;
    const [client] = await admin<{ id: string }[]>`
      insert into core.people (org_id, full_name, cpf) values (${firm!.id}, 'Maria Resumo Teste', '12345678909')
      returning id`;
    await admin`insert into cases.parties (case_id, org_id, person_id, role)
                values (${opened!.id}, ${firm!.id}, ${client!.id}, 'author')`;

    const [owed] = await work<{ firms: { org_id: string; people: string[] }[] }[]>`
      select worker.weekly_digest_owed(${week!.day}::date, 500) as firms`;
    const mine = owed!.firms.find((item) => item.org_id === firm!.id);
    expect(mine?.people).toEqual([person!.id]);

    const [first] = await work<{ r: string }[]>`
      select worker.weekly_digest_reserve(${firm!.id}::uuid, ${person!.id}::uuid, ${week!.day}::date, false) as r`;
    const [again] = await work<{ r: string }[]>`
      select worker.weekly_digest_reserve(${firm!.id}::uuid, ${person!.id}::uuid, ${week!.day}::date, false) as r`;
    expect([first?.r, again?.r]).toEqual(["queued", "already"]);

    const [job] = await admin<JobRow[]>`
      select j.id, j.kind, j.lane, j.org_id, j.key, j.payload, j.attempts, j.locked_until
      from ops.jobs j join ops.outbound_notices n on j.key = n.id::text
      where j.kind = 'ops.email_send' and n.kind = 'work.weekly_digest' and n.org_id = ${firm!.id}`;
    const effect = await platform["ops.email_send"]!(ctxOf({ ...job!, attempts: 1 }, work));
    if (effect) await work.begin((tx) => effect(tx));

    expect(fake.sent).toHaveLength(1);
    const message = fake.sent[0]!.message;
    expect(message.to).toEqual(["resumo.a@exemplo.test"]);
    expect(message.subject).toMatch(/^O resumo da semana de \d{1,2}( de [a-zç]+)? a \d{1,2} de [a-zç]+$/u);
    expect(message.text).toContain("Casos abertos: 1 (na semana anterior, 0).");
    expect(message.text).not.toContain("Maria");
    const stop = message.headers?.["List-Unsubscribe"] ?? "";
    expect(stop).toMatch(/^<https:\/\/onejur\.test\/api\/resumo\/parar\?t=[A-Za-z0-9_-]{24,64}>$/u);
    expect(message.headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    const [state] = await admin<{ state: string }[]>`
      select state from ops.outbound_notices where kind = 'work.weekly_digest' and org_id = ${firm!.id}`;
    expect(state?.state).toBe("sent");

    const token = /t=([A-Za-z0-9_-]+)>$/u.exec(stop)?.[1] ?? "";
    const [stopped] = await server<{ r: string }[]>`select api.weekly_digest_stop(${token}) as r`;
    expect(stopped?.r).toBe("stopped");
    const [setting] = await admin<{ on: boolean }[]>`
      select weekly_digest as on from core.person_settings where user_id = ${person!.id}`;
    expect(setting?.on).toBe(false);
  });

  it("stores the day a case closed by fechamento-v1, once", async () => {
    const [person] = await admin<{ id: string }[]>`select tests.person('fechamento.a') as id`;
    const [firm] = await admin<{ id: string }[]>`select tests.firm('Escritório Fechamento A', ${person!.id}) as id`;
    firms.push(firm!.id);
    const caseId = await admin.begin(async (tx) => {
      const [area] = await tx<{ id: string }[]>`
        insert into core.firm_areas (org_id, law_area, name, source) values (${firm!.id}, 'consumidor', 'Consumidor', 'person')
        returning id`;
      await tx`select tests.sign_in(${person!.id})`;
      const [opened] = await tx<{ id: string }[]>`
        select (api.open_case(${area!.id}::uuid, '{"full_name": "Joana Fechamento Teste", "cpf": "52998224725"}'::jsonb,
                null, null) ->> 'case') as id`;
      await tx`select tests.sign_out()`;
      await tx`update cases.needs set state = 'accepted', state_since = now() - interval '2 days'
               where case_id = ${opened!.id}`;
      await tx`select worker.case_advance(${opened!.id}::uuid)`;
      const [paper] = await tx<{ id: string }[]>`select id from docs.case_papers where case_id = ${opened!.id}`;
      const [file] = await tx<
        { file_id: string }[]
      >`select r.file_id from worker.paper_reserve(${paper!.id}::uuid, 4000) r`;
      await tx`select worker.file_measured(${file!.file_id}::uuid, ${"c".repeat(64)}, 4000, 'application/pdf', 1)`;
      await tx`select worker.paper_issued(${paper!.id}::uuid, ${file!.file_id}::uuid, 'ABCDEFGHJKMQ', 'Procuração · Caso 1')`;
      await tx`
        insert into docs.signature_envelopes (org_id, case_id, paper_id, document_id, method, provider_id, state,
          signed_file_id, signed_at)
        values (${firm!.id}, ${opened!.id}, ${paper!.id},
                (select document_id from docs.case_papers where id = ${paper!.id}), 'simulador', 'sim-fechamento-1',
                'signed', ${file!.file_id}, now() - interval '1 day')`;
      return opened!.id;
    });

    const effect = await handlers["work.closing"]!(ctxOf({ kind: "work.closing", key: caseId }, work));
    expect(effect).toBeTypeOf("function");
    if (effect) await work.begin((tx) => effect(tx));
    const [kept] = await admin<{ closed_on: string; rule_version: string; signed: boolean }[]>`
      select closed_on::text, rule_version, signed_at is not null as signed from cases.closings where case_id = ${caseId}`;
    const [yesterday] = await admin<{ day: string }[]>`
      select ((now() - interval '1 day') at time zone 'America/Sao_Paulo')::date::text as day`;
    expect(kept).toEqual({ closed_on: yesterday!.day, rule_version: "fechamento-v1", signed: true });

    // A case closes once: the handler asks nothing more of it, whatever its facts say later.
    await admin`update cases.needs set state = 'refused', reason = 'Ilegível' where case_id = ${caseId}`;
    const again = await handlers["work.closing"]!(ctxOf({ kind: "work.closing", key: caseId }, work));
    expect(again).toBeUndefined();
  });
});
