// The Funil's work against the embedded database (parity MK-003): a conversation whose subject the turn read in one of
// the firm's areas is followed into a card at "Novo contato", once; the card's conversation is read with the firm's own
// stages ahead of it through the executor with the stand-in, the person's documents masked, and the card goes to the
// stage the conversation shows with the words that show it, counted as OneJur's work; a reading that shows nothing
// leaves the card where it is. Run by npm run test:costura, which gives EMBEDDED_DB_URL.
import { forgetVersions } from "@onejur/ai";
import { FakeChatProvider } from "@onejur/ai/fake";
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

describe.skipIf(!url)("the Funil's work", () => {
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
    await admin`delete from ops.jobs where kind in ('mkt.funnel_follow', 'mkt.funnel_read')`;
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
    const deadline = Date.now() + 10_000;
    for (;;) {
      const value = await read();
      if (done(value) || Date.now() > deadline) return value;
      await new Promise((r) => setTimeout(r, 50));
    }
  }

  async function worker(fake?: FakeChatProvider) {
    forgetVersions();
    if (fake) setAiProviders(() => fake);
    running.push(
      await startWorker({
        process: "t-funil",
        lanes: [...new Set(kinds.map((k) => k.lane))],
        kinds: kinds.map((declared) => ({ ...declared, backoffSeconds: [1], handler: handlers[declared.kind]! })),
        work,
        session,
        tickMs: 60_000,
      }),
    );
  }

  /** A firm with an area of its own (OneJur proposes its stages) and a person who wrote about it. */
  async function conversation(name: string, body: string) {
    const [person] = await admin<{ id: string }[]>`select tests.person(${`funil.${name}`}) as id`;
    const [firm] = await admin<{ id: string }[]>`select tests.firm(${`Escritório Funil ${name}`}, ${person!.id}) as id`;
    firms.push(firm!.id);
    const [area] = await admin<{ id: string }[]>`
      insert into core.firm_areas (org_id, law_area, name, source)
      values (${firm!.id}, 'trabalhista', 'Trabalhista', 'person') returning id`;
    await admin`select private.funnel_stages_ensure(${area!.id}::uuid)`;
    const [number] = await admin<{ id: string }[]>`
      insert into msg.numbers (org_id, provider, phone_number_id, display_phone)
      values (${firm!.id}, 'simulator', ${`sim-funil-${name}`}, '5562900000401') returning id`;
    const [conv] = await admin<{ id: string }[]>`
      insert into msg.conversations (org_id, number_id, wa_id, profile_name, last_inbound_at, last_direction)
      values (${firm!.id}, ${number!.id}, '5562999990091', 'Pessoa Do Funil Teste', now(), 'in') returning id`;
    await admin`
      insert into msg.messages (org_id, conversation_id, number_id, direction, kind, state, author, body, created_at)
      values (${firm!.id}, ${conv!.id}, ${number!.id}, 'in', 'text', 'received', 'client', ${body},
              now() - interval '1 minute')`;
    // What the turn read: the subject in the area, a person of the team called.
    await admin`
      insert into msg.conversation_flow (conversation_id, org_id, subject_area_id, subject_at, subject_end, subject_end_at)
      values (${conv!.id}, ${firm!.id}, ${area!.id}, now() - interval '2 minutes', 'team', now() - interval '2 minutes')`;
    return { firm: firm!.id, area: area!.id, conversation: conv!.id };
  }

  const cardOf = async (conversation: string) => {
    const [row] = await admin<
      { id: string; stage: string; key: string | null; how: string | null; excerpt: string | null }[]
    >`
      select f.id, s.name as stage, s.key, f.moved_how as how, f.moved_excerpt as excerpt
      from mkt.funnel_cards f join mkt.funnel_stages s on s.id = f.stage_id
      where f.conversation_id = ${conversation}`;
    return row ?? null;
  };

  /**
   * The reading waits a moment after the follow, so a burst of messages is read once: here it is due now, queued again
   * so the worker is woken as for any job.
   */
  const readNow = async (card: string, firm: string) => {
    await admin`delete from ops.jobs where kind = 'mkt.funnel_read' and key = ${card} and state = 'queued'`;
    await admin`select private.enqueue('mkt.funnel_read', ${card}, ${firm}::uuid)`;
  };

  it("follows the conversation into a card and moves it to the firm's own stage it shows", async () => {
    const fake = new FakeChatProvider("anthropic", () => ({
      etapa: "e1",
      trecho: "Trabalhei dois anos sem carteira e fui mandado embora.",
    }));
    const c = await conversation(
      "a",
      "Trabalhei dois anos sem carteira e fui mandado embora. Meu CPF é 529.982.247-25.",
    );
    await worker(fake);
    await admin`select private.funnel_due(${c.conversation}::uuid)`;
    const opened = await until(
      () => cardOf(c.conversation),
      (card) => card !== null,
    );
    expect(opened).toMatchObject({ key: "novo_contato" });
    const [due] = await admin<{ at: string | null }[]>`
      select funnel_due_at as at from msg.conversation_flow where conversation_id = ${c.conversation}`;
    expect(due!.at).toBeNull();

    await until(
      async () => (await admin`select 1 from ops.jobs where kind = 'mkt.funnel_read' and key = ${opened!.id}`).length,
      (n) => n > 0,
    );
    await readNow(opened!.id, c.firm);
    const moved = await until(
      () => cardOf(c.conversation),
      (card) => card?.how === "reading",
    );
    expect(moved).toMatchObject({ stage: "Qualificação", how: "reading" });
    expect(moved!.excerpt).toContain("sem carteira");
    // The model never reads a document of the person, and it reads the stages by their keys.
    const asked = JSON.stringify(fake.calls[0]!.messages);
    expect(asked).not.toContain("529.982.247-25");
    expect(asked).toContain("e1");
    const [ledger] = await admin<{ n: number }[]>`
      select count(*)::int as n from ops.work_ledger
      where org_id = ${c.firm} and kind = 'mkt.card_moved' and subject_id = ${opened!.id} and undone_at is null`;
    expect(ledger!.n).toBe(1);
  });

  it("leaves the card where it is when the conversation shows no stage", async () => {
    const fake = new FakeChatProvider("anthropic", () => ({ etapa: "", trecho: "" }));
    const c = await conversation("b", "Boa tarde, queria tirar uma dúvida.");
    await worker(fake);
    await admin`select private.funnel_due(${c.conversation}::uuid)`;
    const opened = await until(
      () => cardOf(c.conversation),
      (card) => card !== null,
    );
    await until(
      async () => (await admin`select 1 from ops.jobs where kind = 'mkt.funnel_read' and key = ${opened!.id}`).length,
      (n) => n > 0,
    );
    await readNow(opened!.id, c.firm);
    // Read, and marked so the same messages are not read again.
    const read = await until(
      async () => {
        const [row] = await admin<{ until: string | null }[]>`
          select read_until as until from mkt.funnel_cards where id = ${opened!.id}`;
        return row!.until;
      },
      (at) => at !== null,
    );
    expect(read).not.toBeNull();
    expect(fake.calls).toHaveLength(1);
    expect(await cardOf(c.conversation)).toMatchObject({ key: "novo_contato", how: null });
  });

  it("opens the card with the origin referral and the name the person said (MK-033)", async () => {
    const fake = new FakeChatProvider("anthropic", () => ({ etapa: "", trecho: "" }));
    const c = await conversation("c", "A Joana Ribeiro me indicou. Fui mandado embora sem receber a rescisão.");
    await admin`
      update msg.conversation_flow set referred_by = 'Joana Ribeiro', referred_at = now()
      where conversation_id = ${c.conversation}`;
    await worker(fake);
    await admin`select private.funnel_due(${c.conversation}::uuid)`;
    const opened = await until(
      async () => {
        const [row] = await admin<{ origin: string; detail: string | null }[]>`
          select origin, origin_detail as detail from mkt.funnel_cards where conversation_id = ${c.conversation}`;
        return row ?? null;
      },
      (card) => card !== null,
    );
    expect(opened).toEqual({ origin: "referral", detail: "Joana Ribeiro" });
  });

  it("opens the card and the case by the ad when the person came from one and also said who referred her (MK-A13)", async () => {
    const fake = new FakeChatProvider("anthropic", () => ({ etapa: "", trecho: "" }));
    const c = await conversation("d", "Vi o anúncio de vocês, e a Joana Ribeiro também me indicou.");
    await admin`
      update msg.conversations
      set ad_referral = ${admin.json({ sourceType: "ad", sourceId: "120000000000000" })},
          ad_at = now() - interval '3 minutes'
      where id = ${c.conversation}`;
    await admin`
      update msg.conversation_flow set referred_by = 'Joana Ribeiro', referred_at = now()
      where conversation_id = ${c.conversation}`;
    await worker(fake);
    await admin`select private.funnel_due(${c.conversation}::uuid)`;
    const card = async () => {
      const [row] = await admin<{ origin: string; detail: string | null; outcome: string | null }[]>`
        select origin, origin_detail as detail, outcome from mkt.funnel_cards where conversation_id = ${c.conversation}`;
      return row ?? null;
    };
    expect(await until(card, (row) => row !== null)).toEqual({ origin: "ads", detail: null, outcome: null });

    // OneJur opens the case from the conversation, as the turn does; the card that becomes it ends as a case.
    const [turn] = await admin<{ done: string }[]>`
      select worker.turn_apply(${c.conversation}::uuid, ${admin.json({
        seen_until: new Date().toISOString(),
        path: "team",
        reply: null,
        reply_mode: "send",
        call_team: "Demissão sem a rescisão",
        open_case: { area_id: c.area, name: "Pessoa Do Funil Teste" },
      })}, null) ->> 'done' as done`;
    expect(turn!.done).toBe("applied");
    await admin`select private.funnel_due(${c.conversation}::uuid)`;
    expect(await until(card, (row) => row?.outcome === "won")).toMatchObject({ origin: "ads", outcome: "won" });
    const [kase] = await admin<{ origin: string; channel: string | null }[]>`
      select k.origin, k.channel from cases.cases k
      join mkt.funnel_cards f on f.case_id = k.id where f.conversation_id = ${c.conversation}`;
    expect(kase).toEqual({ origin: "ads", channel: "ads" });
  });
});
