// Journey 4, from the filing package to filing in the test court (docs/PLANO.md 4.8; parity TB-072 to TB-089,
// TB-105): a test firm's planned lawsuit has its package built and nothing holds it (as the worker and the rule leave
// it); the partner opens /protocolo, sees the system's numbers and her ready package, and files it as a batch; the test
// court's page, by the link the operator makes, receives it and gives a number of 2099; the case goes to court and the
// client's notice is owed; the court distributes it and marks a hearing, each a publication the worker on the server
// reads; the case's card shows the number and the publications. Every person is invented.
import crypto from "node:crypto";
import { checkScreen, fitsWidth } from "./apoio/leitura.ts";
import { signIn, until } from "./apoio/inventados.ts";
import { expect, press, test } from "./apoio/teste.ts";

const cnjShown = (cnj: string) =>
  `${cnj.slice(0, 7)}-${cnj.slice(7, 9)}.${cnj.slice(9, 13)}.${cnj.slice(13, 14)}.${cnj.slice(14, 16)}.${cnj.slice(16)}`;

test("jornada 4: do pacote ao protocolo no tribunal de teste", async ({ inventados, abrir }) => {
  const { sql, tag } = inventados;
  const owner = await inventados.person("socia", "Helena Prado Exemplo");
  const org = await inventados.firm(owner, `Prado Antunes Advocacia ${tag}`, { test: true });
  const [area] = await sql<{ id: string }[]>`
    insert into core.firm_areas (org_id, name, source) values (${org}, 'Consumidor', 'person') returning id`;
  const [opened] = await sql<{ id: string }[]>`
    insert into cases.cases (org_id, number, area_id, origin, responsible_id, opened_by, is_test)
    values (${org}, 1, ${area!.id}, 'hand', ${owner.id}, ${owner.id}, true) returning id`;
  const caseId = opened!.id;
  const [who] = await sql<{ id: string }[]>`
    insert into core.people (org_id, full_name, cpf, phone)
    values (${org}, 'Joana Exemplo da Silva', '12345678909', '62999990001') returning id`;
  const [party] = await sql<{ id: string }[]>`
    insert into cases.parties (case_id, org_id, person_id, role) values (${caseId}, ${org}, ${who!.id}, 'author')
    returning id`;
  const [lawsuit] = await sql<{ id: string }[]>`
    insert into lawsuits.lawsuits (org_id, case_id, court, kind, comarca, origin, status, confirmed_at, opponent_name)
    values (${org}, ${caseId}, 'TJGO', 'juizado', 'Anápolis', 'plan', 'planned', now(), 'Empresa Exemplo Ltda.')
    returning id`;
  await sql`
    insert into lawsuits.claimants (lawsuit_id, org_id, party_id, reason)
    values (${lawsuit!.id}, ${org}, ${party!.id}, 'adult')`;
  await sql`insert into lawsuits.lawyers (lawsuit_id, org_id, user_id) values (${lawsuit!.id}, ${org}, ${owner.id})`;
  // The package as the worker leaves it built and the rule leaves it ready.
  await sql`
    insert into filing.packages (org_id, lawsuit_id, case_id, system, status, built_for, hold_rule, built_at)
    values (${org}, ${lawsuit!.id}, ${caseId}, 'projudi', 'built', 'jornada', 'protocolo-segura-v1', now())`;
  // The test court's link, as the operator makes it for a test firm.
  const token = crypto.randomBytes(24).toString("base64url");
  await sql`
    insert into core.access_links (org_id, purpose, token_hash, subject_type, subject_id)
    values (${org}, 'test_court', sha256(convert_to(${token}, 'UTF8')), 'firm', ${org}::text)`;

  // The partner files the ready package as a batch.
  const context = await abrir();
  const p = await context.newPage();
  await signIn(p, owner, "/protocolo");
  await expect(p.getByRole("heading", { name: "Protocolo", level: 1 })).toBeVisible();
  const main = p.locator("main");
  await expect(main).toContainText("todo protocolo vai ao tribunal de teste");
  await expect(main).toContainText("Projudi do TJGO");
  await expect(main).toContainText(/Prontos\s*1/u);
  await expect(main).toContainText("Caso 1 · Joana Exemplo da Silva");
  await checkScreen(p, "/protocolo com o pacote pronto");
  await press(p.getByRole("button", { name: "Protocolar 1" }));
  // "Lote aprovado" is said beside the button, which the refresh removes with the package's line (the same defect as
  // the test court's): the batch is read in the database, and the page's list of batches says where it stands.
  const batches = await until(
    () =>
      sql<{ n: number }[]>`select count(*)::int as n from filing.batches where org_id = ${org}`.then(
        (r) => r[0]?.n ?? 0,
      ),
    (n) => n === 1,
    30,
  );
  expect(batches, "the batch approved").toBe(1);
  await p.reload();
  await expect(main).toContainText("Esperando o tribunal");

  // The test court receives it and gives the number.
  const court = await abrir();
  const c = await court.newPage();
  await c.goto(`/t/${token}`);
  await expect(c.getByRole("heading", { name: "Tribunal de teste", level: 1 })).toBeVisible();
  await expect(c.locator("main")).toContainText("Protocolos esperando o tribunal");
  await checkScreen(c, "o tribunal de teste");
  await press(c.getByRole("button", { name: "Receber e dar o número" }));
  // What came of it is said beside the button, which the page's refresh removes with the line it stood on (a defect
  // the report names): the journey reads the court's list instead.
  await expect(c.getByText("Nenhum protocolo esperando.", { exact: false })).toBeVisible();
  const [filed] = await sql<{ status: string; cnj: string | null; stage: string }[]>`
    select status, cnj, (select stage from cases.cases where id = ${caseId}) as stage
    from lawsuits.lawsuits where id = ${lawsuit!.id}`;
  expect(filed?.status, "the lawsuit is filed").toBe("filed");
  expect(filed?.cnj?.slice(9, 13), "with a number of 2099").toBe("2099");
  expect(filed?.stage, "the case goes to court").toBe("filed");
  await expect(c.locator("main")).toContainText(cnjShown(filed!.cnj!));
  const told = await until(
    () =>
      sql<{ n: string }[]>`
        select (select count(*) from ops.outbound_notices where kind = 'notice.filed' and subject_id = ${caseId}::text)
             + (select count(*) from private.notice_candidates(${caseId}) where kind = 'notice.filed') as n`.then(
        (rows) => Number(rows[0]?.n ?? 0),
      ),
    (n) => n > 0,
    90,
  );
  expect(told, "the client's notice of the filing is owed or sent").toBeGreaterThan(0);

  // The court distributes it and marks a hearing; the worker reads each publication. What each step did is said
  // beside its button, which the refresh removes too: the court's own record and its line "Feito" say it.
  const done = () =>
    sql<{ done: string[] }[]>`select done from test.court_lawsuits where lawsuit_id = ${lawsuit!.id}`.then(
      (rows) => rows[0]?.done ?? [],
    );
  for (const [label, step] of [
    ["Distribuir", "distribuicao"],
    ["Marcar audiência daqui a 10 minutos", "audiencia"],
  ] as const) {
    await c.reload();
    await press(c.getByRole("button", { name: label }));
    expect(await until(done, (steps) => steps.includes(step), 30), `the court's step ${step}`).toContain(step);
  }
  await c.reload();
  await expect(c.locator("main")).toContainText("Feito: Distribuir, Marcar audiência daqui a 10 minutos");
  const read = await until(
    () =>
      sql<{ n: number }[]>`
        select count(*)::int as n from lawsuits.publications where lawsuit_id = ${lawsuit!.id} and read_status = 'read'`.then(
        (rows) => rows[0]?.n ?? 0,
      ),
    (n) => n >= 2,
    180,
  );
  expect(read, "the worker read the court's publications").toBeGreaterThanOrEqual(2);

  // The case's cards: at the court with its number and the day filed, and the court's publications read.
  await p.goto(`/casos/${caseId}`);
  const card = (name: string) => p.locator("section", { has: p.getByRole("heading", { name, exact: true }) });
  await expect(card("No tribunal")).toContainText(`Protocolado em`);
  await expect(card("No tribunal")).toContainText(cnjShown(filed!.cnj!));
  await expect(card("Publicações")).toContainText("Processo distribuído por sorteio");
  await expect(card("Publicações")).toContainText("Designo audiência de conciliação");
  await checkScreen(p, "o caso no tribunal");
  expect(await fitsWidth(p), "the case fits its screen").toBe(true);
  await p.goto("/protocolo");
  await expect(p.getByRole("heading", { name: "Protocolo", level: 1 })).toBeVisible();
  expect(await fitsWidth(p), "/protocolo fits its screen").toBe(true);
});
