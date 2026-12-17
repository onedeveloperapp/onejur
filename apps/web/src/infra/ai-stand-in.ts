// What the AI stand-in answers (AI_FAKE_PROVIDER=1 outside production, for a firm whose simulators the operator keeps
// on): every task from its version's schema, the first value of each kind (sampleOf), save the reading of a person's
// identity or proof of address, which answers as a real reading does, with an invented person whose name says it is
// simulated. The schema's sample wrote "Resposta de teste." in every field: the name passed the form's checks and the
// CPF, the birth date, the nationality and the whole address did not, so "Abrir um caso à mão" on a firm with its
// simulators on filled only a name that was no name, marked "Lido pelo OneJur" (2026-12-17). Every key the version
// requires comes from its own schema, so a new version keeps its contract with the stand-in (lesson of 0294). The
// reading of a subject says nobody referred the person: the sample's words would have made every contact of such a firm
// a referral by "Resposta de teste." (MK-033). A pauta of the Conteúdo has slides, in the format a person asked for
// or else the sample's: a post or a story of one slide, a carousel of four (the gancho, two points, the chamada). The
// sample's pauta had none, so no piece of such a firm was ever written, and a format asked would have been refused
// (MK-082). The reading of the firm's fee contract reads it as the rule checks it: the sentence of each value the
// stand-in finds by its words (the entry, the installments, the success share), so a firm on its simulators sees its
// own contract's numbers fill the fees, never a sample the rule would drop whole (FI-042).
import { schemaName, sampleOf } from "@onejur/ai";
import type { FakeAnswer } from "@onejur/ai/fake";
import { countsIn, FEE_TERMS_TASK, moneyIn, percentsIn, plain } from "@onejur/rules/leitura-de-honorarios";
import { DOCUMENT_READING_TASK, READING_KIND_FOR_MODEL } from "@onejur/rules/reading";

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The invented person a simulated reading gives: a CPF the manuals use as an example, a name that says what it is. */
export const SIMULATED_PERSON = {
  name: "Maria Simulada de Souza",
  identity: {
    nome_completo: "Maria Simulada de Souza",
    cpf: "52998224725",
    data_nascimento: "1988-03-15",
    nacionalidade: "brasileira",
  },
  address: {
    cep: "01310100",
    logradouro: "Avenida Paulista",
    numero: "1000",
    complemento: "Apartamento 12",
    bairro: "Bela Vista",
    cidade: "São Paulo",
    uf: "SP",
  },
} as const;

const NOTE = "Leitura do simulador: os dados são de uma pessoa inventada.";
const READING_NAME = schemaName(DOCUMENT_READING_TASK);
const SUBJECT_NAME = schemaName("atendimento.assunto");
const PAUTA_NAME = schemaName("conteudo.pauta");
const FEES_NAME = schemaName(FEE_TERMS_TASK);
/** The line of a pauta's briefing that names the format a person asked for (marketing/work/conteudo.ts). */
const FORMAT_ASKED = /^Formato pedido pelo escritório: (post|carrossel|story)\.$/mu;

/** The same shape with every text empty and every list without items: what a reading writes for what is not there. */
function blank(value: unknown): unknown {
  if (typeof value === "string") return "";
  if (Array.isArray(value)) return [];
  if (isObject(value)) return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, blank(inner)]));
  return value;
}

/** Writes over `target` only the keys its schema has. */
function within(target: Json, values: Json): Json {
  return { ...target, ...Object.fromEntries(Object.entries(values).filter(([key]) => Object.hasOwn(target, key))) };
}

/** Which document the briefing says was sent, of those a simulated reading answers. */
function kindSaid(content: string): "identity" | "address_proof" | null {
  if (content.includes(READING_KIND_FOR_MODEL.identity)) return "identity";
  if (content.includes(READING_KIND_FOR_MODEL.address_proof)) return "address_proof";
  return null;
}

/** The sentences of a contract's text, each at most 300 characters, as the task copies its words. */
function sentences(text: string): string[] {
  return text
    .split(/(?<=[.;:])\s+|\n+/u)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length >= 6 && sentence.length <= 300);
}

/** A simulated reading of a fee contract: the first sentence that names each value and writes its number. */
function feesRead(answer: Json, text: string): Json {
  const all = sentences(text);
  const find = (about: RegExp, has: (sentence: string) => boolean) =>
    all.find((sentence) => about.test(plain(sentence)) && has(sentence)) ?? null;
  const values: Json = { e_contrato_de_honorarios: /honorario|advocaticio/u.test(plain(text)), observacoes: NOTE };
  const entry = find(/entrada|assinatura|inicial/u, (s) => moneyIn(s).length > 0);
  if (entry) Object.assign(values, { entrada_centavos: moneyIn(entry)[0], entrada_trecho: entry });
  const parts = find(/parcela/u, (s) => moneyIn(s).length > 0 && countsIn(s).length > 0);
  if (parts) {
    const count = countsIn(parts).find((n) => n > 0 && n <= 60) ?? 0;
    const cents = moneyIn(parts).at(-1) ?? 0;
    if (count > 0) Object.assign(values, { parcelas: count, parcela_centavos: cents, parcelas_trecho: parts });
  }
  const success = find(/exito|proveito/u, (s) => percentsIn(s).length > 0);
  if (success) Object.assign(values, { exito_percentual: percentsIn(success)[0], exito_trecho: success });
  const empty = Object.fromEntries(
    Object.entries(blank(answer) as Json).map(([key, value]) => [key, typeof value === "number" ? 0 : value]),
  );
  return within(empty, values);
}

export const standInAnswer: FakeAnswer = (output, messages) => {
  const sample = sampleOf(output.schema);
  if (output.name === FEES_NAME && isObject(sample)) {
    return feesRead(sample, messages.map((message) => message.content).join("\n"));
  }
  if (output.name === SUBJECT_NAME && isObject(sample) && Object.hasOwn(sample, "indicado_por")) {
    return { ...sample, indicado_por: "" };
  }
  if (output.name === PAUTA_NAME && isObject(sample) && Object.hasOwn(sample, "slides")) {
    const properties = isObject(output.schema) && isObject(output.schema.properties) ? output.schema.properties : {};
    const slide = sampleOf(isObject(properties.slides) ? properties.slides.items : null);
    const asked = FORMAT_ASKED.exec(messages.map((message) => message.content).join("\n"))?.[1];
    const format = asked ?? (typeof sample.formato === "string" ? sample.formato : "post");
    const roles = format === "carrossel" ? ["gancho", "ponto", "ponto", "chamada"] : ["gancho"];
    return { ...sample, formato: format, slides: isObject(slide) ? roles.map((role) => ({ ...slide, role })) : [] };
  }
  if (output.name !== READING_NAME || !isObject(sample)) return sample;
  const kind = kindSaid(messages.map((message) => message.content).join("\n"));
  if (!kind) return sample;
  const answer = blank(sample) as Json;
  const data = isObject(answer.dados_lidos) ? answer.dados_lidos : {};
  return within(answer, {
    confere_tipo: "sim",
    tipo_identificado: kind === "identity" ? "RG" : "Conta de luz",
    legivel: true,
    nome_no_documento: SIMULATED_PERSON.name,
    dados_lidos: within(data, kind === "identity" ? SIMULATED_PERSON.identity : SIMULATED_PERSON.address),
    observacoes: NOTE,
  });
};
