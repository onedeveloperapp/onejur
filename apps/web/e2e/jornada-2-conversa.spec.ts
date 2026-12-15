// Journey 2, from a WhatsApp conversation to an opened case, through the simulator (docs/PLANO.md 4.8; parity AT-006,
// AT-016, 0068 the triage by an area's script): the partner connects the WhatsApp simulator in Conexões; a client
// writes from the simulator's page on a phone; the conversation reaches the attendance with OneJur and the worker's
// first turn runs. The subject the AI reads starts the triage of the area (the development AI is the stand-in, which
// reads no area: the triage stands begun as the turn writes it, as pgTAP and the unit test cover the reading); the
// client answers by number, the kind of case, the script's question, the full name and "1" to go on; the worker's
// turns follow the firm's table with no AI, the case of the area opens with the kind and the script's version for the
// name given, and the client gets the link in the firm's name. The case is on the firm's list. Every person is
// invented.
import { checkScreen, fitsWidth } from "./apoio/leitura.ts";
import { signIn, until } from "./apoio/inventados.ts";
import { expect, press, test } from "./apoio/teste.ts";

const SCRIPT = {
  tipos: [
    { chave: "divorcio", nome: "Divórcio consensual", documentos: [], pecas: [] },
    { chave: "pensao", nome: "Pensão alimentícia", documentos: [], pecas: [] },
  ],
  perguntas: [
    {
      chave: "cidade",
      texto: "Mora em Goiás?",
      tipos: [],
      opcoes: [
        { chave: "sim", texto: "Sim", criterio: "segue" },
        { chave: "nao", texto: "Não", criterio: "nao_atendemos" },
      ],
    },
  ],
  etapas: [],
  tarefas: [],
  honorarios: "Os honorários são combinados na primeira conversa.",
  duvidas: "",
  recusa: "",
  tribunais: [],
  sensiveis: [],
};

test("jornada 2: da conversa no WhatsApp ao caso aberto", async ({ inventados, abrir }) => {
  const { sql, tag } = inventados;
  const firmName = `Prado Antunes Advocacia ${tag}`;
  const owner = await inventados.person("socia", "Helena Prado Exemplo");
  const org = await inventados.firm(owner, firmName);
  const [area] = await sql<{ id: string }[]>`
    insert into core.firm_areas (org_id, law_area, name, source) values (${org}, 'familia', 'Família', 'person')
    returning id`;
  const [script] = await sql<{ id: string }[]>`
    insert into core.area_scripts (org_id, area_id, version, status, script, published_at)
    values (${org}, ${area!.id}, 1, 'published', ${sql.json(SCRIPT)}, now()) returning id`;

  // The partner connects the simulator where the firm's WhatsApp is connected.
  const context = await abrir();
  const p = await context.newPage();
  await signIn(p, owner, "/atendimento");
  await expect(p.getByRole("heading", { name: "Atendimento", level: 1 })).toBeVisible();
  await expect(p.locator("#conteudo")).toContainText("O WhatsApp do escritório ainda não está ligado");
  await p.getByRole("link", { name: "Ir para Conexões" }).click();
  await p.waitForURL((url) => url.pathname === "/settings/conexoes");
  const card = p.locator("section", { has: p.getByRole("heading", { name: "WhatsApp do escritório" }) });
  await press(card.getByRole("button", { name: "Ligar o simulador do WhatsApp" }));
  await press(p.getByRole("dialog").getByRole("button").last());
  await expect(card.getByText("Simulador do WhatsApp: nenhuma mensagem sai de verdade")).toBeVisible();
  const [number] = await sql<{ id: string; phone_number_id: string }[]>`
    select id, phone_number_id from msg.numbers where org_id = ${org} and state = 'active'`;
  expect(number?.phone_number_id, "the simulator is the firm's number").toMatch(/^sim-/u);
  await checkScreen(p, "Conexões com o simulador ligado");

  // The client writes from the simulator's page, on a phone.
  const phone = await abrir("celular");
  const m = await phone.newPage();
  await m.goto(`/simulador/whatsapp/${number!.phone_number_id}?de=5562988881239&nome=Mari`);
  await expect(m.getByRole("heading", { name: "Simulador do WhatsApp" })).toBeVisible();
  await expect(m.locator("body")).toContainText("Nada sai de verdade");
  await m.getByLabel("Mensagem", { exact: true }).fill("Quero me divorciar, como faço?");
  await press(m.getByRole("button", { name: "Enviar" }));
  await expect(m.getByText("Quero me divorciar", { exact: false }).first()).toBeVisible();
  const conversation = await until(
    () => sql<{ id: string }[]>`select id from msg.conversations where org_id = ${org}`.then((r) => r[0] ?? null),
    (row) => row !== null,
    30,
  );
  expect(conversation, "the conversation is kept").not.toBeNull();
  const conv = conversation!.id;
  const firstTurn = await until(
    () =>
      sql<{ n: number }[]>`
        select count(*)::int as n from ops.jobs
        where kind = 'msg.turn' and key = ${conv}::text and state in ('queued', 'running')`.then((r) => r[0]?.n ?? 0),
    (n) => n === 0,
    120,
  );
  expect(firstTurn, "the worker ran the conversation's first turn").toBe(0);

  // The attendance shows it, new, with OneJur.
  await p.goto("/atendimento");
  await expect(p.getByRole("link", { name: /Mari/u }).first()).toBeVisible();
  await expect(p.locator("#conteudo")).toContainText("Com o OneJur");
  await checkScreen(p, "Atendimento com a conversa");

  // The triage of the area, begun as the turn writes it once the AI read the subject.
  const ask = [
    "Olá. Aqui é o assistente virtual do escritório.",
    "Para eu entender o seu caso de Família, qual destes é o mais perto do que você precisa?\n1. Divórcio consensual\n2. Pensão alimentícia\n3. Outro assunto\nResponda com o número.",
  ].join("\n\n");
  await sql`
    insert into msg.messages (org_id, conversation_id, number_id, direction, kind, body, state, author)
    values (${org}, ${conv}, ${number!.id}, 'out', 'text', ${ask}, 'sent', 'onejur')`;
  await sql`
    update msg.conversation_flow set waits_team_since = null, waits_reason = null,
      area_intake = ${sql.json({ area_id: area!.id, script_id: script!.id, type: null, answers: {}, asked: "tipo", tries: 0, nome: null, etapa: "perguntas" })}
    where conversation_id = ${conv}`;
  await sql`update msg.conversations set holder = 'onejur', held_by = null where id = ${conv}`;
  await sql`delete from ops.attention where org_id = ${org}`;

  const say = async (text: string, expected: string) => {
    await m.getByLabel("Mensagem", { exact: true }).fill(text);
    await press(m.getByRole("button", { name: "Enviar" }));
    const answered = await until(
      () =>
        sql<{ n: number }[]>`
          select count(*)::int as n from msg.messages
          where conversation_id = ${conv} and direction = 'out' and body like ${`%${expected}%`}`.then(
          (r) => r[0]?.n ?? 0,
        ),
      (n) => n >= 1,
      120,
    );
    expect(answered, `the worker's turn answers "${text}" with "${expected}"`).toBeGreaterThanOrEqual(1);
  };
  await say("1", "Mora em Goiás?");
  await say("1", "qual é o seu nome completo");
  await say("Maria da Silva Teste", "Os honorários são combinados");
  await say("1", "/c/");

  const [opened] = await sql<{ id: string; case_type: string; area_script_id: string; full_name: string }[]>`
    select k.id, k.case_type, k.area_script_id, p.full_name from cases.cases k
    join cases.parties x on x.case_id = k.id join core.people p on p.id = x.person_id where k.org_id = ${org}`;
  expect(opened?.case_type, "the case of the area opens with the kind chosen").toBe("Divórcio consensual");
  expect(opened?.area_script_id, "and the script's version").toBe(script!.id);
  expect(opened?.full_name, "for the name given").toBe("Maria da Silva Teste");

  // The client's phone: the case opened and its link, in the firm's name, never the platform's.
  await m.reload();
  await expect(m.getByText("O seu caso está aberto", { exact: false }).first()).toBeVisible();
  const said = (await m.locator("body").innerText()).replace(/Simulador do WhatsApp[^.]*\./u, "");
  expect(said, "the link went in the conversation").toMatch(/\/c\//u);
  expect(said, "never the platform's name").not.toMatch(/OneJur/u);
  expect(await fitsWidth(m), "the simulator fits the phone").toBe(true);
  await checkScreen(m, "o simulador com o caso aberto");

  // The firm's list and the case.
  await p.goto("/casos");
  await expect(p.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(p.locator("main")).toContainText("Maria da Silva Teste");
  await p.goto(`/casos/${opened!.id}`);
  await expect(p.getByRole("heading", { level: 1 })).toContainText("Maria da Silva Teste");
  await expect(p.locator("main")).toContainText("Família");
  await checkScreen(p, "o caso aberto pela conversa");
  expect(await fitsWidth(p), "the case fits its screen").toBe(true);
});
