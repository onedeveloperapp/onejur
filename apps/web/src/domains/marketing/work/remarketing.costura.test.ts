// The Remarketing's work against the embedded database (parity MK-014 to MK-016): a card whose stage has a rule, in a
// conversation OneJur attends where the firm wrote last, is looked at by the rule when it opens; its message falls due,
// the task writes it through the executor with the stand-in, and it goes as OneJur's text with the SAIR line on the
// last, kept once in ops.outbound_notices and queued to msg.send; words the publicity rules refuse never go, and the
// platform's own message goes in their place. Run by npm run test:costura, which gives EMBEDDED_DB_URL.
import { forgetVersions } from "@onejur/ai";
import { FakeChatProvider } from "@onejur/ai/fake";
import { SAIR_LINE } from "@onejur/rules/remarketing";
import postgres, { type Sql } from "postgres";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { setAiProviders } from "../../../infra/ai.ts";
import { startWorker, type RunningWorker } from "../../../infra/worker/runtime.ts";
import { handlers } from "./handlers.ts";
import { kinds as allKinds } from "./kinds.ts";

// The firm's marketing work, never the platform's reading of public sources (ref.radar_read), which would reach the
// real bar and IBGE from a test and write over the Radar's own test.
const kinds = allKinds.filter((k) => !k.kind.startsWith("ref."));

const url = process.env.EMBEDDED_DB_URL;
const asWorker = { connection: { options: "-c role=app_worker" } } as const;
const KINDS = ["mkt.funnel_follow", "mkt.funnel_read", "mkt.followup_settle", "mkt.followup_send", "msg.send"];

/**
 * A moment of the last hours inside the notices' hours of Brasília (8h to 19h), at least two hours ago: the message of
 * an hour of silence counted from it is due now, whatever the hour the test runs at, and the 24 hours of WhatsApp are
 * still open.
 */
function silenceStart(): Date {
  for (let back = 2; back <= 22; back += 1) {
    const at = new Date(Date.now() - back * 3_600_000);
    const hour = (at.getUTCHours() + 21) % 24;
    if (hour >= 8 && hour <= 18) return at;
  }
  throw new Error("no_moment");
}

describe.skipIf(!url)("the Remarketing's work", () => {
  let admin: Sql;
  let work: Sql;
  let session: Sql;
  const running: RunningWorker[] = [];
  const firms: string[] = [];

  beforeAll(async () => {
    admin = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
    work = postgres(url ?? "", { max: 3, prepare: false, onnotice: () => {}, ...asWorker });
    session = postgres(url ?? "", { max: 2, prepare: false, onnotice: () => {}, ...asWorker });
  });

  afterEach(async () => {
    for (const worker of running.splice(0)) await worker.stop(5_000).catch(() => {});
    setAiProviders(null);
    await admin`delete from ops.jobs where kind = any(${KINDS}) and org_id = any(${firms}::uuid[])`;
  });

  afterAll(async () => {
    await admin.begin(async (tx) => {
      await tx`select set_config('app.erasure', 'on', true)`;
      await tx`delete from ops.audit_events where org_id = any(${firms}::uuid[])`;
      await tx`delete from core.firms where id = any(${firms}::uuid[])`;
    });
    await work.end({ timeout: 5 });
    await session.end({ timeout: 5 });
    await admin.end({ timeout: 5 });
  });

  async function until<T>(read: () => Promise<T>, done: (value: T) => boolean): Promise<T> {
    const deadline = Date.now() + 15_000;
    for (;;) {
      const value = await read();
      if (done(value) || Date.now() > deadline) return value;
      await new Promise((r) => setTimeout(r, 50));
    }
  }

  async function worker(fake: FakeChatProvider) {
    forgetVersions();
    setAiProviders(() => fake);
    running.push(
      await startWorker({
        process: "t-remarketing",
        lanes: [...new Set(kinds.map((k) => k.lane))],
        kinds: kinds.map((declared) => ({ ...declared, backoffSeconds: [1], handler: handlers[declared.kind]! })),
        work,
        session,
        tickMs: 60_000,
      }),
    );
  }

  /**
   * A firm whose stage "Novo contato" sends one message after an hour of silence, and a person who wrote about its area
   * and stopped answering OneJur's question.
   */
  async function silence(name: string) {
    const at = silenceStart();
    const minute = (n: number) => new Date(at.getTime() + n * 60_000);
    const [person] = await admin<{ id: string }[]>`select tests.person(${`rmk.${name}`}) as id`;
    const [firm] = await admin<{ id: string }[]>`
      select tests.firm(${`Escritório Remarketing ${name}`}, ${person!.id}) as id`;
    firms.push(firm!.id);
    const [area] = await admin<{ id: string }[]>`
      insert into core.firm_areas (org_id, law_area, name, source)
      values (${firm!.id}, 'trabalhista', 'Trabalhista', 'person') returning id`;
    await admin`select private.funnel_stages_ensure(${area!.id}::uuid)`;
    await admin`
      update mkt.funnel_stages
      set followup_enabled = true, followup_steps = '{60}', followup_lose_after = null, followup_lose_reason = null,
          followup_at = now()
      where area_id = ${area!.id} and key = 'novo_contato'`;
    const [number] = await admin<{ id: string }[]>`
      insert into msg.numbers (org_id, provider, phone_number_id, display_phone)
      values (${firm!.id}, 'simulator', ${`sim-rmk-${name}`}, '5562900000402') returning id`;
    const [conv] = await admin<{ id: string }[]>`
      insert into msg.conversations (org_id, number_id, wa_id, profile_name, last_inbound_at, last_message_at,
                                     last_direction)
      values (${firm!.id}, ${number!.id}, '5562999990092', 'Carla Exemplo Teste', ${minute(0)}, ${minute(1)}, 'out')
      returning id`;
    await admin`
      insert into msg.messages (org_id, conversation_id, number_id, direction, kind, state, author, body, created_at)
      values (${firm!.id}, ${conv!.id}, ${number!.id}, 'in', 'text', 'received', 'client',
              'Fui demitida sem receber as verbas.', ${minute(0)}),
             (${firm!.id}, ${conv!.id}, ${number!.id}, 'out', 'text', 'delivered', 'onejur',
              'Entendi. Você tem a carteira de trabalho com o último contrato?', ${minute(1)})`;
    await admin`
      insert into msg.conversation_flow (conversation_id, org_id, subject_area_id, subject_at)
      values (${conv!.id}, ${firm!.id}, ${area!.id}, ${minute(-1)})`;
    return { firm: firm!.id, conversation: conv!.id };
  }

  const sentOf = async (conversation: string) =>
    admin<{ body: string; notice: string | null; author: string }[]>`
      select m.body, m.notice_id as notice, m.author from msg.messages m
      where m.conversation_id = ${conversation} and m.direction = 'out' and m.notice_id is not null`;

  it("writes the message by the task when it falls due, with the SAIR line on the last, once", async () => {
    const fake = new FakeChatProvider("anthropic", () => ({
      texto: "Oi, Carla. Quando puder, me conte se tem a carteira de trabalho com o último contrato.",
    }));
    const c = await silence("a");
    await worker(fake);
    await admin`select private.funnel_due(${c.conversation}::uuid)`;
    const sent = await until(
      () => sentOf(c.conversation),
      (rows) => rows.length > 0,
    );
    expect(sent).toHaveLength(1);
    expect(sent[0]!.author).toBe("onejur");
    expect(sent[0]!.body).toBe(
      `Oi, Carla. Quando puder, me conte se tem a carteira de trabalho com o último contrato. ${SAIR_LINE}`,
    );
    // The task was told who writes, which message this is and that it is the last, the person by the first name.
    const asked = JSON.stringify(fake.calls[0]!.messages);
    expect(asked).toContain("Carla");
    // The firm's name is read once in its sentence: "do Escritório X", never "do escritório Escritório X".
    expect(asked).toContain("o assistente virtual do Escritório Remarketing a");
    const [notice] = await admin<{ kind: string; params: { step: number; total: number; by: string } }[]>`
      select kind, params from ops.outbound_notices where id = ${sent[0]!.notice}`;
    expect(notice).toMatchObject({ kind: "mkt.remarketing", params: { step: 1, total: 1, by: "ai" } });
    const [queued] = await admin<{ n: number }[]>`
      select count(*)::int as n from ops.jobs where kind = 'msg.send' and org_id = ${c.firm}`;
    expect(queued!.n).toBe(1);
    // The card says the message went, and the stage keeps it: nothing more is owed.
    const card = await until(
      async () => {
        const [row] = await admin<{ state: string | null; step: number | null }[]>`
          select followup_state as state, followup_step as step from mkt.funnel_cards
          where conversation_id = ${c.conversation}`;
        return row ?? null;
      },
      (row) => row?.state === "done",
    );
    expect(card).toMatchObject({ state: "done", step: 1 });
    expect(fake.calls).toHaveLength(1);
  });

  it("sends the platform's own message when the task's words promise a result", async () => {
    const fake = new FakeChatProvider("anthropic", () => ({
      texto: "Carla, garantimos que você vai ganhar a causa e receber a indenização.",
    }));
    const c = await silence("b");
    await worker(fake);
    await admin`select private.funnel_due(${c.conversation}::uuid)`;
    const sent = await until(
      () => sentOf(c.conversation),
      (rows) => rows.length > 0,
    );
    expect(sent).toHaveLength(1);
    expect(sent[0]!.body).not.toContain("garantimos");
    expect(sent[0]!.body).toContain("SAIR");
    const [notice] = await admin<{ by: string }[]>`
      select params ->> 'by' as by from ops.outbound_notices where id = ${sent[0]!.notice}`;
    expect(notice!.by).toBe("onejur");
  });
});
