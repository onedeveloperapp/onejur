// The evaluation sets themselves (packages/ai/evals): each with the shape the runner reads and a version of its task
// in the database's seeds; each case's reference passing the version's schema and every check of its case through
// the executor, with the stand-in, so a set checks itself; only invented people and lawsuits in them; and every task
// of the platform either with a set or named below with the reason it has none.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { chooseVersion, pricesFromSeedSql, versionsFromSeedSql } from "./eval-seeds.ts";
import { type EvalSet, runEvaluation, setProblems } from "./eval.ts";
import { FakeChatProvider } from "./fake.ts";

const EVALS = new URL("../evals/", import.meta.url);
const SEEDS = new URL("../../db/seeds/ai/", import.meta.url);
const SETTINGS = new URL("../../db/seeds/ref/settings.sql", import.meta.url);

/**
 * The tasks with no set, and why: a set is written when the code that calls the task is (docs/PLANO.md 7.6: each
 * phase for its own tasks), and a task of the passenger module's text only waits for the module (F13).
 */
const NOT_CALLED = "nenhum código do app chama a tarefa ainda: o conjunto vem com a fase que a chamar";
const MODULE_ONLY = "só tem o texto do módulo passageiro, que chega com o módulo (F13)";
const WITHOUT_SET: Record<string, string> = {
  "atendimento.arquivo.tipo": NOT_CALLED,
  "atendimento.duvida": MODULE_ONLY,
  "atendimento.entrada": MODULE_ONLY,
  "atendimento.entrevista.resposta": MODULE_ONLY,
  "atendimento.funil": NOT_CALLED,
  "atendimento.retomada": NOT_CALLED,
  "audiencia.resultado": NOT_CALLED,
  "caso.custo.leitura": "a leitura existe em @onejur/rules/reading, mas nenhuma tela a pede ainda",
  "caso.protocolo.leitura": "a leitura existe em @onejur/rules/reading, mas nenhuma tela a pede ainda",
  "caso.relato.transcricao":
    "a versão em vigor é do Gemini (D26 aberta) e lê áudio, que o provedor da Anthropic não lê",
  "consulta.tela": NOT_CALLED,
  "conteudo.leitura_oab": NOT_CALLED,
  "conteudo.pauta": NOT_CALLED,
  "conteudo.temas": NOT_CALLED,
  "equipe.admissao.leitura": NOT_CALLED,
  "equipe.folha.leitura": NOT_CALLED,
  "financeiro.documento.leitura": NOT_CALLED,
  "financeiro.extrato.categorizacao": NOT_CALLED,
  "financeiro.extrato.pdf": NOT_CALLED,
  "financeiro.honorarios.leitura": NOT_CALLED,
  "financeiro.nota.leitura": NOT_CALLED,
  "marketing.canal_custo": NOT_CALLED,
  "parceiro.documento.leitura": MODULE_ONLY,
  "site.artigo": NOT_CALLED,
  "site.pagina": NOT_CALLED,
  "site.pautas": NOT_CALLED,
  "site.secao": NOT_CALLED,
  "tarefas.pop.leitura": NOT_CALLED,
  "vaga.curriculo.leitura": NOT_CALLED,
};

const files = readdirSync(EVALS)
  .filter((name) => name.endsWith(".json"))
  .sort();
const sets = files.map((name) => ({
  file: name,
  set: JSON.parse(readFileSync(new URL(name, EVALS), "utf8")) as EvalSet,
}));
const versions = readdirSync(SEEDS)
  .filter((name) => /^versoes.*\.sql$/u.test(name))
  .flatMap((name) => versionsFromSeedSql(readFileSync(new URL(name, SEEDS), "utf8")));

/** The keys of ai.tasks, as the seed writes them. */
function seededTasks(): string[] {
  const sql = readFileSync(new URL("tarefas.sql", SEEDS), "utf8");
  const start = sql.indexOf("insert into ai.tasks");
  const block = sql.slice(start, sql.indexOf("on conflict", start));
  return [...block.matchAll(/^\s+\('([a-z_.]+)',/gmu)].map((match) => match[1]!);
}

const ALLOWED_CPFS = new Set(["12345678909", "52998224725", "11144477735"]);
const ALLOWED_CNPJS = new Set(["11222333000181"]);

function validCpf(digits: string): boolean {
  if (!/^\d{11}$/u.test(digits) || /^(\d)\1{10}$/u.test(digits)) return false;
  const check = (length: number) => {
    let sum = 0;
    for (let i = 0; i < length; i += 1) sum += Number(digits[i]) * (length + 1 - i);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return check(9) === Number(digits[9]) && check(10) === Number(digits[10]);
}

function validCnpj(digits: string): boolean {
  if (!/^\d{14}$/u.test(digits) || /^(\d)\1{13}$/u.test(digits)) return false;
  const check = (length: number) => {
    const weights = length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const sum = weights.reduce((total, weight, i) => total + weight * Number(digits[i]), 0);
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  return check(12) === Number(digits[12]) && check(13) === Number(digits[13]);
}

/** The CNJ's own check: NNNNNNN DD AAAA J TR OOOO, the two digits making the whole number 1 modulo 97. */
function validCnj(digits: string): boolean {
  if (!/^\d{20}$/u.test(digits)) return false;
  const rearranged = `${digits.slice(0, 7)}${digits.slice(9)}${digits.slice(7, 9)}`;
  return BigInt(rearranged) % 97n === 1n;
}

function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap((item) => strings(item));
  if (value && typeof value === "object") return Object.values(value).flatMap((item) => strings(item));
  return [];
}

/** What in a text is not invented: a CPF, a CNPJ or a lawsuit number of a real person, or a real e-mail. */
function realLooking(text: string): string[] {
  const found: string[] = [];
  for (const m of text.matchAll(/(?<!\d)\d{3}\.\d{3}\.\d{3}-\d{2}(?!\d)/gu)) {
    if (!ALLOWED_CPFS.has(m[0].replace(/\D/gu, ""))) found.push(`CPF ${m[0]}`);
  }
  for (const m of text.matchAll(/(?<![\d.])\d{11}(?!\d)/gu)) {
    if (validCpf(m[0]) && !ALLOWED_CPFS.has(m[0])) found.push(`CPF ${m[0]}`);
  }
  for (const m of text.matchAll(/(?<!\d)\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}(?!\d)/gu)) {
    if (!ALLOWED_CNPJS.has(m[0].replace(/\D/gu, ""))) found.push(`CNPJ ${m[0]}`);
  }
  for (const m of text.matchAll(/(?<![\d.])\d{14}(?!\d)/gu)) {
    if (validCnpj(m[0]) && !ALLOWED_CNPJS.has(m[0])) found.push(`CNPJ ${m[0]}`);
  }
  for (const m of text.matchAll(/(?<!\d)\d{7}-?\d{2}\.?\d{4}\.?\d\.?\d{2}\.?\d{4}(?!\d)/gu)) {
    const digits = m[0].replace(/\D/gu, "");
    if (digits.slice(9, 13) !== "2099") found.push(`processo de outro ano ${m[0]}`);
    else if (!validCnj(digits)) found.push(`processo com dígitos errados ${m[0]}`);
  }
  for (const m of text.matchAll(/[\w.+-]+@((?:[\w-]+\.)+[\w-]+)/gu)) {
    if (!/\.(example|test|invalid)$/u.test(m[1]!)) found.push(`e-mail ${m[0]}`);
  }
  return found;
}

describe("the evaluation sets", () => {
  it("are read by the runner: one file per task, named after it, in its shape", () => {
    assert.ok(sets.length > 0);
    for (const { file, set } of sets) {
      assert.deepEqual(setProblems(set, file), [], file);
      assert.equal(`${set.task}.json`, file);
    }
  });

  it("each has a version of its task's general text in the seeds, on the Anthropic provider", () => {
    for (const { set } of sets) {
      const version = chooseVersion(versions, set.task, "latest");
      assert.ok(version, `${set.task}: no general version in packages/db/seeds/ai`);
      assert.equal(version.provider, "anthropic", set.task);
    }
  });

  it("every task of the platform has a set, or is named with the reason it has none", () => {
    const tasks = seededTasks();
    assert.ok(tasks.length > 40);
    const withSet = new Set(sets.map(({ set }) => set.task));
    for (const task of tasks) {
      assert.ok(withSet.has(task) || task in WITHOUT_SET, `${task}: no set and no reason in WITHOUT_SET`);
      assert.ok(!(withSet.has(task) && task in WITHOUT_SET), `${task}: has a set, leave it out of WITHOUT_SET`);
    }
    for (const task of [...withSet, ...Object.keys(WITHOUT_SET)]) assert.ok(tasks.includes(task), `${task}: no task`);
  });

  it("hold only invented people and lawsuits: the manuals' CPFs, the example CNPJ, numbers of 2099, example e-mails", () => {
    for (const { file, set } of sets) {
      const found = strings(set).flatMap((text) => realLooking(text));
      assert.deepEqual(found, [], file);
    }
  });

  it("the rule refuses what is not invented", () => {
    assert.deepEqual(realLooking("CPF 529.982.247-25, 52998224725, ***.456.789-**"), []);
    assert.deepEqual(realLooking("CPF 123.456.789-00"), ["CPF 123.456.789-00"]);
    assert.deepEqual(realLooking("telefone 62999990001"), []);
    assert.deepEqual(realLooking("CNPJ 11.222.333/0001-81"), []);
    assert.equal(realLooking("CNPJ 12.345.678/0001-00").length, 1);
    assert.deepEqual(realLooking("Processo 0001001-70.2099.8.09.0051"), []);
    assert.deepEqual(realLooking("Processo 0001001-71.2099.8.09.0051"), [
      "processo com dígitos errados 0001001-71.2099.8.09.0051",
    ]);
    assert.deepEqual(realLooking("Processo 0001001-70.1899.8.09.0051"), [
      "processo de outro ano 0001001-70.1899.8.09.0051",
    ]);
    assert.deepEqual(realLooking("contato@escritorio.example"), []);
    assert.equal(realLooking("contato@gmail.com").length, 1);
  });

  it("write the words a person reads in the report without a dash or an exclamation mark", () => {
    for (const { file, set } of sets) {
      const read = [
        set.about,
        ...set.cases.flatMap((item) => [item.name, ...item.checks.map((check) => check.why ?? "")]),
      ];
      for (const text of read) assert.doesNotMatch(text, /[—–!]/u, `${file}: ${text}`);
    }
  });

  it("check themselves: every reference passes its version's schema and its checks through the executor", async () => {
    const report = await runEvaluation({
      sets: sets.map(({ set }) => set),
      versionFor: (task) => chooseVersion(versions, task, "latest"),
      providerFor: (name, item) => new FakeChatProvider(name, () => item.reference),
      providerName: "fake",
      prices: pricesFromSeedSql(readFileSync(SETTINGS, "utf8")),
      limitUsd: 1_000,
      day: "2026-12-15",
    });
    const failed = report.tasks.flatMap((task) =>
      task.cases
        .filter((entry) => entry.status !== "passed")
        .map((entry) => `${task.task} · ${entry.name}: ${entry.failures.join("; ")}`),
    );
    assert.deepEqual(failed, []);
  });
});
