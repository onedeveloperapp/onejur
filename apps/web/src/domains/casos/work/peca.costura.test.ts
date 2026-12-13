// The piece of a planned lawsuit by the worker against the embedded database (parity IA-032 to IA-039): written by the
// stand-in AI from the firm's model, the library and the case's facts, with nobody's name in what the AI read; read by
// the rule and approved by OneJur where the gate passes; issued on a blank sheet, its marks filled from the lawsuit
// (the client's qualification, the opposing party, the court), the PDF kept. An invented firm and client; the
// stand-in store. Run by npm run test:costura, which gives EMBEDDED_DB_URL.
import { forgetVersions } from "@onejur/ai";
import { FakeChatProvider } from "@onejur/ai/fake";
import { FakeObjectStore } from "@onejur/storage";
import postgres, { type Sql } from "postgres";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { setAiProviders } from "../../../infra/ai.ts";
import { replaceObjectStore } from "../../../infra/storage.ts";
import { startWorker, type RunningWorker } from "../../../infra/worker/runtime.ts";
import { handlers } from "./handlers.ts";
import { kinds } from "./kinds.ts";

const url = process.env.EMBEDDED_DB_URL;
const asWorker = { connection: { options: "-c role=app_worker" } } as const;

const TEXT = [
  "EXCELENTÍSSIMO(A) SENHOR(A) JUIZ(A) DE DIREITO DO [[JUIZO]]",
  "[[PARTES]], vem propor ação de reparação em face de [[RE]], pelos fatos a seguir.",
  "DOS FATOS",
  "A parte autora foi cobrada duas vezes pela mesma conta e não obteve a devolução, apesar dos pedidos feitos.",
  "Dá-se à causa o valor de [[VALOR_DA_CAUSA]].",
  "[[ADVOGADOS]]",
].join("\n\n");

describe.skipIf(!url)("the piece of a planned lawsuit", () => {
  let admin: Sql;
  let work: Sql;
  let session: Sql;
  let store: FakeObjectStore;
  const running: RunningWorker[] = [];

  beforeAll(async () => {
    admin = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
    work = postgres(url ?? "", { max: 3, prepare: false, onnotice: () => {}, ...asWorker });
    session = postgres(url ?? "", { max: 2, prepare: false, onnotice: () => {}, ...asWorker });
  });

  afterEach(async () => {
    for (const worker of running.splice(0)) await worker.stop(5_000).catch(() => {});
    replaceObjectStore(null);
    setAiProviders(null);
    await admin`delete from ops.jobs where kind like 'lawsuits.piece_%' or kind in ('cases.state', 'docs.expire_reservation')`;
  });

  afterAll(async () => {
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

  it("writes, approves and issues the petition, never showing the AI who the case is about", async () => {
    const fake = new FakeChatProvider("anthropic", () => ({ texto: TEXT, pendencias: [], observacoes: [] }));
    forgetVersions();
    setAiProviders(() => fake);
    store = new FakeObjectStore();
    replaceObjectStore(() => store);
    running.push(
      await startWorker({
        process: "t-peca",
        lanes: ["ai-background", "render"],
        kinds: kinds
          .filter((k) => k.kind === "lawsuits.piece_write" || k.kind === "lawsuits.piece_issue")
          .map((k) => ({ ...k, backoffSeconds: [1], handler: handlers[k.kind]! })),
        work,
        session,
        tickMs: 60_000,
      }),
    );

    const [person] = await admin<{ id: string }[]>`select tests.person('peca.a') as id`;
    const [firm] = await admin<{ id: string }[]>`select tests.firm('Escritório Peça A', ${person!.id}) as id`;
    await admin`insert into core.bar_registrations (user_id, uf, number) values (${person!.id}, 'GO', '65432')`;
    const [opened] = await admin<{ id: string }[]>`
      insert into cases.cases (org_id, number, origin, responsible_id, opened_by)
      values (${firm!.id}, 1, 'hand', ${person!.id}, ${person!.id}) returning id`;
    const [who] = await admin<{ id: string }[]>`
      insert into core.people (org_id, full_name, cpf, nationality, postal_code, street, address_number, city, uf)
      values (${firm!.id}, 'Joana Exemplo da Silva', '52998224725', 'Brasileira', '75000000', 'Rua das Flores', '100',
              'Anápolis', 'GO') returning id`;
    const [party] = await admin<{ id: string }[]>`
      insert into cases.parties (case_id, org_id, person_id, role)
      values (${opened!.id}, ${firm!.id}, ${who!.id}, 'author') returning id`;
    await admin`
      insert into cases.account_order (case_id, org_id, state, chronology)
      values (${opened!.id}, ${firm!.id}, 'ready', '1. Joana Exemplo da Silva pagou a mesma conta duas vezes.')`;
    await admin`
      insert into docs.models (org_id, name, document, body, is_default)
      values (${firm!.id}, 'Inicial do escritório', 'peticao', ${TEXT}, true)`;
    const [lawsuit] = await admin<{ id: string }[]>`
      insert into lawsuits.lawsuits (org_id, case_id, court, kind, comarca, origin, status, confirmed_at,
        opponent_name, opponent_doc)
      values (${firm!.id}, ${opened!.id}, 'TJGO', 'juizado', 'Anápolis', 'plan', 'planned', now(),
        'Empresa Exemplo Ltda.', '11222333000181') returning id`;
    await admin`insert into lawsuits.claimants (lawsuit_id, org_id, party_id, reason, claim_cents)
      values (${lawsuit!.id}, ${firm!.id}, ${party!.id}, 'adult', 1000000)`;
    await admin`insert into lawsuits.lawyers (lawsuit_id, org_id, user_id) values (${lawsuit!.id}, ${firm!.id}, ${person!.id})`;
    // The firm waived the client's check of the facts: OneJur may approve the petition by itself (IA-044).
    const [piece] = await admin<{ id: string }[]>`
      insert into lawsuits.pieces (org_id, case_id, lawsuit_id, status)
      values (${firm!.id}, ${opened!.id}, ${lawsuit!.id}, 'writing') returning id`;
    await admin`insert into lawsuits.piece_facts (piece_id, org_id, case_id, version, status, waived_reason)
      values (${piece!.id}, ${firm!.id}, ${opened!.id}, 0, 'waived', 'O cliente já conferiu pessoalmente.')`;
    await admin`select private.enqueue('lawsuits.piece_write', ${piece!.id}, ${firm!.id}::uuid)`;

    const issued = await until(
      async () => {
        const [row] = await admin<{ status: string; approved_alone: boolean; file_id: string | null }[]>`
          select status, approved_alone, file_id from lawsuits.pieces where id = ${piece!.id}`;
        return row;
      },
      (row) => row?.status === "issued" || row?.status === "failed",
    );
    expect(issued).toMatchObject({ status: "issued", approved_alone: true });
    const [file] = await admin<
      { path: string; state: string }[]
    >`select path, state from docs.files where id = ${issued!.file_id}`;
    expect(file?.state).toBe("stored");
    expect(store.objects.has(file!.path)).toBe(true);
    const read = fake.calls.map((call) => String(call.messages[0]?.content ?? "")).join("\n");
    expect(read).not.toContain("Joana");
    expect(read).toContain("[nome] pagou a mesma conta");
  });
});
