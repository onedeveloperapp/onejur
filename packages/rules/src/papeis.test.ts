import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addressLine,
  cpfPrinted,
  dayInWords,
  paperFromModel,
  powerOfAttorney,
  type PowerOfAttorneyInput,
} from "@onejur/rules/papeis";

// Invented people and firm.
const INPUT: PowerOfAttorneyInput = {
  grantor: {
    name: "Maria da Silva Exemplo",
    cpf: "52998224725",
    nationality: "Brasileira",
    address: {
      street: "Rua das Flores",
      number: "100",
      complement: null,
      district: "Setor Exemplo",
      city: "Goiânia",
      uf: "GO",
      postalCode: "74000000",
    },
  },
  attorneys: [{ name: "Ana Souza Exemplo", registrations: [{ uf: "GO", number: "12345" }] }],
  firm: { name: "Souza Advogados Exemplo", society: null },
  day: "2026-12-11",
};

const text = (input: PowerOfAttorneyInput) => {
  const result = powerOfAttorney(input);
  assert.ok(result.ok);
  return result.blocks.map((b) => ("text" in b ? b.text : `[${b.name} | ${b.detail}]`)).join("\n");
};

test("the general power of attorney, filled with the record, in neutral words", () => {
  const written = text(INPUT);
  assert.match(written, /^PROCURAÇÃO\n/u);
  assert.match(
    written,
    /OUTORGANTE: Maria da Silva Exemplo, brasileira, CPF 529\.982\.247-25, com endereço em Rua das Flores, 100, Setor Exemplo, Goiânia\/GO, CEP 74000-000\./u,
  );
  assert.match(written, /OUTORGADO: Ana Souza Exemplo, OAB\/GO 12345, integrante de Souza Advogados Exemplo\./u);
  assert.match(written, /constitui como procuradora a pessoa outorgada acima/u);
  assert.match(written, /acompanhando-os\.\n/u, "no special clause when the case says nothing of the lawsuit");
  assert.match(written, /Goiânia\/GO, 11 de dezembro de 2026\./u);
  assert.match(written, /\[Maria da Silva Exemplo \| CPF 529\.982\.247-25\]$/u);
});

test("two signers, the society's registration, and the lawsuit when the case names it", () => {
  const written = text({
    ...INPUT,
    attorneys: [
      {
        name: "Ana Souza Exemplo",
        registrations: [
          { uf: "GO", number: "12345" },
          { uf: "DF", number: "777" },
        ],
      },
      { name: "Bruno Lima Exemplo", registrations: [{ uf: "SP", number: "98765" }] },
      { name: "Sem Registro", registrations: [] },
    ],
    firm: { name: "Souza Advogados Exemplo", society: { uf: "GO", number: "4321" } },
    subject: "cobrança indevida",
    opponent: "Empresa Exemplo S.A.",
  });
  assert.match(
    written,
    /OUTORGADOS: Ana Souza Exemplo, OAB\/GO 12345 e OAB\/DF 777 e Bruno Lima Exemplo, OAB\/SP 98765, integrantes de Souza Advogados Exemplo, sociedade inscrita na OAB\/GO sob o número 4321\./u,
  );
  assert.doesNotMatch(written, /Sem Registro/u);
  assert.match(written, /as pessoas outorgadas acima/u);
  assert.match(
    written,
    /em especial para propor e acompanhar a ação relativa a cobrança indevida, em face de Empresa Exemplo S\.A\./u,
  );
});

test("a paper with a fact missing never goes out: it says what is missing", () => {
  assert.deepEqual(powerOfAttorney({ ...INPUT, grantor: { ...INPUT.grantor, cpf: null, address: null } }), {
    ok: false,
    missing: ["grantor_cpf", "grantor_address"],
  });
  assert.deepEqual(powerOfAttorney({ ...INPUT, attorneys: [{ name: "Ana", registrations: [] }] }), {
    ok: false,
    missing: ["attorneys"],
  });
  const noCep = { ...INPUT.grantor.address!, postalCode: "" };
  assert.deepEqual(powerOfAttorney({ ...INPUT, grantor: { ...INPUT.grantor, address: noCep } }), {
    ok: false,
    missing: ["grantor_address"],
  });
});

test("the pieces: a CPF printed, a day in words, an address on one line", () => {
  assert.equal(cpfPrinted("529.982.247-25"), "529.982.247-25");
  assert.equal(cpfPrinted("123"), null);
  assert.equal(dayInWords("2027-03-01"), "1 de março de 2027");
  assert.throws(() => dayInWords("2027-13-01"));
  assert.equal(
    addressLine({
      street: "Rua A",
      number: null,
      complement: "casa 2",
      district: null,
      city: "Anápolis",
      uf: "GO",
      postalCode: "75000-000",
    }),
    "Rua A, casa 2, Anápolis/GO, CEP 75000-000",
  );
});

test("the firm's own model, its marks filled with the record, its words as the firm wrote them", () => {
  const model = [
    "PROCURAÇÃO",
    "OUTORGANTE: [[OUTORGANTE]].",
    "OUTORGADOS: [[OUTORGADOS]], do escritório [[ESCRITORIO]].",
    "Poderes da cláusula ad judicia et extra, conforme a tabela do escritório.",
    "[[LOCAL_DATA]]",
  ].join("\n\n");
  const filled = paperFromModel("Procuração", model, INPUT);
  assert.ok(filled.ok);
  if (!filled.ok) return;
  assert.deepEqual(filled.blocks[0], { kind: "title", text: "PROCURAÇÃO" });
  const words = filled.blocks.map((b) => ("text" in b ? b.text : "")).join("\n");
  assert.match(
    words,
    /OUTORGANTE: Maria da Silva Exemplo, brasileira, CPF 529\.982\.247-25, com endereço em Rua das Flores/u,
  );
  assert.match(words, /OUTORGADOS: Ana Souza Exemplo, OAB\/GO 12345, do escritório Souza Advogados Exemplo\./u);
  assert.match(words, /conforme a tabela do escritório\./u);
  assert.match(words, /Goiânia\/GO, 11 de dezembro de 2026$/u);
});

test("the firm's fee contract names the contracting party as a power of attorney names its grantor", () => {
  const model = [
    "CONTRATO DE HONORÁRIOS",
    "CONTRATANTE: [[CONTRATANTE]].",
    "CONTRATADO: [[ESCRITORIO]]. Honorários de 30% do que o cliente receber.",
  ].join("\n\n");
  const filled = paperFromModel("Contrato de honorários", model, INPUT);
  assert.ok(filled.ok);
  if (!filled.ok) return;
  const words = filled.blocks.map((b) => ("text" in b ? b.text : "")).join("\n");
  assert.match(words, /CONTRATANTE: Maria da Silva Exemplo, brasileira, CPF 529\.982\.247-25, com endereço em/u);
  assert.match(words, /Honorários de 30% do que o cliente receber\./u);
  const noCpf = paperFromModel("Contrato de honorários", model, { ...INPUT, grantor: { ...INPUT.grantor, cpf: null } });
  assert.deepEqual(noCpf, { ok: false, missing: ["grantor_cpf"] });
});

test("a mark the record cannot fill makes the paper wait, saying what is missing", () => {
  const filled = paperFromModel(
    "Procuração",
    "OUTORGANTE: [[NOME]], [[ESTADO_CIVIL]], [[PROFISSAO]], contra [[RE]], sobre [[OBJETO]].",
    INPUT,
  );
  assert.deepEqual(filled, {
    ok: false,
    missing: ["grantor_marital_status", "grantor_profession", "opponent", "subject"],
  });
  const known = paperFromModel("Procuração", "OUTORGANTE: [[NOME]], [[ESTADO_CIVIL]], contra [[RE]].", {
    ...INPUT,
    grantor: { ...INPUT.grantor, maritalStatus: "Solteira" },
    opponent: "Companhia Aérea Exemplo S.A.",
  });
  assert.ok(
    known.ok && known.blocks[0]?.kind === "paragraph" && /solteira, contra Companhia/u.test(known.blocks[0].text),
  );
});
