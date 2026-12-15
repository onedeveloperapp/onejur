// The runner of the evaluation sets, with the stand-in provider only: the seeds read as text, the prices and the cap,
// the checks and the schema as written, the arguments of the command line, the invented PDF and the report.
import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";

import { pdfFromLines, pdfPages } from "./eval-pdf.ts";
import {
  chooseVersion,
  costMicros,
  type PriceBook,
  pricesFromSeedSql,
  type SeedVersion,
  versionsFromRows,
  versionsFromSeedSql,
} from "./eval-seeds.ts";
import {
  caseFailures,
  checkFailure,
  type EvalCase,
  type EvalSet,
  exitCodeOf,
  formatReport,
  groundsOf,
  limitOf,
  parseEvalArgs,
  runEvaluation,
  schemaProblems,
  setProblems,
  valuesAt,
  worstCostMicros,
} from "./eval.ts";
import { FakeChatProvider } from "./fake.ts";
import { forgetVersions, type RunVersion } from "./run.ts";
import type { CallConfig, ChatMessage, ChatProvider, StructuredOutput, UsageSink } from "./types.ts";

const SEED = `
insert into ai.prompt_versions (id, task, module_key, version, provider, model, effort, max_tokens, note, is_active,
  system_prompt, output_schema)
values ('v-1', 'teste.leitura', null, 2, 'anthropic', 'claude-haiku-5-5',
  'medium', 300, $note$Uma nota com 'aspas'.$note$, true,
  $prompt$Leia o papel d'ele.

Responda só o tipo.$prompt$,
  $schema\${"type":"object","required":["tipo"],"properties":{"tipo":{"type":"string","enum":["rg","cnh"]}},"additionalProperties":false}$schema$::jsonb)
on conflict (task, module_key, version) do nothing;

insert into ai.prompt_versions (id, task, module_key, version, provider, model, effort, max_tokens, note, is_active,
  system_prompt, output_schema)
values ('v-2', 'teste.leitura', 'passageiro', 1, 'anthropic', 'claude-sonnet-5-5', null, 500, 'O texto do módulo', false,
  'Só o módulo, com ''aspas''.', '{"type":"object"}'::jsonb)
on conflict (task, module_key, version) do nothing;
`;

const PRICES: PriceBook = {
  "claude-haiku-5-5": {
    in: 1,
    out: 5,
    cacheRead: 0.1,
    cacheWrite: 1.25,
    longContext: { aboveTokensIn: 1000, in: 2, out: 10 },
  },
  "claude-sonnet-5-5": { in: 3, out: 15, changes: [{ from: "2027-01-01", in: 6, out: 30 }] },
};

const VERSION: RunVersion & { version: number } = {
  id: "v-1",
  task: "teste.leitura",
  version: 2,
  provider: "anthropic",
  model: "claude-haiku-5-5",
  effort: "medium",
  maxTokens: 300,
  systemPrompt: "Leia o papel.",
  outputSchema: {
    type: "object",
    required: ["tipo", "nome"],
    properties: { tipo: { type: "string", enum: ["rg", "cnh"] }, nome: { type: "string", maxLength: 20 } },
    additionalProperties: false,
  },
};

const caseOf = (name: string, reference: Record<string, unknown>, extra: Partial<EvalCase> = {}): EvalCase => ({
  name,
  input: { arquivo: name },
  checks: [{ path: "tipo", equals: "rg" }],
  reference,
  ...extra,
});

const setOf = (cases: EvalCase[]): EvalSet => ({ task: "teste.leitura", about: "Um conjunto de teste.", cases });

/** A stand-in that answers the case's reference and reports usage under a priced model, so the cap is exercised. */
class PricedFake implements ChatProvider {
  readonly name = "anthropic" as const;
  readonly calls: number[] = [];
  private readonly answer: unknown;
  private readonly usage: { in: number; out: number };
  constructor(answer: unknown, usage = { in: 100, out: 20 }) {
    this.answer = answer;
    this.usage = usage;
  }
  supportsAudio(): boolean {
    return false;
  }
  supportsDocuments(): boolean {
    return true;
  }
  async generateStructured(
    config: CallConfig,
    _messages: ChatMessage[],
    _output: StructuredOutput,
    onUsage: UsageSink,
  ): Promise<unknown> {
    this.calls.push(1);
    onUsage({
      tokensIn: this.usage.in,
      tokensOut: this.usage.out,
      cacheReadTokensIn: 0,
      cacheWriteTokensIn: 0,
      model: config.model,
    });
    return this.answer;
  }
  async *streamText(): AsyncGenerator<string> {
    yield "";
  }
  async check(): Promise<{ ok: true }> {
    return { ok: true };
  }
}

beforeEach(() => forgetVersions());

describe("the seeds", () => {
  it("reads every version of a seed file: quotes, dollar quotes, nulls and casts", () => {
    const [general, module] = versionsFromSeedSql(SEED);
    assert.equal(general?.id, "v-1");
    assert.equal(general?.moduleKey, null);
    assert.equal(general?.version, 2);
    assert.equal(general?.effort, "medium");
    assert.equal(general?.maxTokens, 300);
    assert.equal(general?.isActive, true);
    assert.equal(general?.note, "Uma nota com 'aspas'.");
    assert.equal(general?.systemPrompt, "Leia o papel d'ele.\n\nResponda só o tipo.");
    assert.deepEqual(general?.outputSchema.required, ["tipo"]);
    assert.equal(module?.moduleKey, "passageiro");
    assert.equal(module?.effort, null);
    assert.equal(module?.systemPrompt, "Só o módulo, com 'aspas'.");
  });

  it("chooses the general text: the highest number, the one in force, or a version by its id", () => {
    const versions = versionsFromSeedSql(SEED);
    const newer: SeedVersion = { ...versions[0]!, id: "v-3", version: 3, isActive: false };
    const all = [...versions, newer];
    assert.equal(chooseVersion(all, "teste.leitura", "latest")?.id, "v-3");
    assert.equal(chooseVersion(all, "teste.leitura", "active")?.id, "v-1");
    assert.equal(chooseVersion(all, "teste.leitura", "v-2")?.id, "v-2");
    assert.equal(chooseVersion(all, "outra.tarefa", "latest"), null);
    assert.equal(chooseVersion(all, "outra.tarefa", "v-1"), null);
  });

  it("reads a draft given as rows of ai.prompt_versions, and refuses a row that is not one", () => {
    const [draft] = versionsFromRows([
      {
        id: "d-1",
        task: "teste.leitura",
        module_key: null,
        version: 4,
        provider: "anthropic",
        model: "claude-haiku-5-5",
        effort: "low",
        max_tokens: 200,
        system_prompt: "Rascunho.",
        output_schema: '{"type":"object"}',
        is_active: false,
      },
    ]);
    assert.equal(draft?.version, 4);
    assert.deepEqual(draft?.outputSchema, { type: "object" });
    assert.throws(() => versionsFromRows([{ id: "d-2", task: "t.x", provider: "openai" }]));
    assert.throws(() => versionsFromRows({}));
  });

  it("reads the prices of the settings' seed and prices a call by the rule of private.ai_cost", () => {
    const book = pricesFromSeedSql(
      `insert into ref.settings (key, value) values ('ai_prices', $json$${JSON.stringify({ models: PRICES })}$json$::jsonb);`,
    );
    const tokens = { in: 100, out: 10, cacheRead: 200, cacheWrite: 400 };
    // 100 * 1 + 10 * 5 + 200 * 0.1 + 400 * 1.25
    assert.equal(costMicros(book, "claude-haiku-5-5", tokens, "2026-12-15"), 670);
    // Above the long context: the dearer prices, the cache's in the same proportion.
    assert.equal(costMicros(book, "claude-haiku-5-5", { ...tokens, in: 900 }, "2026-12-15"), 900 * 2 + 100 + 40 + 1000);
    // No cache prices in the book: a tenth and a quarter more of the input; a dated change from its day on.
    assert.equal(costMicros(book, "claude-sonnet-5-5", tokens, "2026-12-31"), 100 * 3 + 10 * 15 + 60 + 1500);
    assert.equal(costMicros(book, "claude-sonnet-5-5", tokens, "2027-01-01"), 100 * 6 + 10 * 30 + 120 + 3000);
    assert.equal(costMicros(book, "fake", tokens, "2026-12-15"), null);
    assert.deepEqual(pricesFromSeedSql("select 1;"), {});
  });
});

describe("the command line", () => {
  it("reads the tasks, the version, the cap, the report's path and a draft's file", () => {
    const args = parseEvalArgs([
      "--task",
      "a.b,c.d",
      "--task=e.f",
      "--version",
      "active",
      "--limit-usd=1,5",
      "--out",
      "r.json",
      "--versions-file",
      "v.json",
    ]);
    assert.deepEqual(args, {
      tasks: ["a.b", "c.d", "e.f"],
      version: "active",
      limitUsd: 1.5,
      out: "r.json",
      versionsFile: "v.json",
      help: false,
    });
    assert.deepEqual(parseEvalArgs([]), {
      tasks: [],
      version: "latest",
      limitUsd: null,
      out: null,
      versionsFile: null,
      help: false,
    });
    assert.ok("error" in parseEvalArgs(["--limit-usd", "0"]));
    assert.ok("error" in parseEvalArgs(["--limit-usd", "dois"]));
    assert.ok("error" in parseEvalArgs(["--task"]));
    assert.ok("error" in parseEvalArgs(["--task", "--out", "x"]));
    assert.ok("error" in parseEvalArgs(["--publicar"]));
  });

  it("never starts a paid run on a default cap", () => {
    assert.ok(typeof limitOf({ limitUsd: null }, true) === "object");
    assert.equal(limitOf({ limitUsd: 0.5 }, true), 0.5);
    assert.equal(limitOf({ limitUsd: null }, false), 2);
  });
});

describe("the checks", () => {
  const output = {
    tipo: "rg",
    nome: "Mariana Duarte",
    eventos: [{ fato: "Compra da geladeira" }, { fato: "A geladeira parou" }, { fato: "Reclamação à loja" }],
    texto: "Primeiro a compra.\nDepois o defeito.\n\nPor fim a reclamação.",
    total: 3,
    vazio: "",
  };
  const fails = (check: Parameters<typeof checkFailure>[1], source = "") => checkFailure(output, check, source);

  it("reads paths: a property, an item, the last, every item, and nothing where a path leads nowhere", () => {
    assert.deepEqual(valuesAt(output, "eventos[0].fato"), ["Compra da geladeira"]);
    assert.deepEqual(valuesAt(output, "eventos[-1].fato"), ["Reclamação à loja"]);
    assert.equal(valuesAt(output, "eventos[*].fato").length, 3);
    assert.deepEqual(valuesAt(output, "$"), [output]);
    assert.deepEqual(valuesAt(output, "nada.aqui"), []);
  });

  it("holds each test to its value", () => {
    assert.equal(fails({ path: "tipo", equals: "rg" }), null);
    assert.match(fails({ path: "tipo", equals: "cnh" }) ?? "", /esperado "cnh", veio "rg"/u);
    assert.equal(fails({ path: "tipo", oneOf: ["cnh", "rg"] }), null);
    assert.ok(fails({ path: "tipo", oneOf: ["cnh"] }));
    assert.equal(fails({ path: "nome", includes: ["MARIANA", "duarte"] }), null);
    assert.equal(fails({ path: "eventos", includes: ["reclamacao a loja"] }), null, "accents and case ignored");
    assert.ok(fails({ path: "nome", includes: ["Lins"] }));
    assert.equal(fails({ path: "nome", includesAny: ["Lins", "Duarte"] }), null);
    assert.ok(fails({ path: "nome", includesAny: ["Lins", "Prado"] }));
    assert.equal(fails({ path: "$", excludes: ["cpf"] }), null, "a key is never read as a word");
    assert.match(fails({ path: "$", excludes: ["GELADEIRA"] }) ?? "", /não devia trazer/u);
    assert.equal(fails({ path: "nome", matches: "^mariana\\b" }), null);
    assert.ok(fails({ path: "nome", matches: "^duarte" }));
    assert.equal(fails({ path: "eventos", count: { min: 3, max: 3 } }), null);
    assert.ok(fails({ path: "eventos", count: { max: 2 } }));
    assert.equal(fails({ path: "total", between: { min: 1, max: 3 } }), null);
    assert.ok(fails({ path: "total", between: { min: 4 } }));
    assert.equal(fails({ path: "vazio", empty: true }), null);
    assert.equal(fails({ path: "nada", empty: true }), null, "missing is empty");
    assert.ok(fails({ path: "nome", empty: true }));
    assert.ok(fails({ path: "vazio", empty: false }));
    assert.match(fails({ path: "nada", equals: 1 }) ?? "", /não veio/u);
    assert.ok(fails({ path: "eventos[*].fato", includes: ["geladeira"] }), "every item must pass");
  });

  it("finds the facts in their order, in a list or in the lines of a text", () => {
    assert.equal(fails({ path: "eventos", order: ["compra", "parou", "reclamacao"] }), null);
    assert.match(fails({ path: "eventos", order: ["parou", "compra"] }) ?? "", /fora de ordem/u);
    assert.equal(fails({ path: "texto", order: ["compra", "defeito", "reclamação"] }), null);
    assert.ok(fails({ path: "texto", order: ["defeito", "compra"] }));
    assert.ok(fails({ path: "total", order: ["3"] }));
  });

  it("finds a date, an amount, a CPF or a lawsuit number the input does not carry", () => {
    const source =
      'Em 10/08/2026 pagou R$ 1.234,50. CPF 529.982.247-25. Processo 0001001-70.2099.8.09.0051. {"a":"\\n02/09/2026"}';
    assert.deepEqual(groundsOf(source, "dates").sort(), ["2026-08-10", "2026-09-02"]);
    assert.deepEqual(groundsOf(source, "money"), ["1234,50"]);
    assert.deepEqual(groundsOf(source, "cpf"), ["52998224725"]);
    assert.deepEqual(groundsOf(source, "cnj"), ["00010017020998090051"]);
    const answer = (text: string) =>
      checkFailure({ texto: text }, { path: "texto", grounded: ["dates", "money", "cpf", "cnj"] }, source);
    assert.equal(answer("Pagou R$ 1.234,50 em 2026-08-10 e em 2/9/2026, no processo 00010017020998090051."), null);
    assert.match(answer("Pagou R$ 1.500,00.") ?? "", /money que a entrada não traz/u);
    assert.match(answer("Em 11/08/2026.") ?? "", /dates/u);
    assert.match(answer("CPF 111.444.777-35.") ?? "", /cpf/u);
    assert.match(answer("Processo 0001002-55.2099.8.09.0051.") ?? "", /cnj/u);
  });

  it("holds an answer to its schema as written, the limits the provider is not given included", () => {
    const schema = {
      type: "object",
      required: ["a", "b"],
      properties: {
        a: { type: ["string", "null"], maxLength: 3, pattern: "^[a-z]+$" },
        b: { type: "array", maxItems: 1, items: { type: "integer", minimum: 1 } },
        c: { enum: ["x", "y"] },
      },
      additionalProperties: false,
    };
    assert.deepEqual(schemaProblems(schema, { a: null, b: [1] }), []);
    assert.deepEqual(schemaProblems(schema, { a: "abc", b: [], c: "y" }), []);
    const problems = schemaProblems(schema, { a: "ABCD", b: [0, 2.5], c: "z", d: 1 });
    assert.ok(problems.some((p) => p.startsWith("$.a: 4 caracteres")));
    assert.ok(problems.some((p) => p.startsWith("$.a: não segue")));
    assert.ok(problems.some((p) => p.startsWith("$.b: 2 itens")));
    assert.ok(problems.some((p) => p.startsWith("$.b[0]: menor que 1")));
    assert.ok(problems.some((p) => p.startsWith("$.b[1]: tipo number")));
    assert.ok(problems.some((p) => p.startsWith("$.c:")));
    assert.ok(problems.includes("$.d: não previsto"));
    assert.deepEqual(schemaProblems(schema, { a: "x" }), ["$.b: falta"]);
  });

  it("says what is wrong with a set's shape", () => {
    const good = setOf([caseOf("um", { tipo: "rg" }), caseOf("dois", { tipo: "rg" }), caseOf("três", { tipo: "rg" })]);
    assert.deepEqual(setProblems(good), []);
    assert.ok(setProblems({ ...good, cases: good.cases.slice(0, 2) }).some((p) => p.includes("3 to 8")));
    const repeated = setOf([
      caseOf("um", { tipo: "rg" }),
      caseOf("um", { tipo: "rg" }),
      caseOf("três", { tipo: "rg" }),
    ]);
    assert.ok(setProblems(repeated).some((p) => p.includes("repeated")));
    const twoTests = setOf([
      caseOf("um", { tipo: "rg" }, { checks: [{ path: "tipo", equals: "rg", oneOf: ["rg"] }] }),
      caseOf("dois", { tipo: "rg" }),
      caseOf("três", { tipo: "rg" }),
    ]);
    assert.ok(setProblems(twoTests).some((p) => p.includes("exactly one test")));
    const noBytes = setOf([
      caseOf(
        "um",
        { tipo: "rg" },
        { messages: [{ role: "user", content: "x", attachments: [{ kind: "image", mime: "image/png" }] }] },
      ),
      caseOf("dois", { tipo: "rg" }),
      caseOf("três", { tipo: "rg" }),
    ]);
    assert.ok(setProblems(noBytes).some((p) => p.includes("bytes")));
  });

  it("puts the schema's failures first, then each fact with why it matters", () => {
    const item = caseOf("um", {}, { checks: [{ path: "tipo", equals: "rg", why: "o papel é um RG" }] });
    assert.deepEqual(caseFailures(VERSION, item, { tipo: "rg", nome: "Ana" }), []);
    const failures = caseFailures(VERSION, item, { tipo: "cnh" });
    assert.equal(failures[0], "esquema: $.nome: falta");
    assert.match(failures[1] ?? "", /\(o papel é um RG\)$/u);
  });
});

describe("the invented PDF", () => {
  it("draws the lines on pages, with the accents of Portuguese, and counts its pages", () => {
    const one = pdfFromLines([["CARTEIRA DE IDENTIDADE", "Nome: João (filho) de Conceição \\ teste"]]);
    const bytes = Buffer.from(one, "base64").toString("latin1");
    assert.ok(bytes.startsWith("%PDF-1.4"));
    assert.ok(bytes.trimEnd().endsWith("%%EOF"));
    assert.ok(bytes.includes("(Nome: Jo\u00e3o \\(filho\\) de Concei\u00e7\u00e3o \\\\ teste) Tj"));
    assert.equal(pdfPages(one), 1);
    const long = Array.from({ length: 100 }, (_, index) => `Linha ${index + 1}`);
    assert.equal(pdfPages(pdfFromLines([long, ["Outra página"]])), 4);
    assert.equal(pdfFromLines([["a"]]), pdfFromLines([["a"]]), "the same lines, the same bytes");
  });
});

describe("a run", () => {
  const base = {
    versionFor: (task: string) => (task === VERSION.task ? VERSION : null),
    prices: PRICES,
    day: "2026-12-15",
  };

  it("runs each case through the executor and passes an answer that holds every check", async () => {
    const cases = [caseOf("um", { tipo: "rg", nome: "Ana" }), caseOf("dois", { tipo: "rg", nome: "Bia" })];
    const report = await runEvaluation({
      ...base,
      sets: [setOf(cases)],
      providerFor: (name, item) => new FakeChatProvider(name, () => item.reference),
      providerName: "fake",
      limitUsd: 2,
    });
    const task = report.tasks[0]!;
    assert.equal(task.passed, 2);
    assert.equal(task.failed, 0);
    assert.deepEqual(task.version, {
      id: "v-1",
      number: 2,
      model: "claude-haiku-5-5",
      effort: "medium",
      maxTokens: 300,
    });
    assert.ok(task.tokens.in > 0 && task.tokens.out > 0);
    assert.equal(report.spentUsdMicros, 0, "the stand-in's model has no price: it costs nothing");
    assert.equal(exitCodeOf(report), 0);
  });

  it("fails a case with the check it broke, and a run that gave no answer with its code", async () => {
    const wrong = caseOf("errado", { tipo: "cnh", nome: "Ana" });
    const long = caseOf("comprido", { tipo: "rg", nome: "Um nome bem mais comprido que vinte" });
    const broken = caseOf("quebrado", { tipo: "rg", nome: "Ana" });
    const provider = (item: EvalCase) => {
      const fake = new FakeChatProvider("anthropic", () => item.reference);
      if (item.name === "quebrado") fake.failNextWith(Object.assign(new Error("bad request"), { status: 400 }));
      return fake;
    };
    const report = await runEvaluation({
      ...base,
      sets: [setOf([wrong, long, broken])],
      providerFor: (_name, item) => provider(item),
      providerName: "fake",
      limitUsd: 2,
    });
    const [first, second, third] = report.tasks[0]!.cases;
    assert.equal(first?.status, "failed");
    assert.match(first?.failures[0] ?? "", /^tipo: esperado "rg", veio "cnh"/u);
    assert.equal(second?.status, "failed");
    assert.match(second?.failures[0] ?? "", /^esquema: \$\.nome: \d+ caracteres, mais que 20/u);
    assert.equal(third?.status, "error");
    assert.match(third?.failures[0] ?? "", /provider_rejected/u);
    assert.equal(exitCodeOf(report), 1);
    const text = formatReport(report);
    assert.match(text, /teste\.leitura\s+v2 claude-haiku-5-5\s+0\s+3\s+0/u);
    assert.match(text, /teste\.leitura · errado · falhou\n {4}tipo: esperado/u);
  });

  it("stops before a call whose most could pass the cap, and never spends past it", async () => {
    const cases = ["um", "dois", "três", "quatro"].map((name) => caseOf(name, { tipo: "rg", nome: "Ana" }));
    const worst = worstCostMicros(VERSION, cases[0]!, PRICES, base.day)!;
    const fake = new PricedFake({ tipo: "rg", nome: "Ana" });
    const spentOne = costMicros(PRICES, VERSION.model, { in: 100, out: 20, cacheRead: 0, cacheWrite: 0 }, base.day)!;
    assert.ok(worst >= spentOne, "the bound is never below what a call reports");
    // Room for the worst case after two calls and a half: three run, and the fourth could pass the cap, so it waits.
    const limitUsd = (2 * spentOne + worst + spentOne / 2) / 1_000_000;
    const report = await runEvaluation({
      ...base,
      sets: [setOf(cases)],
      providerFor: () => fake,
      providerName: "anthropic",
      limitUsd,
    });
    const statuses = report.tasks[0]!.cases.map((entry) => entry.status);
    assert.equal(fake.calls.length, 3);
    assert.deepEqual(statuses, ["passed", "passed", "passed", "skipped"]);
    assert.equal(report.stoppedBy, "limit");
    assert.ok(report.spentUsdMicros <= limitUsd * 1_000_000);
    assert.equal(report.spentUsdMicros, 3 * spentOne);
    assert.equal(exitCodeOf(report), 3);
    assert.match(formatReport(report), /Parou antes do teto/u);
  });

  it("stops when the provider refuses the platform's account, and skips a model with no price", async () => {
    const refused = new FakeChatProvider("anthropic", (output) => output);
    refused.failNextWith(Object.assign(new Error("invalid x-api-key"), { status: 401 }));
    const cases = ["um", "dois", "três"].map((name) => caseOf(name, { tipo: "rg", nome: "Ana" }));
    const report = await runEvaluation({
      ...base,
      sets: [setOf(cases)],
      providerFor: () => refused,
      providerName: "anthropic",
      limitUsd: 2,
    });
    assert.deepEqual(
      report.tasks[0]!.cases.map((entry) => entry.status),
      ["error", "skipped", "skipped"],
    );
    assert.equal(report.stoppedBy, "provider_account");

    const unpriced = await runEvaluation({
      ...base,
      versionFor: () => ({ ...VERSION, model: "modelo-sem-preco" }),
      sets: [setOf(cases)],
      providerFor: () => new PricedFake({ tipo: "rg", nome: "Ana" }),
      providerName: "anthropic",
      limitUsd: 2,
    });
    assert.equal(unpriced.tasks[0]!.skipped, 3);
    assert.match(unpriced.tasks[0]!.cases[0]!.failures[0] ?? "", /não tem preço/u);
  });

  it("sends the case's messages, its invented PDF drawn into bytes, and never runs a task with no version", async () => {
    const seen: ChatMessage[][] = [];
    const withPdf = caseOf(
      "papel",
      { tipo: "rg", nome: "Ana" },
      {
        messages: [
          {
            role: "user",
            content: "Tipo de documento que foi dito: identidade.",
            attachments: [{ kind: "document", mime: "application/pdf", pdf: [["RG", "Nome: Ana"]] }],
          },
        ],
      },
    );
    const report = await runEvaluation({
      ...base,
      sets: [setOf([withPdf]), { task: "sem.versao", about: "x", cases: [caseOf("um", {})] }],
      providerFor: (name, item) =>
        new FakeChatProvider(name, (_output, messages) => {
          seen.push(messages);
          return item.reference;
        }),
      providerName: "fake",
      limitUsd: 2,
    });
    assert.equal(report.tasks[0]!.passed, 1);
    const attachment = seen[0]?.[0]?.attachments?.[0];
    assert.equal(attachment?.mime, "application/pdf");
    assert.ok(
      Buffer.from(attachment?.dataBase64 ?? "", "base64")
        .toString("latin1")
        .includes("(Nome: Ana) Tj"),
    );
    assert.equal(report.tasks[1]!.version, null);
    assert.equal(report.tasks[1]!.skipped, 1);
  });
});
