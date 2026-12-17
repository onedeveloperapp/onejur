// The lawsuit of a batch made into the MNI's filing (D53): the court's codes looked up by comarca and kind, the
// registration at the bar in the MNI's form, what the operator's table lacks kept apart from what the case lacks, and
// a filing that the MNI's own check passes. Invented people only.
import { describe, expect, it } from "vitest";
import type { ToSend } from "../robot/facts.ts";
import { mniFilingOf, mniOab, placeKey, type MniFile } from "./mni-filing.ts";

const PDF = new TextEncoder().encode("%PDF-1.4\n% ensaio\n%%EOF\n");
const NOW = new Date("2099-03-02T13:00:00.000Z");

const SENT: ToSend = {
  submission_id: "00000000-0000-4000-8000-000000000001",
  claim: 1,
  channel: "mni",
  batch_id: "00000000-0000-4000-8000-000000000002",
  learning: false,
  screen_system: null,
  org_id: "00000000-0000-4000-8000-000000000003",
  case_id: "00000000-0000-4000-8000-000000000004",
  incident: "delay",
  package_id: "00000000-0000-4000-8000-000000000005",
  kind: "juizado",
  court: "TJGO",
  court_state: "GO",
  system: "projudi",
  comarca: "Anápolis",
  unit: null,
  value_cents: 1_000_000,
  claimants: [
    {
      name: "Maria da Silva Teste",
      cpf: "123.456.789-09",
      birth_date: "1980-01-01",
      street: "Rua das Flores",
      number: "10",
      complement: null,
      district: "Centro",
      city: "Anápolis",
      state: "go",
      zip: "75000-000",
      email: null,
      phone: null,
      guardian: null,
    },
  ],
  defendant: { name: "Empresa Aérea de Ensaio S.A.", cnpj: "11.222.333/0001-81" },
  lawyers: [{ user_id: "u1", name: "Advogada de Ensaio", cpf: "529.982.247-25", oab: { uf: "GO", number: "12.345" } }],
  items: [
    {
      position: 1,
      name: "peticao.pdf",
      file_id: "f1",
      signed_file_id: null,
      document_kind: "petition",
      storage_path: "p1",
      signed_storage_path: null,
    },
    {
      position: 2,
      name: "procuracao.pdf",
      file_id: "f2",
      signed_file_id: null,
      document_kind: "power_of_attorney",
      storage_path: "p2",
      signed_storage_path: null,
    },
  ],
};

const FILES: MniFile[] = [
  { position: 2, pdf: PDF, signature: null },
  { position: 1, pdf: PDF, signature: null },
];

const CODES = {
  classes: { comum: 7, juizado: 436 },
  subjects: { delay: [4829], moral: [7779] },
  localities: { anapolis: { code: "10", ibge_city: "5201108" } },
  competences: { juizado: 3 },
  judging_bodies: { anapolis: { juizado: { code: "900", name: "1º Juizado Especial Cível de Anápolis" } } },
  document_types: { petition: "202", power_of_attorney: "99" },
};

describe("a registration at the bar in the MNI's form", () => {
  it("writes the state, seven digits and the letter", () => {
    expect(mniOab({ uf: "go", number: "12.345" })).toBe("GO0012345A");
    expect(mniOab({ uf: "GO", number: "012345-B" })).toBe("GO0012345B");
    expect(mniOab({ uf: "G", number: "12345" })).toBeNull();
    expect(mniOab({ uf: "GO", number: "123456789" })).toBeNull();
    expect(mniOab(null)).toBeNull();
  });
});

describe("a lawsuit of a batch as the MNI takes it", () => {
  it("keys a comarca with no accents and in lower case", () => {
    expect(placeKey("  Anápolis ")).toBe("anapolis");
    expect(placeKey("São  Luís de Montes Belos")).toBe("sao luis de montes belos");
  });

  it("says what the court's table lacks, the operator's, and sends nothing", () => {
    const made = mniFilingOf(SENT, { classes: { juizado: 436 } }, FILES, NOW);
    expect(made.ok).toBe(false);
    if (made.ok) return;
    expect(made.reason).toBe("mni_codes_missing");
    expect(made.problems.join(" | ")).toMatch(/assunto.*localidade.*órgão julgador.*petition.*power_of_attorney/su);
    expect(made.problems.join(" ")).not.toMatch(/Maria|123/u);
  });

  it("makes the filing the MNI's check passes, the petition first and the subjects main first", () => {
    const made = mniFilingOf(SENT, CODES, FILES, NOW);
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    const f = made.filing;
    expect(f.localityCode).toBe("10");
    expect(f.competence).toBe(3);
    expect(f.judgingBody).toEqual({ code: "900", name: "1º Juizado Especial Cível de Anápolis", ibgeCity: "5201108" });
    expect(f.classCode).toBe(436);
    expect(f.subjects).toEqual([
      { code: 4829, main: true },
      { code: 7779, main: false },
    ]);
    expect(f.value).toBe(10_000);
    expect(f.documents.map((d) => [d.id, d.typeCode])).toEqual([
      ["doc1", "202"],
      ["doc2", "99"],
    ]);
    expect(f.plaintiffs[0]).toMatchObject({
      document: "12345678909",
      address: { state: "GO", zip: "75000000" },
      lawyers: [{ oab: "GO0012345A", cpf: "52998224725" }],
    });
    expect(f.defendants[0]).toMatchObject({ kind: "juridica", document: "11222333000181" });
  });

  it("puts every defendant of the lawsuit in the polo passivo, in order, a person by the CPF (0153)", () => {
    const made = mniFilingOf(
      {
        ...SENT,
        defendants: [
          { name: "Empresa Aérea de Ensaio S.A.", cnpj: "11.222.333/0001-81" },
          { name: "Paulo de Ensaio", cnpj: null, cpf: "123.456.789-09", person: true },
        ],
      },
      CODES,
      FILES,
      NOW,
    );
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    expect(made.filing.defendants.map((one) => [one.kind, one.document])).toEqual([
      ["juridica", "11222333000181"],
      ["fisica", "12345678909"],
    ]);
  });

  it("keeps a case that lacks what the channel asks, its lawyer's, from going", () => {
    const made = mniFilingOf({ ...SENT, lawyers: [{ ...SENT.lawyers[0]!, oab: null }] }, CODES, FILES, NOW);
    expect(made).toMatchObject({ ok: false, reason: "mni_filing_invalid" });
  });
});
