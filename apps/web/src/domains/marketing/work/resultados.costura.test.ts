// The channel of a cost of marketing against the embedded database (parity MK-037): a bill of the category Marketing
// written in the books asks OneJur its channel when its transaction ends; the vendors' list proposes it without the AI;
// with no rule, the task reads who charged and the description through the executor with the stand-in, never an
// e-mail or a CPF, and its reason is kept as a person reads it (no dash, no exclamation mark); an answer that names no
// channel of the three is one of the three tries. Run by npm run test:costura, which gives EMBEDDED_DB_URL.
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
const KIND = "mkt.cost_channel_propose";

interface Kept {
  proposed: string | null;
  by: string | null;
  reason: string | null;
  tries: number;
}

describe.skipIf(!url)("the channel of a cost of marketing", () => {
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
    await admin`delete from ops.jobs where kind = ${KIND} and org_id = any(${firms}::uuid[])`;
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
        process: "t-resultados",
        lanes: [...new Set(kinds.map((k) => k.lane))],
        kinds: kinds.map((declared) => ({ ...declared, backoffSeconds: [1], handler: handlers[declared.kind]! })),
        work,
        session,
        tickMs: 60_000,
      }),
    );
  }

  /** A firm with its books open, and a bill of marketing written in them. */
  async function bill(name: string, counterparty: string, description: string | null): Promise<string> {
    const [person] = await admin<{ id: string }[]>`select tests.person(${`resultados.${name}`}) as id`;
    const [firm] = await admin<{ id: string }[]>`
      select tests.firm(${`Escritório Resultados ${name}`}, ${person!.id}) as id`;
    firms.push(firm!.id);
    await admin.begin(async (tx) => {
      await tx`select tests.sign_in(${person!.id})`;
      await tx`select api.fin_open_books((current_date - interval '3 months')::date)`;
      await tx`select tests.sign_out()`;
    });
    const [made] = await admin<{ id: string }[]>`
      insert into fin.bills (org_id, direction, counterparty, description, category_id, cents, due_on, competence_on)
      values (${firm!.id}, 'pay', ${counterparty}, ${description},
              (select id from fin.categories where org_id = ${firm!.id} and code = 'despesa.marketing'), 50000,
              current_date + 10, current_date)
      returning id`;
    return made!.id;
  }

  const kept = async (id: string) => {
    const [row] = await admin<Kept[]>`
      select proposed_channel as proposed, proposed_by as by, proposed_reason as reason, ai_tries as tries
      from mkt.cost_channels where bill_id = ${id}`;
    return row ?? null;
  };

  it("proposes by the vendors' list, the AI never asked", async () => {
    const fake = new FakeChatProvider("anthropic", () => ({ canal: "geral", motivo: "Não deveria ser chamada." }));
    const id = await bill("a", "Meta Platforms Ireland Ltd", "Anúncios de dezembro");
    const [queued] = await admin<{ n: number }[]>`
      select count(*)::int as n from ops.jobs where kind = ${KIND} and key = ${`bill:${id}`}`;
    expect(queued!.n).toBe(1);
    await worker(fake);
    const row = await until(
      () => kept(id),
      (value) => value?.proposed !== null && value?.proposed !== undefined,
    );
    expect(row).toMatchObject({ proposed: "ads", by: "vendor" });
    expect(fake.calls).toHaveLength(0);
  });

  it("asks the AI with no rule, masked, and keeps its reason as a person reads it", async () => {
    const fake = new FakeChatProvider("anthropic", () => ({
      canal: "procura_direta",
      motivo: "A descrição fala de artigos para o blog — do escritório!",
    }));
    const id = await bill("b", "Carla Redatora Teste", "Artigos do blog, contato carla@exemplo.com.br");
    await worker(fake);
    const row = await until(
      () => kept(id),
      (value) => value?.proposed !== null && value?.proposed !== undefined,
    );
    expect(row).toMatchObject({
      proposed: "organic",
      by: "ai",
      reason: "A descrição fala de artigos para o blog, do escritório.",
    });
    expect(fake.calls).toHaveLength(1);
    const asked = JSON.stringify(fake.calls[0]!.messages);
    expect(asked).toContain("Quem cobrou: Carla Redatora Teste.");
    expect(asked).not.toContain("carla@exemplo.com.br");
    const [run] = await admin<{ subject: string; task: string }[]>`
      select subject_id as subject, task from ai.runs where org_id = ${firms.at(-1)!} order by started_at desc limit 1`;
    expect(run).toEqual({ subject: `bill:${id}`, task: "marketing.canal_custo" });
  });

  it("counts an answer with no channel of the three as one try, and asks again later", async () => {
    const fake = new FakeChatProvider("anthropic", () => ({ canal: "indicacao", motivo: "Comissão por indicação." }));
    const id = await bill("c", "Carlos Exemplo Teste", "Comissão por indicação de clientes");
    await worker(fake);
    const row = await until(
      () => kept(id),
      (value) => (value?.tries ?? 0) > 0,
    );
    expect(row).toMatchObject({ proposed: null, by: null, tries: 1 });
    const [again] = await admin<{ n: number }[]>`
      select count(*)::int as n from ops.jobs where kind = ${KIND} and key = ${`bill:${id}`} and run_at > now()`;
    expect(again!.n).toBe(1);
  });
});
