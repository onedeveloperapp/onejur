// The state of a case computed by the worker against the embedded database (docs/PLANO.md F3; parity CA-007, CA-009):
// a case opened enqueues cases.state, the job reads the facts, runs the rule and stores what it said, with the
// revision it read; a case with nobody yet holds with the firm for its author; and the state stored is the one the
// case's top reads as up to date. Run by npm run test:costura, which gives EMBEDDED_DB_URL.
import { CASE_RULE_VERSION } from "@onejur/rules/caso";
import postgres, { type Sql } from "postgres";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { startWorker, type RunningWorker } from "../../../infra/worker/runtime.ts";
import { handlers } from "./handlers.ts";

const url = process.env.EMBEDDED_DB_URL;
const asWorker = { connection: { options: "-c role=app_worker" } } as const;

describe.skipIf(!url)("the state of a case", () => {
  let admin: Sql;
  let work: Sql;
  let session: Sql;
  const running: RunningWorker[] = [];

  beforeAll(async () => {
    admin = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
    work = postgres(url ?? "", { max: 3, prepare: false, onnotice: () => {}, ...asWorker });
    session = postgres(url ?? "", { max: 2, prepare: false, onnotice: () => {}, ...asWorker });
    const handler = handlers["cases.state"];
    if (!handler) throw new Error("cases.state has no handler");
    running.push(
      await startWorker({
        process: "t-caso",
        lanes: ["core"],
        kinds: [
          {
            kind: "cases.state",
            lane: "core",
            trigger: "E",
            leaseSeconds: 30,
            maxAttempts: 3,
            backoffSeconds: [1],
            handler,
          },
        ],
        work,
        session,
        tickMs: 60_000,
      }),
    );
  });

  afterEach(async () => {
    await admin`delete from ops.jobs where kind = 'cases.state'`;
  });

  afterAll(async () => {
    for (const worker of running.splice(0)) await worker.stop(5_000).catch(() => {});
    await work.end({ timeout: 5 });
    await session.end({ timeout: 5 });
    await admin.end({ timeout: 5 });
  });

  async function until<T>(read: () => Promise<T>, done: (value: T) => boolean): Promise<T> {
    const deadline = Date.now() + 10_000;
    for (;;) {
      const value = await read();
      if (done(value) || Date.now() > deadline) return value;
      await new Promise((r) => setTimeout(r, 50));
    }
  }

  /** A firm of its own with one area and a case in it, with its author or with nobody, its state asked. */
  async function caseOf(name: string, withAuthor: boolean): Promise<string> {
    const [person] = await admin<{ id: string }[]>`select tests.person(${`caso.${name}`}) as id`;
    const [firm] = await admin<{ id: string }[]>`select tests.firm(${`Escritório Caso ${name}`}, ${person!.id}) as id`;
    const [area] = await admin<{ id: string }[]>`
      insert into core.firm_areas (org_id, law_area, name, source)
      values (${firm!.id}, 'consumidor', 'Consumidor', 'person') returning id`;
    const [opened] = await admin<{ id: string }[]>`
      insert into cases.cases (org_id, number, area_id, origin, responsible_id, opened_by)
      values (${firm!.id}, 1, ${area!.id}, 'hand', ${person!.id}, ${person!.id}) returning id`;
    if (withAuthor) {
      const [who] = await admin<{ id: string }[]>`
        insert into core.people (org_id, full_name, cpf) values (${firm!.id}, 'Maria da Silva Teste', '12345678909')
        returning id`;
      await admin`
        insert into cases.parties (case_id, org_id, person_id, role)
        values (${opened!.id}, ${firm!.id}, ${who!.id}, 'author')`;
      // What open_case writes after the author: what the case asks of them.
      await admin`select private.case_needs_write(${opened!.id})`;
    }
    await admin`select private.enqueue('cases.state', ${opened!.id}, ${firm!.id}::uuid)`;
    return opened!.id;
  }

  async function stateOf(id: string) {
    const [row] = await admin<
      { holder: string; why: string; step: string; rule_version: string; current: boolean; lines: { code: string }[] }[]
    >`
      select s.holder, s.why, s.step, s.rule_version, s.lines, s.computed_rev = private.case_rev(s.case_id) as current
      from cases.case_state s where s.case_id = ${id}`;
    return row;
  }

  it("computes the state of a case opened with its author: with the firm, the client's link to send", async () => {
    const id = await caseOf("a", true);
    const state = await until(
      () => stateOf(id),
      (row) => row !== undefined,
    );
    expect(state).toMatchObject({
      holder: "firm",
      why: "wait:link_to_send",
      step: "documents",
      rule_version: CASE_RULE_VERSION,
      current: true,
    });
    expect(state?.lines.map((line) => line.code)).toContain("link_to_send");
  });

  it("holds a case with nobody in it with the firm, for its author", async () => {
    const id = await caseOf("b", false);
    const state = await until(
      () => stateOf(id),
      (row) => row !== undefined,
    );
    expect(state).toMatchObject({ holder: "firm", why: "wait:author_missing", current: true });
  });
});
