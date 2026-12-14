// The DJEN to a confirmed deadline, by the worker against the embedded database (docs/PLANO.md F6, prontos 4 and 5;
// parity TB-023 to TB-037): a registration of a person of the firm read through the stand-in of the DJEN; the
// communication kept once and found by its lawsuit's number; OneJur's reading (the AI's answers checked by the rule)
// triaging it and taking the deadline the text says without doubt; the deadline counted over the TJGO's calendar and
// confirmed by OneJur on the rule's day. An invented firm and client. Run by npm run test:costura, which gives
// EMBEDDED_DB_URL.
import { forgetVersions } from "@onejur/ai";
import { FakeChatProvider } from "@onejur/ai/fake";
import postgres, { type Sql } from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setAiProviders } from "../../../infra/ai.ts";
import { startWorker, type RunningWorker } from "../../../infra/worker/runtime.ts";
import { handlers } from "./handlers.ts";
import { kinds } from "./kinds.ts";

const url = process.env.EMBEDDED_DB_URL;
const asWorker = { connection: { options: "-c role=app_worker" } } as const;

const TEXT =
  "Processo 0000001-88.2099.8.09.0001. Intime-se a parte autora para, no prazo de 15 (quinze) dias, " +
  "apresentar réplica à contestação.";

describe.skipIf(!url)("the DJEN to a confirmed deadline", () => {
  let admin: Sql;
  let work: Sql;
  let session: Sql;
  const running: RunningWorker[] = [];

  beforeAll(async () => {
    process.env.DJEN_SIMULATOR = "1";
    admin = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
    work = postgres(url ?? "", { max: 3, prepare: false, onnotice: () => {}, ...asWorker });
    session = postgres(url ?? "", { max: 2, prepare: false, onnotice: () => {}, ...asWorker });
  });

  afterAll(async () => {
    for (const worker of running.splice(0)) await worker.stop(5_000).catch(() => {});
    setAiProviders(null);
    delete process.env.DJEN_SIMULATOR;
    await admin`delete from ops.jobs where kind like 'lawsuits.%'`;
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

  it("reads the DJEN, triages the publication, takes its deadline and counts it", async () => {
    // The AI's answers by the task's schema: a sure triage as a deadline, and the term as the text writes it.
    const fake = new FakeChatProvider("anthropic", (output) => {
      const props = (output.schema.properties ?? {}) as Record<string, unknown>;
      if ("categoria" in props)
        return { resumo: "Réplica à contestação.", categoria: "prazo", certeza: "alta", urgente: false };
      if ("ha_prazo" in props)
        return {
          ha_prazo: true,
          dias: 15,
          contagem: "uteis",
          a_partir: "publicacao",
          ato: "replica",
          trecho: "no prazo de 15 (quinze) dias, apresentar réplica à contestação",
          observacoes: "",
        };
      return {
        resumo_escritorio: "Réplica.",
        resumo_cliente: "",
        acao: "replica",
        motivo: "Pede réplica.",
        pendencias: [],
      };
    });
    forgetVersions();
    setAiProviders(() => fake);
    running.push(
      await startWorker({
        process: "t-tribunais",
        lanes: ["external", "ai-background", "core"],
        kinds: kinds.map((k) => ({ ...k, backoffSeconds: [1], handler: handlers[k.kind]! })),
        work,
        session,
        tickMs: 60_000,
      }),
    );

    const [person] = await admin<{ id: string }[]>`select tests.person('tribunais.a') as id`;
    const [firm] = await admin<{ id: string }[]>`select tests.firm('Escritório Tribunais A', ${person!.id}) as id`;
    const [oab] = await admin<{ id: string }[]>`
      insert into core.bar_registrations (user_id, uf, number) values (${person!.id}, 'GO', '76543') returning id`;
    const [opened] = await admin<{ id: string }[]>`
      insert into cases.cases (org_id, number, origin, responsible_id, opened_by)
      values (${firm!.id}, 1, 'hand', ${person!.id}, ${person!.id}) returning id`;
    const [lawsuit] = await admin<{ id: string }[]>`
      insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status)
      values (${firm!.id}, ${opened!.id}, '00000018820998090001', 'TJGO', 'juizado', 'Anápolis', 'filing', 'filed')
      returning id`;
    // What the stand-in of the DJEN answers for the registration, made available today.
    const [today] = await admin<{ d: string }[]>`select private.brasilia_today()::text as d`;
    await admin`insert into lawsuits.djen_stand_in (uf, number, communication) values ('GO', '76543',
      ${admin.json({
        hash: `costura-${oab!.id}`,
        court: "TJGO",
        cnj: "0000001-88.2099.8.09.0001",
        availableOn: today!.d,
        kind: "Intimação",
        documentType: "Despacho",
        text: TEXT,
        link: null,
        unit: null,
        className: "Procedimento do Juizado Especial Cível",
        active: true,
        cancelReason: null,
        parties: [],
        lawyers: [{ uf: "GO", number: "76543" }],
      })}::jsonb)`;
    // The reconciler writes the readings of every firm, and another file's cleanup deletes a firm at the same time: a
    // deadlock between them is what the worker's next tick retries, so the test retries it too.
    for (let attempt = 1; ; attempt += 1) {
      try {
        await admin`select worker.reconcile_djen_capture()`;
        break;
      } catch (thrown) {
        if ((thrown as { code?: string }).code !== "40P01" || attempt >= 3) throw thrown;
      }
    }

    const kept = await until(
      () => admin<{ id: string; lawsuit_id: string | null }[]>`
        select id, lawsuit_id from lawsuits.publications where org_id = ${firm!.id}`,
      (rows) => rows.length === 1,
    );
    expect(kept).toHaveLength(1);
    expect(kept[0]!.lawsuit_id).toBe(lawsuit!.id);

    const read = await until(
      () => admin<{ category: string | null; triaged_by: string | null; ack_owed: boolean }[]>`
        select category, triaged_by, ack_owed from lawsuits.publications where id = ${kept[0]!.id}`,
      (rows) => rows[0]?.category !== null,
    );
    expect(read[0]).toEqual({ category: "prazo", triaged_by: "platform", ack_owed: true });

    const counted = await until(
      () => admin<{ status: string; act: string | null; due_on: string | null; rule: string | null }[]>`
        select status, act, due_on::text, rule from lawsuits.deadlines where publication_id = ${kept[0]!.id}`,
      (rows) => rows[0]?.status === "open",
    );
    expect(counted[0]).toMatchObject({ status: "open", act: "replica", rule: "prazo-v3" });
    expect(counted[0]!.due_on! > today!.d).toBe(true);

    const [reading] = await admin<{ through: string | null; last_code: string | null }[]>`
      select through::text, last_code from lawsuits.djen_reads where registration_id = ${oab!.id}`;
    expect(reading).toEqual({ through: today!.d, last_code: "done" });
    // Nothing the reading kept reached the AI as a person: the text is the court's.
    expect(fake.calls.length).toBeGreaterThanOrEqual(3);
  });
});
