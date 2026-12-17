import { describe, expect, it } from "vitest";

import messages from "../messages.pt-BR.json" with { type: "json" };
import {
  filingFilesOf,
  filingGuideOf,
  type FilingSheetData,
  filingSheetOf,
  type GuideStep,
  lackOf,
  missingRows,
  type SheetRow,
  type SheetWords,
} from "./filing-sheet.ts";

// Invented people only: the CPFs every manual uses as an example, the CNPJ of the manuals, invented phones.
const ANSWER = {
  package_id: "p1",
  lawsuit_id: "l1",
  case_id: "c1",
  kind: "juizado",
  court: "TJSP",
  court_state: "SP",
  system: "eproc",
  screen: {
    key: "eproc-tjsp",
    name: "eproc do TJSP",
    host: "eproc1g.tjsp.jus.br",
    login_kind: "password_app",
    asks_contact: true,
  },
  comarca: "Campinas",
  unit: null,
  incident: null,
  value_cents: 400000,
  codes: { class: 436, subject: null, moral: 7779 },
  area_filing: null,
  claimants: [
    {
      party_id: "a1",
      name: "Marina Teste",
      cpf: "52998224725",
      birth_date: "1960-03-14",
      street: "Rua das Flores",
      number: "120",
      complement: "apto 31",
      district: "Centro",
      city: "Campinas",
      state: "SP",
      zip: "13010000",
      email: "marina@exemplo.com",
      phone: "5519987654321",
      free_justice: null,
      guardian: null,
    },
    {
      party_id: "a2",
      name: "Pedro Teste",
      cpf: "11144477735",
      birth_date: "2018-05-02",
      street: "Rua das Flores",
      number: "120",
      complement: null,
      district: "Centro",
      city: "Campinas",
      state: "SP",
      zip: "13010000",
      email: null,
      phone: null,
      free_justice: true,
      guardian: { name: "Marina Teste", cpf: "52998224725", email: "marina@exemplo.com", phone: "5519987654321" },
    },
  ],
  defendant: { name: "Empresa Teste S.A.", cnpj: "11222333000181", cpf: null, address: null },
  lawyers: [{ user_id: "u1", name: "Ana Advogada", oab: { uf: "SP", number: "123456" } }],
  files: [
    {
      position: 1,
      name: "01 Petição inicial.pdf",
      label: "Petição inicial",
      kind: "petition",
      bytes: 1000,
      signed: false,
    },
    {
      position: 2,
      name: "02 Procuração.pdf",
      label: "Procuração",
      kind: "power_of_attorney",
      bytes: 900,
      signed: false,
    },
  ],
};

const TODAY = "2026-11-23";

// A change of the answer, as the database could give it (a value it lacks is null).
const sheetOf = (change: Record<string, unknown> = {}): FilingSheetData => {
  const sheet = filingSheetOf({ ...ANSWER, ...change });
  if (!sheet) throw new Error("not a sheet");
  return sheet;
};

const stepOf = (steps: GuideStep[], id: string) => steps.find((step) => step.id === id);
const rowsOf = (step: GuideStep | undefined): SheetRow[] => step?.groups.flatMap((group) => group.rows) ?? [];
const rowOf = (steps: GuideStep[], id: string) =>
  steps.flatMap((step) => rowsOf(step)).find((row) => row.id === id) ?? null;

/** Every key of the catalog a guide names, from its titles, hints, labels, values and notes. */
function keysOf(steps: GuideStep[]): string[] {
  const words = (said: SheetRow["shown"] | SheetWords | null | undefined): string[] =>
    said && typeof said === "object" ? [said.key] : [];
  return steps.flatMap((step) => [
    step.title.key,
    step.hint.key,
    ...step.groups.flatMap((group) => [
      ...words(group.title),
      ...group.rows.flatMap((row) => [row.label.key, ...words(row.shown), ...words(row.note)]),
    ]),
  ]);
}

describe("the sheet of a package ready to file (TB-080)", () => {
  it("reads the database's answer, and nothing that is not one", () => {
    const sheet = sheetOf();
    expect(sheet.screen).toEqual({
      key: "eproc-tjsp",
      name: "eproc do TJSP",
      host: "eproc1g.tjsp.jus.br",
      loginKind: "password_app",
      asksContact: true,
    });
    expect(sheet.caseId).toBe("c1");
    expect(sheet.claimants.map((person) => person.partyId)).toEqual(["a1", "a2"]);
    expect(sheet.claimants[1]?.guardian?.name).toBe("Marina Teste");
    expect(sheet.valueCents).toBe(400000);
    expect(sheet.files.map((file) => file.position)).toEqual([1, 2]);
    expect(filingSheetOf(null)).toBeNull();
    expect(filingSheetOf({ ...ANSWER, kind: "outro" })).toBeNull();
    expect(filingSheetOf({ ...ANSWER, screen: null })?.screen).toBeNull();
    expect(filingSheetOf({ ...ANSWER, area_filing: { class: null, subject: null } })?.areaFiling).toBeNull();
  });

  it("guides the eproc of TJSP by its own steps, each value ready as its field takes it", () => {
    const steps = filingGuideOf(sheetOf(), { files: "court", today: TODAY });
    expect(steps.map((step) => step.id)).toEqual([
      "access",
      "info",
      "subjects",
      "claimants",
      "defendants",
      "documents",
      "finish",
      "receipt",
    ]);
    expect(steps[0]?.title).toEqual({ key: "sheet.step_access", values: { system: "eproc do TJSP" } });
    expect(steps[0]?.hint).toEqual({ key: "sheet.access_app", values: { host: "eproc1g.tjsp.jus.br" } });
    expect(rowOf(steps, "processo.classe")).toMatchObject({
      shown: { key: "sheet.coded", values: { name: "Procedimento do Juizado Especial Cível", code: 436 } },
      copy: "Procedimento do Juizado Especial Cível",
    });
    expect(rowOf(steps, "processo.rito")?.shown).toEqual({ key: "sheet.rite_juizado" });
    expect(rowOf(steps, "processo.valor")).toMatchObject({ shown: "R$ 4.000,00", copy: "4.000,00" });
    expect(rowOf(steps, "advogado.u1")).toMatchObject({ shown: "OAB/SP 123456", copy: "SP123456" });
    expect(rowOf(steps, "processo.assunto_principal")).toBeNull();
    expect(rowOf(steps, "processo.assunto_complementar")?.copy).toBe("7779");
    // A CPF and a phone as a person reads them, copied as the court's field takes them.
    expect(rowOf(steps, "autor.1.cpf")).toMatchObject({ shown: "529.982.247-25", copy: "52998224725" });
    expect(rowOf(steps, "autor.1.nascimento")?.shown).toBe("14/03/1960");
    expect(rowOf(steps, "autor.1.celular")).toMatchObject({ shown: "(19) 98765-4321", copy: "19987654321" });
    expect(rowOf(steps, "autor.1.cep")).toMatchObject({ shown: "13010-000", copy: "13010000" });
    expect(rowOf(steps, "reu.1.cnpj")).toMatchObject({ shown: "11.222.333/0001-81", copy: "11222333000181" });
    expect(rowOf(steps, "reu.1.nome")?.label).toEqual({ key: "sheet.defendant" });
    expect(stepOf(steps, "claimants")?.hint.key).toBe("sheet.eproc_claimants_contact");
    // The files go on the step of the documents, in their order.
    expect(rowsOf(stepOf(steps, "documents")).map((row) => row.id)).toEqual([
      "processo.prioridade",
      "arquivo.1",
      "arquivo.2",
    ]);
  });

  it("gives a represented minor the contact of who answers for them, and says whose it is", () => {
    const steps = filingGuideOf(sheetOf(), { files: "court", today: TODAY });
    const minor = stepOf(steps, "claimants")?.groups[1];
    expect(minor?.title).toEqual({ key: "sheet.claimant_minor", values: { position: 2, name: "Pedro Teste" } });
    expect(rowOf(steps, "autor.2.representante.nome")?.shown).toBe("Marina Teste");
    expect(rowOf(steps, "autor.2.email")).toMatchObject({
      shown: "marina@exemplo.com",
      note: { key: "sheet.from_guardian" },
    });
    expect(rowOf(steps, "autor.2.justica_gratuita")?.shown).toEqual({ key: "sheet.requested" });
    // The adult claimant of 66 years has the priority of the elderly.
    expect(rowOf(steps, "processo.prioridade")).toMatchObject({
      shown: { key: "sheet.priority_elderly" },
      note: { values: { names: "Marina Teste" } },
    });
    const older = filingGuideOf(sheetOf({ claimants: [{ ...ANSWER.claimants[0], birth_date: "1940-01-01" }] }), {
      files: "court",
      today: TODAY,
    });
    expect(rowOf(older, "processo.prioridade")?.shown).toEqual({ key: "sheet.priority_elderly_80" });
  });

  it("says missing what the screen asks and the case does not have, never filling it in", () => {
    const people = ANSWER.claimants.map((person, index) =>
      index === 0 ? { ...person, email: null, phone: null } : { ...person, guardian: null },
    );
    const steps = filingGuideOf(sheetOf({ claimants: people }), { files: "court", today: TODAY });
    expect(rowOf(steps, "autor.1.email")).toMatchObject({
      shown: null,
      copy: null,
      missing: { field: "email", whose: "Marina Teste" },
    });
    expect(missingRows(steps)).toEqual([
      { field: "email", whose: "Marina Teste" },
      { field: "mobile", whose: "Marina Teste" },
      { field: "email", whose: "Pedro Teste" },
      { field: "mobile", whose: "Pedro Teste" },
    ]);
    expect(lackOf(stepOf(steps, "claimants")!)).toBe("both");
    expect(lackOf(stepOf(steps, "access")!)).toBeNull();
    // A screen that does not ask the contact leaves it out when the case has none.
    const plain = filingGuideOf(sheetOf({ claimants: people, screen: null }), { files: "court", today: TODAY });
    expect(rowOf(plain, "autor.1.email")).toBeNull();
    expect(missingRows(plain)).toEqual([]);
  });

  it("names TJRJ's own screens, and a lawsuit with no value as the judge's to define", () => {
    const steps = filingGuideOf(sheetOf({ court: "TJRJ", value_cents: null }), { files: "court", today: TODAY });
    expect(stepOf(steps, "info")?.hint.key).toBe("sheet.eproc_info_tjrj");
    expect(stepOf(steps, "documents")?.hint.key).toBe("sheet.eproc_documents_tjrj");
    expect(rowOf(steps, "processo.valor")).toMatchObject({ shown: { key: "sheet.value_none" }, copy: null });
  });

  it("files under the class and the subject a lawyer confirmed, against a person by the CPF", () => {
    const steps = filingGuideOf(
      sheetOf({
        area_filing: { class: "Procedimento Comum Cível", subject: "Rescisão do contrato" },
        defendant: { name: "Paulo Teste", cnpj: null, cpf: "12345678909", address: null },
      }),
      { files: "court", today: TODAY },
    );
    expect(rowOf(steps, "processo.area")).toBeNull();
    expect(rowOf(steps, "processo.classe")).toMatchObject({ shown: "Procedimento Comum Cível" });
    expect(rowOf(steps, "processo.assunto_principal")?.shown).toBe("Rescisão do contrato");
    expect(rowOf(steps, "processo.assunto_complementar")).toBeNull();
    expect(rowOf(steps, "reu.1.cpf")).toMatchObject({ shown: "123.456.789-09", copy: "12345678909" });
    expect(rowOf(steps, "reu.1.nome")?.label).toEqual({ key: "sheet.name" });
  });

  it("gives each defendant of a lawsuit its own group, named by its order (0153)", () => {
    const steps = filingGuideOf(
      sheetOf({
        defendants: [
          { name: "Empresa Teste S.A.", cnpj: "11222333000181", cpf: null, address: null },
          { name: "Paulo Teste", cnpj: null, cpf: "12345678909", address: null },
          { name: null, cnpj: null, cpf: null, address: null },
        ],
      }),
      { files: "court", today: TODAY },
    );
    const groups = stepOf(steps, "defendants")?.groups ?? [];
    expect(groups.map((group) => group.id)).toEqual(["reu.1", "reu.2"]);
    expect(groups[0]?.title).toEqual({ key: "sheet.defendant_n", values: { position: 1, name: "Empresa Teste S.A." } });
    expect(groups[1]?.title).toEqual({ key: "sheet.defendant_n", values: { position: 2, name: "Paulo Teste" } });
    expect(rowOf(steps, "reu.1.cnpj")?.copy).toBe("11222333000181");
    expect(rowOf(steps, "reu.2.cpf")).toMatchObject({ shown: "123.456.789-09", copy: "12345678909" });
    // One defendant keeps its group with no title, as before.
    const one = filingGuideOf(sheetOf(), { files: "court", today: TODAY });
    expect(stepOf(one, "defendants")?.groups.map((group) => group.title)).toEqual([null]);
  });

  it("guides the PJe by its steps, and a system no manual gave by what every filing asks", () => {
    const pje = filingGuideOf(sheetOf({ system: "pje", screen: null }), { files: "court", today: TODAY });
    expect(pje.map((step) => step.id)).toEqual([
      "access",
      "info",
      "subjects",
      "parties",
      "features",
      "documents",
      "finish",
      "receipt",
    ]);
    expect(pje[0]?.hint).toEqual({ key: "sheet.access_pje" });
    expect(rowsOf(stepOf(pje, "features")).map((row) => row.id)).toEqual(["processo.valor", "processo.prioridade"]);
    expect(stepOf(pje, "documents")?.hint).toEqual({ key: "sheet.files_pje" });
    // Files signed already by OneJur: the words of the files and of the signature follow.
    const signedFiles = ANSWER.files.map((file) => ({ ...file, signed: true }));
    const signed = sheetOf({ court: "TJGO", system: "projudi", screen: null, files: signedFiles });
    expect(filingFilesOf(signed)).toBe("signed");
    expect(filingFilesOf(sheetOf())).toBe("court");
    const projudi = filingGuideOf(signed, { files: filingFilesOf(signed), today: TODAY });
    expect(projudi.map((step) => step.id)).toEqual(["access", "info", "parties", "documents", "finish", "receipt"]);
    expect(projudi[0]?.hint).toEqual({ key: "sheet.access_projudi" });
    expect(stepOf(projudi, "documents")?.hint).toEqual({ key: "sheet.files_signed" });
    expect(stepOf(projudi, "finish")?.hint).toEqual({ key: "sheet.sign_signed" });
    const esaj = filingGuideOf(sheetOf({ system: "esaj", screen: null }), { files: "court", today: TODAY });
    expect(esaj[0]?.hint).toEqual({ key: "sheet.access_plain" });
    expect(stepOf(esaj, "finish")?.hint).toEqual({ key: "sheet.sign_plain" });
  });

  it("has every word it uses in the courts' catalog", () => {
    const guides = [
      filingGuideOf(sheetOf(), { files: "court", today: TODAY }),
      filingGuideOf(sheetOf({ court: "TJRJ", value_cents: null, screen: null }), { files: "court", today: TODAY }),
      filingGuideOf(sheetOf({ system: "pje", kind: "comum" }), { files: "court", today: TODAY }),
      filingGuideOf(sheetOf({ system: "projudi", screen: null }), { files: "signed", today: TODAY }),
    ];
    const catalog = messages as Record<string, string>;
    for (const key of guides.flatMap(keysOf)) expect(catalog[key], key).toBeTruthy();
  });
});
