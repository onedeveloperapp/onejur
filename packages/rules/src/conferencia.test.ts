import assert from "node:assert/strict";
import { test } from "node:test";
import { checkBriefing, checkOutcomeOf, DEFAULT_REFUSAL } from "./conferencia.ts";

const empty = {
  nome_completo: "",
  cpf: "",
  data_nascimento: "",
  nacionalidade: "",
  cep: "",
  logradouro: "",
  numero: "",
  complemento: "",
  bairro: "",
  cidade: "",
  uf: "",
  data_referencia: "",
};
const answer = (over: Record<string, unknown> = {}, data: Record<string, string> = {}) => ({
  decisao: "aceitar",
  motivo: "",
  tipo_identificado: "RG",
  legivel: true,
  nome_no_documento: "Maria da Silva Exemplo",
  confere_com_a_pessoa: "sim",
  dados_lidos: { ...empty, ...data },
  observacoes: "",
  trechos: [],
  ...over,
});
const today = "2026-12-11";
const identity = { kind: "identity" as const, today, addressMonths: 3 };
const address = { kind: "address_proof" as const, today, addressMonths: 3 };

test("the briefing says what was asked, whose it is and the area, never a word of a screen", () => {
  const text = checkBriefing({ kind: "identity", needName: null, personName: "Maria", area: "Consumidor" });
  assert.match(text, /^Documento dito: documento de identidade/u);
  assert.match(text, /Pessoa a quem pertence: Maria\./u);
  assert.match(text, /caso de Consumidor/u);
  const named = checkBriefing({ kind: "other", needName: "Laudo médico", personName: null, area: null });
  assert.match(named, /Laudo médico, o documento que o escritório pediu/u);
  assert.match(named, /não se aplica, é um documento do caso/u);
});

test("an answer with no decision is none", () => {
  assert.equal(checkOutcomeOf({ decisao: "talvez" }, identity), null);
  assert.equal(checkOutcomeOf(null, identity), null);
});

test("an identity accepted gives what it says of the person, never the name", () => {
  const out = checkOutcomeOf(
    answer({}, { nome_completo: "Maria da Silva Exemplo", cpf: "529.982.247-25", data_nascimento: "1980-05-02" }),
    identity,
  );
  assert.equal(out?.suggestion, "accept");
  assert.equal(out?.hold, null);
  assert.deepEqual(out?.read, { cpf: "52998224725", birth_date: "1980-05-02" });
});

test("an identity in another name waits for a person", () => {
  const out = checkOutcomeOf(answer({ confere_com_a_pessoa: "nao", nome_no_documento: "Outra Pessoa" }), identity);
  assert.equal(out?.suggestion, "accept");
  assert.equal(out?.hold, "identity_other_name");
});

test("a refusal keeps the model's reason, cleaned, or says the default", () => {
  const out = checkOutcomeOf(answer({ decisao: "recusar", motivo: "A foto ficou cortada — envie inteira!" }), identity);
  assert.equal(out?.suggestion, "refuse");
  assert.equal(out?.reason, "A foto ficou cortada, envie inteira.");
  assert.equal(checkOutcomeOf(answer({ decisao: "recusar", motivo: "" }), identity)?.reason, DEFAULT_REFUSAL);
});

test("a proof of address of the last months is accepted with its address", () => {
  const out = checkOutcomeOf(
    answer(
      { tipo_identificado: "conta de luz" },
      {
        data_referencia: "2026-10-20",
        cep: "74000-000",
        logradouro: "Rua das Flores",
        numero: "10",
        cidade: "Goiânia",
        uf: "GO",
      },
    ),
    address,
  );
  assert.equal(out?.suggestion, "accept");
  assert.equal(out?.hold, null);
  assert.equal(out?.read.city, "Goiânia");
  assert.equal(out?.read.postal_code, "74000000");
});

test("an old proof of address is refused by the rule, with the months said", () => {
  const out = checkOutcomeOf(answer({}, { data_referencia: "2026-08-10" }), address);
  assert.equal(out?.suggestion, "refuse");
  assert.match(out?.reason ?? "", /mais de 3 meses/u);
  const one = checkOutcomeOf(answer({}, { data_referencia: "2026-10-10" }), { ...address, addressMonths: 1 });
  assert.match(one?.reason ?? "", /mais de 1 mês atrás/u);
});

test("the edge of the months: the same day three months back still passes", () => {
  assert.equal(checkOutcomeOf(answer({}, { data_referencia: "2026-09-11" }), address)?.suggestion, "accept");
  assert.equal(checkOutcomeOf(answer({}, { data_referencia: "2026-09-10" }), address)?.suggestion, "refuse");
});

test("a proof of address with no day read, or of a day to come, waits for a person", () => {
  assert.equal(checkOutcomeOf(answer({}, {}), address)?.hold, "address_day_unread");
  assert.equal(checkOutcomeOf(answer({}, { data_referencia: "2027-01-05" }), address)?.hold, "address_day_unread");
});

test("a proof of address in another name waits for the firm", () => {
  const out = checkOutcomeOf(answer({ confere_com_a_pessoa: "nao" }, { data_referencia: "2026-11-30" }), address);
  assert.equal(out?.suggestion, "accept");
  assert.equal(out?.hold, "address_other_name");
});

test("a refused proof of address is never held", () => {
  const out = checkOutcomeOf(answer({ decisao: "recusar", motivo: "Ilegível." }, {}), address);
  assert.equal(out?.suggestion, "refuse");
  assert.equal(out?.hold, null);
});
