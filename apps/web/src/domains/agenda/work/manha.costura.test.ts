// The e-mail of the morning, end to end against the embedded database (parity TR-044; docs/PLANO.md 4.5): a person's
// day reserved once by the worker's own function, then written by the send of ops.email_send through the Agenda's
// renderer, with the provider in memory in Resend's place: the act's name, the case's number and the lawsuit's, never
// the typed title; the one-click stop in the body and in the headers a mail program reads, which stops it. An invented
// firm and client; the lawsuit's number is of 2099. Run by npm run test:costura, which gives EMBEDDED_DB_URL.
import { FakeEmailSender } from "@onejur/email";
import postgres, { type Sql } from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { replaceEmailSender } from "../../../infra/email.ts";
import type { JobContext, JobRow } from "../../../infra/worker/types.ts";
import { handlers as platform } from "../../plataforma/work/handlers.ts";

const url = process.env.EMBEDDED_DB_URL;
const asWorker = { connection: { options: "-c role=app_worker" } } as const;
const asServer = { connection: { options: "-c role=app_server" } } as const;

describe.skipIf(!url)("the e-mail of the morning", () => {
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
    await admin`delete from ops.jobs where kind = 'ops.email_send' and org_id = any(${firms}::uuid[])`;
    await admin.begin(async (tx) => {
      await tx`select set_config('app.erasure', 'on', true)`;
      await tx`delete from core.firms where id = any(${firms}::uuid[])`;
    });
    await work.end({ timeout: 5 });
    await server.end({ timeout: 5 });
    await admin.end({ timeout: 5 });
  });

  it("is reserved once, says the act and the case's number, and stops in one click", async () => {
    const fake = new FakeEmailSender();
    replaceEmailSender(fake);
    const [person] = await admin<{ id: string }[]>`select tests.person('manha.a') as id`;
    const [firm] = await admin<{ id: string }[]>`select tests.firm('Escritório Manhã A', ${person!.id}) as id`;
    firms.push(firm!.id);
    const [opened] = await admin<{ id: string }[]>`
      insert into cases.cases (org_id, number, origin, responsible_id, opened_by)
      values (${firm!.id}, 7, 'hand', ${person!.id}, ${person!.id}) returning id`;
    const [lawsuit] = await admin<{ id: string }[]>`
      insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status)
      values (${firm!.id}, ${opened!.id}, '00000018820998090001', 'TJGO', 'juizado', 'Anápolis', 'filing', 'filed')
      returning id`;
    await admin`insert into lawsuits.lawyers (lawsuit_id, org_id, user_id) values (${lawsuit!.id}, ${firm!.id}, ${person!.id})`;
    await admin`
      insert into lawsuits.deadlines (org_id, lawsuit_id, case_id, act, title, days, trigger, start_on, origin, status,
        due_on, confirmed_on)
      values (${firm!.id}, ${lawsuit!.id}, ${opened!.id}, 'replica', 'Réplica de Maria Teste', 15, 'day',
        private.brasilia_today() - 10, 'person', 'open', private.brasilia_today() + 1, private.brasilia_today() + 1)`;
    const [today] = await admin<{ day: string }[]>`select private.brasilia_today()::text as day`;

    const [first] = await work<{ r: string }[]>`
      select worker.morning_email_reserve(${firm!.id}::uuid, ${person!.id}::uuid, ${today!.day}::date, 1) as r`;
    const [again] = await work<{ r: string }[]>`
      select worker.morning_email_reserve(${firm!.id}::uuid, ${person!.id}::uuid, ${today!.day}::date, 1) as r`;
    expect([first?.r, again?.r]).toEqual(["queued", "already"]);

    const [job] = await admin<JobRow[]>`
      select j.id, j.kind, j.lane, j.org_id, j.key, j.payload, j.attempts, j.locked_until
      from ops.jobs j join ops.outbound_notices n on j.key = n.id::text
      where j.kind = 'ops.email_send' and n.kind = 'work.morning_email' and n.org_id = ${firm!.id}`;
    const ctx: JobContext = {
      job: { ...job!, attempts: 1 },
      sql: work,
      signal: new AbortController().signal,
      log: () => {},
    };
    const effect = await platform["ops.email_send"]!(ctx);
    if (effect) await work.begin((tx) => effect(tx));

    expect(fake.sent).toHaveLength(1);
    const message = fake.sent[0]!.message;
    expect(message.to).toEqual(["manha.a@exemplo.test"]);
    expect(message.subject).toBe("Sua agenda: 1 item de hoje e dos próximos dois dias");
    expect(message.text).toContain("Caso 7 · processo 0000001-88.2099.8.09.0001 · amanhã");
    expect(message.text).not.toContain("Maria");
    const stop = message.headers?.["List-Unsubscribe"] ?? "";
    expect(stop).toMatch(/^<https:\/\/onejur\.test\/api\/agenda\/parar\?t=[A-Za-z0-9_-]{24,64}>$/u);
    expect(message.headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    const [state] = await admin<{ state: string }[]>`
      select state from ops.outbound_notices where kind = 'work.morning_email' and org_id = ${firm!.id}`;
    expect(state?.state).toBe("sent");

    const token = /t=([A-Za-z0-9_-]+)>$/u.exec(stop)?.[1] ?? "";
    const [stopped] = await server<{ r: string }[]>`select api.morning_email_stop(${token}) as r`;
    expect(stopped?.r).toBe("stopped");
    const [setting] = await admin<{ on: boolean }[]>`
      select morning_email as on from core.person_settings where user_id = ${person!.id}`;
    expect(setting?.on).toBe(false);
  });
});
