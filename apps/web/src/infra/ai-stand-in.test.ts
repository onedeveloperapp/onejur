// The stand-in's answers against the versions the seed puts in force: a person's identity or proof of address, read by
// the rule the worker runs over a real answer, fills every field of the form with the invented person; any other task,
// and any other document said, is the schema's sample as before, but the reading of a subject, which names nobody who
// referred the person, and the reading of a fee contract, which reads its numbers; and no answer lacks a key its
// version requires.
import { missingRequired, sampleOf, schemaName, type ChatMessage, type StructuredOutput } from "@onejur/ai";
import { versionsFromSeedSql } from "@onejur/ai/eval-seeds";
import { contractBriefing, FEE_TERMS_TASK, readFeeTermsOutput } from "@onejur/rules/leitura-de-honorarios";
import { documentReadingOf, DOCUMENT_READING_TASK, readingBriefing, type Reading } from "@onejur/rules/reading";
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SIMULATED_PERSON, standInAnswer } from "./ai-stand-in.ts";

const SEEDS = new URL("../../../../packages/db/seeds/ai/", import.meta.url);
const versions = readdirSync(SEEDS)
  .filter((name) => /^versoes.*\.sql$/u.test(name))
  .flatMap((name) => versionsFromSeedSql(readFileSync(new URL(name, SEEDS), "utf8")))
  .filter((version) => version.isActive);
const reading = versions.find((version) => version.task === DOCUMENT_READING_TASK && version.moduleKey === null);
const config = { model: "fake", systemPrompt: "", maxTokens: 1000, effort: null };
const said = (content: string): ChatMessage[] => [{ role: "user", content }];
const TODAY = "2026-12-17";
const SUBJECT_TASK = "atendimento.assunto";
const PAUTA_TASK = "conteudo.pauta";

function answerTo(kind: Reading | string) {
  const schema = reading?.outputSchema ?? {};
  const output: StructuredOutput = { name: schemaName(DOCUMENT_READING_TASK), schema };
  const content = kind === "identity" || kind === "address_proof" ? readingBriefing(kind) : kind;
  return { schema, answer: standInAnswer(output, said(content), config) as Record<string, unknown> };
}

describe("the AI stand-in", () => {
  it("finds the reading's version in force in the seed", () => {
    expect(reading).toBeDefined();
  });

  it("reads an identity as the invented person, every field passing the form's checks", () => {
    const { schema, answer } = answerTo("identity");
    expect(missingRequired(schema, answer)).toEqual([]);
    const read = documentReadingOf(answer, TODAY);
    expect(read).toMatchObject({ matches: true, legible: true, nameOnDocument: SIMULATED_PERSON.name });
    expect(read.note).toMatch(/simulador/u);
    expect(read.person).toEqual({
      values: {
        full_name: "Maria Simulada de Souza",
        cpf: "52998224725",
        birth_date: "1988-03-15",
        nationality: "brasileira",
      },
      read: ["full_name", "cpf", "birth_date", "nationality"],
    });
  });

  it("reads a proof of address as the invented person's address, and nothing of the person", () => {
    const { schema, answer } = answerTo("address_proof");
    expect(missingRequired(schema, answer)).toEqual([]);
    expect(answer.trechos).toEqual([]);
    const read = documentReadingOf(answer, TODAY);
    expect(read.matches).toBe(true);
    expect(read.person).toEqual({
      values: {
        postal_code: "01310100",
        street: "Avenida Paulista",
        address_number: "1000",
        complement: "Apartamento 12",
        district: "Bela Vista",
        city: "São Paulo",
        uf: "SP",
      },
      read: ["postal_code", "street", "address_number", "complement", "district", "city", "uf"],
    });
  });

  it("answers another document said, and every other task, with the schema's sample", () => {
    const { schema, answer } = answerTo("Tipo de documento que foi dito: bilhete de avião.");
    expect(answer).toEqual(sampleOf(schema));
    for (const version of versions.filter(
      (one) => ![DOCUMENT_READING_TASK, SUBJECT_TASK, PAUTA_TASK, FEE_TERMS_TASK].includes(one.task),
    )) {
      const output = { name: schemaName(version.task), schema: version.outputSchema };
      expect(standInAnswer(output, said(readingBriefing("identity")), config), version.task).toEqual(
        sampleOf(version.outputSchema),
      );
    }
  });

  it("reads a subject as said by nobody referred, the rest the schema's sample (MK-033)", () => {
    const subject = versions.find((version) => version.task === SUBJECT_TASK && version.moduleKey === null);
    expect(subject?.outputSchema).toHaveProperty("properties.indicado_por");
    const schema = subject?.outputSchema ?? {};
    const answer = standInAnswer({ name: schemaName(SUBJECT_TASK), schema }, said("Oi"), config);
    expect(answer).toEqual({ ...(sampleOf(schema) as Record<string, unknown>), indicado_por: "" });
  });

  it("writes a pauta with slides, in the format a person asked for, the sample's otherwise (MK-082)", () => {
    const pauta = versions.find((version) => version.task === PAUTA_TASK && version.moduleKey === null);
    const schema = pauta?.outputSchema ?? {};
    const output = { name: schemaName(PAUTA_TASK), schema };
    const asked = (format: string) =>
      standInAnswer(output, said(`Rede: instagram.\nFormato pedido pelo escritório: ${format}.\n`), config) as {
        formato: string;
        slides: { role: string }[];
      };
    expect(asked("carrossel").formato).toBe("carrossel");
    expect(asked("carrossel").slides.map((slide) => slide.role)).toEqual(["gancho", "ponto", "ponto", "chamada"]);
    expect(asked("story").slides.map((slide) => slide.role)).toEqual(["gancho"]);
    expect(asked("post").formato).toBe("post");
    const plain = standInAnswer(output, said("Rede: instagram."), config) as { formato: string; slides: unknown[] };
    expect(plain.formato).toBe((sampleOf(schema) as { formato: string }).formato);
    expect(plain.slides).toHaveLength(1);
  });

  it("reads a fee contract's entry, installments and success share as the rule keeps them (FI-042)", () => {
    const fees = versions.find((version) => version.task === FEE_TERMS_TASK && version.moduleKey === null);
    const schema = fees?.outputSchema ?? {};
    const contract = [
      "CONTRATO DE HONORÁRIOS ADVOCATÍCIOS",
      "CONTRATANTE: [[NOME]], inscrito no CPF sob o nº [[CPF]].",
      "Cláusula 3ª. O CONTRATANTE pagará a entrada de R$ 1.200,00 na assinatura, e mais 4 (quatro) parcelas de R$ 300,00.",
      "Cláusula 4ª. Em caso de êxito, o escritório receberá 30% (trinta por cento) do proveito econômico.",
    ].join("\n\n");
    const answer = standInAnswer(
      { name: schemaName(FEE_TERMS_TASK), schema },
      said(contractBriefing("Contrato do escritório", contract)),
      config,
    ) as Record<string, unknown>;
    expect(missingRequired(schema, answer)).toEqual([]);
    const read = readFeeTermsOutput(answer, contract);
    expect(read.fees).toEqual({ entry_cents: 120000, installments: 4, installment_cents: 30000, success_percent: 30 });
    expect(read.dropped).toEqual([]);
  });

  it("lacks no key any version in force requires", () => {
    for (const version of versions) {
      const output = { name: schemaName(version.task), schema: version.outputSchema };
      for (const kind of ["identity", "address_proof"] as const) {
        const answer = standInAnswer(output, said(readingBriefing(kind)), config);
        expect(missingRequired(version.outputSchema, answer as Record<string, unknown>), version.task).toEqual([]);
      }
    }
  });
});
