// Journey 3, from the case to the petition (docs/PLANO.md 4.8; parity CA-001, CA-081, IA-032 to IA-039): a partner
// opens a case by hand; the list finds it by part of the CPF and the search never reaches the address; the case's
// lawsuit is planned and OneJur's first version of the petition kept as the worker keeps it (the development AI is the
// stand-in, which writes no petition: the version goes in as OneJur's, read by the rule @onejur/rules/peca as the
// worker reads it, citing a source the library lacks and leaving something to complete); the case's card says the
// version waits for her and what holds it; she writes her own version, which the rule reads again; she approves it;
// the worker on the server issues it, and the card opens the PDF. Every person is invented.
import { createHash } from "node:crypto";
import { readPiece } from "@onejur/rules/peca";
import { checkScreen, fitsWidth, trackers } from "./apoio/leitura.ts";
import { signIn, until } from "./apoio/inventados.ts";
import { expect, press, test } from "./apoio/teste.ts";

const FIRST = [
  "EXCELENTÍSSIMO(A) SENHOR(A) JUIZ(A) DE DIREITO DO [[JUIZO]]",
  "[[PARTES]], vem propor ação de reparação de danos em face de [[RE]], pelos fatos e fundamentos a seguir.",
  "DOS FATOS",
  "A parte autora foi cobrada duas vezes pela mesma conta de consumo e pediu a devolução, sem resposta. [COMPLETAR: o valor cobrado em dobro]",
  "DO DIREITO",
  "A cobrança indevida obriga a devolver em dobro o que foi pago, nos termos do art. 42 da Lei nº 8.078.",
  "Dá-se à causa o valor de [[VALOR_DA_CAUSA]].",
  "[[ADVOGADOS]]",
].join("\n\n");
const MINE = FIRST.replace(
  " [COMPLETAR: o valor cobrado em dobro]",
  " O valor cobrado em dobro foi de R$ 350,00.",
).replace(", nos termos do art. 42 da Lei nº 8.078.", ", como a parte autora pede.");

test("jornada 3: do caso à peça", async ({ inventados, abrir }) => {
  const { sql, tag } = inventados;
  const owner = await inventados.person("socia", "Helena Prado Exemplo");
  const org = await inventados.firm(owner, `Prado Antunes Advocacia ${tag}`);
  await sql`insert into core.firm_areas (org_id, law_area, name, source) values (${org}, 'consumidor', 'Consumidor', 'person')`;
  await sql`
    insert into core.bar_registrations (user_id, uf, number)
    values (${owner.id}, 'GO', ${String(10_000 + Math.floor(Math.random() * 80_000))})`;

  const context = await abrir();
  const p = await context.newPage();
  await signIn(p, owner, "/inicio");
  expect(await trackers(p), "no tracker in the logged area").toEqual([]);

  // The case, opened by hand (the exception: OneJur opens a case from the conversation).
  await p.goto("/casos/novo");
  await press(p.getByRole("button", { name: "Preencher à mão" }));
  const area = p.getByLabel("De que é o caso");
  if (await area.count()) await area.selectOption({ label: "Consumidor" });
  await p.getByLabel("Nome completo").fill("Joana Exemplo da Silva");
  await p.getByLabel("CPF").fill("52998224725");
  await p.getByLabel("WhatsApp").fill("62999990001");
  await press(p.getByRole("button", { name: "Abrir o caso" }));
  await p.waitForURL((url) => /^\/casos\/[0-9a-f-]{36}$/u.test(url.pathname));
  const caseId = new URL(p.url()).pathname.split("/")[2]!;
  await expect(p.getByRole("heading", { level: 1 })).toContainText("Caso 1");

  // The list finds it by part of the CPF, and what was searched never goes in the address.
  await p.goto("/casos");
  await expect(p.getByRole("heading", { level: 1 })).toBeVisible();
  await p.getByLabel("Buscar por nome, CPF, caso ou processo").fill("982.247");
  await press(p.getByRole("button", { name: "Buscar" }));
  await expect(p.locator("tbody tr")).toHaveCount(1);
  await expect(p.locator("tbody")).toContainText("Joana Exemplo da Silva");
  expect(p.url(), "the search is not in the address").not.toContain("982");
  await checkScreen(p, "a lista de casos");

  // The lawsuit planned and OneJur's first version, as the worker leaves them.
  const [party] = await sql<{ id: string; person_id: string }[]>`
    select id, person_id from cases.parties where case_id = ${caseId} and role = 'author'`;
  await sql`
    update core.people set nationality = 'Brasileira', postal_code = '75000000', street = 'Rua das Flores',
      address_number = '100', city = 'Anápolis', uf = 'GO'
    where id = ${party!.person_id}`;
  const [lawsuit] = await sql<{ id: string }[]>`
    insert into lawsuits.lawsuits (org_id, case_id, court, kind, comarca, origin, status, confirmed_at, opponent_name,
      opponent_doc)
    values (${org}, ${caseId}, 'TJGO', 'juizado', 'Anápolis', 'plan', 'planned', now(), 'Empresa Exemplo Ltda.',
      '11222333000181')
    returning id`;
  await sql`
    insert into lawsuits.claimants (lawsuit_id, org_id, party_id, reason, claim_cents)
    values (${lawsuit!.id}, ${org}, ${party!.id}, 'adult', 70000)`;
  await sql`insert into lawsuits.lawyers (lawsuit_id, org_id, user_id) values (${lawsuit!.id}, ${org}, ${owner.id})`;
  const [piece] = await sql<{ id: string }[]>`
    insert into lawsuits.pieces (org_id, case_id, lawsuit_id, status)
    values (${org}, ${caseId}, ${lawsuit!.id}, 'writing') returning id`;
  const keys = (
    await sql<{ key: string }[]>`select key from ref.legal_sources where retired_at is null and module_key is null`
  ).map((r) => r.key);
  const reading = readPiece(FIRST, new Set(keys));
  expect(reading.blockers, "OneJur's version is held by the gate").toEqual(
    expect.arrayContaining(["uncovered_citations", "to_complete"]),
  );
  await sql`
    select worker.piece_written(${piece!.id}::uuid, 'escritorio-jornada', ${FIRST},
      ${sql.json(["Confira o valor cobrado."])}::jsonb, ${sql.json(reading as never)}::jsonb,
      ${createHash("sha256").update(FIRST, "utf8").digest("hex")}, null, null)`;

  // The case: the version waits for her, saying what holds it.
  await p.goto(`/casos/${caseId}`);
  const pieces = p.locator("#pecas");
  await expect(p.getByRole("heading", { name: "Peças" })).toBeVisible();
  await expect(pieces).toContainText("A versão 1 espera um advogado ler e aprovar.");
  await expect(pieces).toContainText("Cita fontes que a biblioteca não tem.");
  await expect(pieces).toContainText("Tem trechos a completar.");
  await expect(pieces).toContainText("Confira o valor cobrado.");
  await expect(p.getByRole("button", { name: "Aprovar esta versão" })).toBeDisabled();
  await checkScreen(p, "o caso com a peça a revisar");

  // Her own version, read again by the rule, holds nothing; she approves it.
  await press(p.getByRole("button", { name: "Escrever a minha versão" }));
  await p.getByLabel("Texto da petição").fill(MINE);
  await press(p.getByRole("button", { name: "Guardar a minha versão" }));
  await expect(p.getByText("Versão guardada.", { exact: false })).toBeVisible();
  await p.reload();
  await expect(pieces).toContainText("A versão 2 espera");
  await expect(pieces).not.toContainText("Cita fontes que a biblioteca não tem.");
  await press(p.getByRole("button", { name: "Aprovar esta versão" }));
  await expect(p.getByText("Petição aprovada.", { exact: false })).toBeVisible();
  const [approved] = await sql<{ approved_version: number; approved_by: string }[]>`
    select approved_version, approved_by from lawsuits.pieces where id = ${piece!.id}`;
  expect(approved).toEqual({ approved_version: 2, approved_by: owner.id });

  // The worker on the server issues it; the card opens the PDF.
  const issued = await until(
    () =>
      sql<{ status: string; file_id: string | null; issue_missing: unknown }[]>`
        select status, file_id, issue_missing from lawsuits.pieces where id = ${piece!.id}`.then((rows) => rows[0]),
    (row) => row?.status === "issued" || (row?.issue_missing ?? null) !== null,
    180,
  );
  expect(issued?.status, "issued by the worker, its PDF kept").toBe("issued");
  await p.reload();
  const open = p.getByRole("link", { name: "Abrir a petição em PDF" });
  await expect(open).toBeVisible();
  const pdf = await p.request.get((await open.getAttribute("href")) ?? "");
  expect(pdf.ok()).toBe(true);
  expect(pdf.headers()["content-type"]).toContain("application/pdf");
  expect((await pdf.body()).subarray(0, 5).toString("latin1")).toBe("%PDF-");
  await checkScreen(p, "o caso com a peça emitida");
  expect(await fitsWidth(p), "the case fits its screen").toBe(true);
});
