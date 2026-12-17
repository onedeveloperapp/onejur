// The Conteúdo's work against the embedded database (parity MK-040 to MK-044): a firm that set up its Conteúdo has
// the week's reading of its area opened by the plan; the reading finds the subject asked through the task and keeps it
// as an idea; the plan puts the idea on a day of the next two weeks; the pauta is written, what the OAB's rule finds is
// rewritten with each swap kept, the AI reads it as a lawyer would, and a piece whose day is five days away or less
// has its art drawn (parity MK-050 to MK-054: the stand-in renderer, the files kept) and goes to the lawyer, the line
// of the bell open. An area with nothing to read is recorded with no AI. Run by npm run test:costura, which gives
// EMBEDDED_DB_URL.
import { forgetVersions } from "@onejur/ai";
import { FakeChatProvider } from "@onejur/ai/fake";
import { FakeObjectStore } from "@onejur/storage/fake";
import postgres, { type Sql } from "postgres";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { setAiProviders } from "../../../infra/ai.ts";
import { replaceObjectStore } from "../../../infra/storage.ts";
import { startWorker, type RunningWorker } from "../../../infra/worker/runtime.ts";
import { artFileNames } from "../views/art.ts";
import { fakeArtRenderer, replaceArtRenderer } from "./art-render.ts";
import { handlers } from "./handlers.ts";
import { kinds as allKinds } from "./kinds.ts";

// The firm's marketing work, never the platform's reading of public sources (ref.radar_read), which would reach the
// real bar and IBGE from a test and write over the Radar's own test.
const kinds = allKinds.filter((k) => !k.kind.startsWith("ref."));

const url = process.env.EMBEDDED_DB_URL;
const asWorker = { connection: { options: "-c role=app_worker" } } as const;
const KINDS = [
  "mkt.content_plan",
  "mkt.topics_read",
  "mkt.content_write",
  "mkt.content_rewrite",
  "mkt.art_ask",
  "mkt.art_draw",
  "mkt.art_timeout",
];

const slide = (role: string, label: string, title: string, lines: string[]) => ({
  role,
  label,
  title,
  lines,
  cards: [],
  figure: null,
});
const CLEAN = {
  formato: "carrossel",
  gancho: "Sem ponto, sem prova?",
  tipo_gancho: "mito",
  legenda:
    "Sem ponto, sem prova? Não é bem assim.\n\nAs horas extras podem ser provadas por mensagens e testemunhas.\n\nSalve este post para consultar quando precisar.",
  slides: [
    slide("gancho", "HORAS EXTRAS", "Sem ponto, sem prova?", ["Veja como a jornada pode ser provada."]),
    slide("ponto", "OUTRAS PROVAS", "Mensagens e testemunhas", ["Mensagens fora do horário também são prova."]),
    slide("chamada", "SALVE", "Guarde para depois", ["Salve e compartilhe com quem precisa."]),
  ],
  trocas: [],
};

describe.skipIf(!url)("the Conteúdo's work", () => {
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
    replaceArtRenderer(undefined);
    replaceObjectStore(null);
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
    const deadline = Date.now() + 20_000;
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
        process: "t-conteudo",
        lanes: [...new Set(kinds.map((k) => k.lane))],
        kinds: kinds.map((declared) => ({ ...declared, backoffSeconds: [1], handler: handlers[declared.kind]! })),
        work,
        session,
        tickMs: 60_000,
      }),
    );
  }

  /** A firm with its Conteúdo set up on Instagram and an area; with questions, a conversation of the area 10 days ago. */
  async function firm(name: string, questions: string[]) {
    const [person] = await admin<{ id: string }[]>`select tests.person(${`cnt.${name}`}) as id`;
    const [org] = await admin<{ id: string }[]>`
      select tests.firm(${`Escritório Conteúdo ${name}`}, ${person!.id}) as id`;
    firms.push(org!.id);
    const [area] = await admin<{ id: string }[]>`
      insert into core.firm_areas (org_id, law_area, name, source)
      values (${org!.id}, 'trabalhista', 'Trabalhista', 'person') returning id`;
    await admin`
      insert into mkt.settings (org_id, content_since, instagram, per_week, plan_at)
      values (${org!.id}, now(), '@conteudo.exemplo', 3, now())`;
    if (questions.length > 0) {
      const [number] = await admin<{ id: string }[]>`
        insert into msg.numbers (org_id, provider, phone_number_id, display_phone)
        values (${org!.id}, 'simulator', ${`sim-cnt-${name}`}, '5562900000403') returning id`;
      const at = new Date(Date.now() - 10 * 86_400_000);
      const [conv] = await admin<{ id: string }[]>`
        insert into msg.conversations (org_id, number_id, wa_id, profile_name, last_inbound_at, last_message_at,
                                       last_direction)
        values (${org!.id}, ${number!.id}, '5562999990093', 'Paulo Exemplo Teste', ${at}, ${at}, 'in')
        returning id`;
      for (const [i, body] of questions.entries()) {
        await admin`
          insert into msg.messages (org_id, conversation_id, number_id, direction, kind, state, author, body, created_at)
          values (${org!.id}, ${conv!.id}, ${number!.id}, 'in', 'text', 'received', 'client', ${body},
                  ${new Date(at.getTime() - i * 60_000)})`;
      }
      await admin`
        insert into msg.conversation_flow (conversation_id, org_id, subject_area_id, subject_at)
        values (${conv!.id}, ${org!.id}, ${area!.id}, ${at})`;
    }
    return { org: org!.id, area: area!.id, person: person!.id };
  }

  it("reads the area, plans the idea, writes and corrects its pauta, and gives it to the lawyer", async () => {
    const fake = new FakeChatProvider("anthropic", (output, messages) => {
      const properties = (output.schema as { properties?: Record<string, unknown> }).properties ?? {};
      if ("temas" in properties) {
        return {
          temas: [
            {
              titulo: "Horas extras sem registro de ponto: como provar",
              chave: "hora-extra-sem-ponto",
              perguntas: 2,
              exemplos: ["Trabalhei sem ponto, como provo a hora extra?"],
              de: "atendimento",
              ideia: null,
            },
          ],
        };
      }
      if ("pontos" in properties) return { pontos: [] };
      const text = String(messages[0]?.content ?? "");
      if (text.startsWith("Modo: escrever."))
        return { ...CLEAN, legenda: `Somos especialistas em horas extras. ${CLEAN.legenda}` };
      if (text.startsWith("Modo: corrigir.")) {
        return { ...CLEAN, trocas: [{ de: "Somos especialistas em horas extras.", para: "" }] };
      }
      return CLEAN;
    });
    const store = new FakeObjectStore();
    replaceObjectStore(() => store);
    replaceArtRenderer(fakeArtRenderer());
    const c = await firm("a", [
      "Trabalhei dois anos sem bater ponto, como provo as horas extras?",
      "A empresa não tinha relógio de ponto, tenho direito às horas extras? Meu CPF é 529.982.247-25",
    ]);
    await worker(fake);
    await admin`select private.enqueue('mkt.content_plan', ${c.org}, ${c.org}::uuid)`;

    const piece = await until(
      async () => {
        const [row] = await admin<
          {
            status: string;
            hook: string | null;
            planned_on: string | null;
            network: string | null;
            topic_key: string | null;
            check: {
              findings: unknown[];
              swapped: { de: string; para: string }[];
              ai: { pontos: unknown[] } | null;
            } | null;
          }[]
        >`
          select status, hook, planned_on::text, network, topic_key, check_result as check
          from mkt.content_pieces where org_id = ${c.org}`;
        return row ?? null;
      },
      (row) => row?.status === "em_validacao",
    );
    expect(piece).toMatchObject({
      status: "em_validacao",
      hook: "Sem ponto, sem prova?",
      network: "instagram",
      topic_key: "hora-extra-sem-ponto",
    });
    expect(piece!.check!.findings).toEqual([]);
    expect(piece!.check!.swapped).toEqual([{ de: "Somos especialistas em horas extras.", para: "" }]);
    expect(piece!.check!.ai).toEqual({ pontos: [] });

    // Its art was drawn before the lawyer saw it: three slides, the PDF and the ZIP, each file kept and measured.
    const arts = await admin<{ state: string; version: number; theme: string | null; pdf: boolean }[]>`
      select state, version, theme, pdf_file_id is not null as pdf from mkt.content_arts where org_id = ${c.org}`;
    expect(arts).toEqual([{ state: "pronta", version: 1, theme: "claro", pdf: true }]);
    const files = await admin<{ name: string; state: string; sha256: string | null }[]>`
      select f.name, f.state, f.sha256 from docs.files f where f.org_id = ${c.org} and f.purpose = 'content_art'
      order by f.name`;
    const [titled] = await admin<{ title: string }[]>`select title from mkt.content_pieces where org_id = ${c.org}`;
    const names = artFileNames(titled!.title, 3);
    expect(names.pdf.length).toBeLessThanOrEqual(44);
    expect(files.map((file) => file.name)).toEqual([
      names.slide(0),
      names.slide(1),
      names.slide(2),
      names.pdf,
      names.zip,
    ]);
    expect(files.every((file) => file.state === "stored" && file.sha256 !== null)).toBe(true);
    const [slides] = await admin<{ n: number }[]>`
      select count(*)::int as n from mkt.content_art_files where org_id = ${c.org}`;
    expect(slides!.n).toBe(3);

    // The reading kept the counts and the subject, never the messages; the model never read the CPF.
    const [reading] = await admin<{ state: string; conversations: number; messages: number; subjects: unknown[] }[]>`
      select state, conversations, messages, subjects from mkt.asked_topics where org_id = ${c.org}`;
    expect(reading).toMatchObject({ state: "done", conversations: 1, messages: 2 });
    expect(JSON.stringify(fake.calls.map((call) => call.messages))).not.toContain("529.982.247-25");

    // OneJur's work is on its ledger, and the lawyers' bell has the piece to approve.
    const ledger = await admin<{ kind: string }[]>`
      select kind from ops.work_ledger where org_id = ${c.org} order by kind`;
    expect(ledger.map((row) => row.kind)).toEqual(["mkt.art_drawn", "mkt.pauta_written", "mkt.topics_read"]);
    const lines = await admin<{ kind: string }[]>`
      select kind from ops.attention where org_id = ${c.org} and kind like 'mkt.peca%'`;
    expect(lines.map((row) => row.kind)).toContain("mkt.peca_validacao");
  });

  it("records an area with nothing to read with no AI, and plans nothing", async () => {
    const fake = new FakeChatProvider("anthropic");
    const c = await firm("b", []);
    await worker(fake);
    await admin`select private.enqueue('mkt.content_plan', ${c.org}, ${c.org}::uuid)`;
    const reading = await until(
      async () => {
        const [row] = await admin<{ state: string }[]>`
          select state from mkt.asked_topics where org_id = ${c.org}`;
        return row ?? null;
      },
      (row) => row?.state === "empty",
    );
    expect(reading?.state).toBe("empty");
    expect(fake.calls).toHaveLength(0);
    const [pieces] = await admin<{ n: number }[]>`
      select count(*)::int as n from mkt.content_pieces where org_id = ${c.org}`;
    expect(pieces!.n).toBe(0);
  });

  it("writes a piece a person asked for from their words, in the format they chose, asking again for another (MK-082)", async () => {
    const STORY = {
      ...CLEAN,
      formato: "story",
      slides: [slide("gancho", "INTERVALO", "Almoço é direito", ["Quem trabalha mais de 6 horas tem 1 hora."])],
    };
    let writings = 0;
    const fake = new FakeChatProvider("anthropic", (output) => {
      const properties = (output.schema as { properties?: Record<string, unknown> }).properties ?? {};
      if ("pontos" in properties) return { pontos: [] };
      writings += 1;
      // The first answer is a carousel: the story asked is asked again.
      return writings === 1 ? CLEAN : STORY;
    });
    const c = await firm("pedido", []);
    await worker(fake);
    const day = new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10);
    const [asked] = await admin.begin(async (tx) => {
      await tx`select tests.sign_in(${c.person})`;
      const rows = await tx<{ id: string }[]>`
        select api.content_piece_request('Um story sobre o intervalo para almoço. Cite a CLT e o CPF 529.982.247-25.',
          'Um story sobre o intervalo para almoço.', 'story', 'instagram', ${c.area}::uuid, ${day}::date) as id`;
      await tx`select tests.sign_out()`;
      return rows;
    });

    // The carousel was refused and the job waits for its next try: it is brought to now, as the hourly net would.
    const retried = await until(
      async () => {
        const [row] = await admin<{ attempts: number }[]>`
          select attempts from ops.jobs where kind = 'mkt.content_write' and key = ${asked!.id} and state = 'queued'`;
        return row?.attempts ?? 0;
      },
      (attempts) => attempts >= 1,
    );
    expect(retried).toBe(1);
    expect(writings).toBe(1);
    await admin`select private.enqueue('mkt.content_write', ${asked!.id}, ${c.org}::uuid)`;

    const piece = await until(
      async () => {
        const [row] = await admin<{ written: boolean; format: string; ratio: string; slides: unknown[] }[]>`
          select written_at is not null as written, format, ratio, slides from mkt.content_pieces
          where id = ${asked!.id}`;
        return row ?? null;
      },
      (row) => row?.written === true,
    );
    expect(piece).toMatchObject({ written: true, format: "story", ratio: "9:16" });
    expect(piece!.slides).toHaveLength(1);
    const asks = fake.calls
      .map((call) => String(call.messages[0]?.content ?? ""))
      .filter((text) => text.startsWith("Modo: escrever."));
    expect(asks).toHaveLength(2);
    expect(asks[0]).toContain("Pedido de uma pessoa do escritório: Um story sobre o intervalo para almoço.");
    expect(asks[0]).toContain("Formato pedido pelo escritório: story.");
    expect(asks[0]).not.toContain("Quantos perguntaram");
    expect(JSON.stringify(fake.calls.map((call) => call.messages))).not.toContain("529.982.247-25");
  });
});
