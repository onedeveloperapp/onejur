// A hearing on the firm's Google calendar, by the worker against the embedded database and the stand-in of Google
// (parity TB-055): the grant sealed in the vault as the firm's connection; the hearing written as an event of its own
// id, naming the act and the case's number and nobody of the case; taken out once cancelled. An invented firm and
// client. Run by npm run test:costura, which gives EMBEDDED_DB_URL.
import { randomBytes } from "node:crypto";
import { eventIdOf } from "@onejur/calendar/event-id";
import type { FakeCalendarProvider } from "@onejur/calendar/fake";
import postgres, { type Sql } from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startWorker, type RunningWorker } from "../../../infra/worker/runtime.ts";
import { handlers } from "./handlers.ts";
import { kinds } from "./kinds.ts";

const url = process.env.EMBEDDED_DB_URL;
const asWorker = { connection: { options: "-c role=app_worker" } } as const;

describe.skipIf(!url)("the firm's Google calendar", () => {
  let admin: Sql;
  let work: Sql;
  let session: Sql;
  const running: RunningWorker[] = [];
  const saved = { vault: process.env.VAULT_KEYS, fake: process.env.CALENDAR_FAKE };

  beforeAll(async () => {
    process.env.APP_DATABASE_URL = url;
    process.env.DATABASE_SSL = "off";
    process.env.VAULT_KEYS = `1:${randomBytes(32).toString("base64")}`;
    process.env.CALENDAR_FAKE = "1";
    admin = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
    work = postgres(url ?? "", { max: 3, prepare: false, onnotice: () => {}, ...asWorker });
    session = postgres(url ?? "", { max: 2, prepare: false, onnotice: () => {}, ...asWorker });
  });

  afterAll(async () => {
    for (const worker of running.splice(0)) await worker.stop(5_000).catch(() => {});
    process.env.VAULT_KEYS = saved.vault;
    if (saved.fake === undefined) delete process.env.CALENDAR_FAKE;
    else process.env.CALENDAR_FAKE = saved.fake;
    await admin`delete from ops.jobs where kind = 'lawsuits.calendar_sync'`;
    await work.end({ timeout: 5 });
    await session.end({ timeout: 5 });
    await admin.end({ timeout: 5 });
  });

  async function until<T>(read: () => Promise<T>, done: (value: T) => boolean): Promise<T> {
    const deadline = Date.now() + 20_000;
    for (;;) {
      const value = await read();
      if (done(value) || Date.now() > deadline) return value;
      await new Promise((r) => setTimeout(r, 50));
    }
  }

  it("writes the hearing as an event naming nobody, and takes it out once cancelled", async () => {
    const { calendarProvider } = await import("../../../infra/calendar.ts");
    const { serverVault } = await import("../../../infra/vault.ts");
    // The invented firm runs on its simulators (tests.firm), as the app reads it at the connection.
    const google = calendarProvider(true) as FakeCalendarProvider;
    const grant = await google.exchangeCode({ code: "consentiu", redirectUri: "http://localhost/x" });
    const calendar = await google.createCalendar(
      { refreshToken: grant.refreshToken },
      { name: "Audiências", description: "", timeZone: "America/Sao_Paulo" },
    );
    const [person] = await admin<{ id: string }[]>`select tests.person('agenda.a') as id`;
    const [firm] = await admin<{ id: string }[]>`select tests.firm('Escritório Agenda A', ${person!.id}) as id`;
    const [connection] = await admin<{ id: string }[]>`
      insert into core.connections (org_id, provider, label, connected_by) values (${firm!.id}, 'google.calendar', 'Agenda Google', ${person!.id})
      returning id`;
    const sealed = await serverVault()!.seal(
      { orgId: firm!.id, connectionId: connection!.id },
      { refresh_token: grant.refreshToken },
    );
    expect(sealed.kind).toBe("sealed");
    await admin`insert into core.firm_calendars (org_id, connection_id, calendar_id) values (${firm!.id}, ${connection!.id}, ${calendar.id})`;
    const [opened] = await admin<{ id: string }[]>`
      insert into cases.cases (org_id, number, origin, responsible_id, opened_by)
      values (${firm!.id}, 7, 'hand', ${person!.id}, ${person!.id}) returning id`;
    const [lawsuit] = await admin<{ id: string }[]>`
      insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status)
      values (${firm!.id}, ${opened!.id}, '00000018820998090001', 'TJGO', 'juizado', 'Anápolis', 'filing', 'filed') returning id`;
    const [hearing] = await admin<{ id: string }[]>`
      insert into lawsuits.hearings (org_id, lawsuit_id, case_id, kind, starts_at, mode, place, origin)
      values (${firm!.id}, ${lawsuit!.id}, ${opened!.id}, 'conciliacao', now() + interval '5 days', 'presencial', 'Fórum de Anápolis', 'person')
      returning id`;
    running.push(
      await startWorker({
        process: "t-agenda",
        lanes: ["external"],
        kinds: kinds
          .filter((k) => k.kind === "lawsuits.calendar_sync")
          .map((k) => ({ ...k, backoffSeconds: [1], handler: handlers[k.kind]! })),
        work,
        session,
        tickMs: 60_000,
      }),
    );
    await admin`select private.enqueue('lawsuits.calendar_sync', ${hearing!.id}, ${firm!.id}::uuid)`;
    const written = await until(
      async () => google.calendars.get(calendar.id)?.events.get(eventIdOf(hearing!.id)) ?? null,
      (event) => event !== null,
    );
    expect(written?.summary).toBe("Audiência de conciliação · Caso 7");
    expect(written?.location).toBe("Fórum de Anápolis");
    expect(JSON.stringify(written)).not.toMatch(/Maria|Silva/u);

    await admin`update lawsuits.hearings set status = 'cancelled', cancel_reason = 'Redesignada.' where id = ${hearing!.id}`;
    await admin`select private.enqueue('lawsuits.calendar_sync', ${hearing!.id}, ${firm!.id}::uuid)`;
    const gone = await until(
      async () => google.calendars.get(calendar.id)?.events.has(eventIdOf(hearing!.id)) ?? false,
      (present) => !present,
    );
    expect(gone).toBe(false);
  });
});
