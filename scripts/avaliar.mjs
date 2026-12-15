// The evaluation of the AI tasks' instructions (docs/PLANO.md 4.7 and 4.8, "Avaliações de IA"; the CI's manual job
// `avaliar`): runs the invented sets of packages/ai/evals through the product's executor, against the versions the
// database's seeds hold (packages/db/seeds/ai/versoes*.sql, or a draft given in a file), and prints a table per task.
// It never connects to a database and never publishes a version: whether a version goes in force is a person's
// decision, read from the report. The provider is the environment's: ANTHROPIC_API_KEY, read by name and never
// printed, with a cap that must be given (--limit-usd); with AI_FAKE_PROVIDER=1 or no key, the stand-in, which answers
// each case's reference and costs nothing.
//
//   npm run avaliar -- [--task <key>[,<key>]] [--version latest|active|<id>] [--limit-usd <dollars>] [--out <file.json>]
//                      [--versions-file <rows.json>]
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  exitCodeOf,
  formatReport,
  limitOf,
  parseEvalArgs,
  runEvaluation,
  setProblems,
  worstCostMicros,
} from "@onejur/ai/eval";
import { chooseVersion, pricesFromSeedSql, versionsFromRows, versionsFromSeedSql } from "@onejur/ai/eval-seeds";
import { FakeChatProvider } from "@onejur/ai/fake";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SETS = join(ROOT, "packages/ai/evals");
const SEEDS = join(ROOT, "packages/db/seeds/ai");
const SETTINGS = join(ROOT, "packages/db/seeds/ref/settings.sql");

const USAGE = `Uso: npm run avaliar -- [opções]

  --task <chave>[,<chave>]   só os conjuntos dessas tarefas (pode repetir); sem ela, todos
  --version <qual>           latest (a versão mais nova do texto geral, padrão), active (a em vigor) ou o id de uma versão
  --limit-usd <dólares>      o teto de gasto da rodada; obrigatório com a chave da Anthropic (sem ela, US$ 2)
  --out <arquivo.json>       onde gravar o relatório completo, com as respostas
  --versions-file <arquivo>  versões em JSON, com as colunas de ai.prompt_versions (um rascunho que a semente não tem)

O provedor vem do ambiente: ANTHROPIC_API_KEY (nunca impressa); AI_FAKE_PROVIDER=1 ou sem chave, o de teste.
Nada é gravado em banco e nenhuma versão é publicada.`;

const STATUS = { passed: "passou", failed: "falhou", error: "erro", skipped: "pulado" };

function fail(message) {
  console.error(message);
  process.exit(2);
}

/** Today in Brasília, YYYY-MM-DD: the day the prices are read for. */
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

function commit() {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
  } catch {
    return null;
  }
}

/** The sets of the tasks asked (every set when none is), each checked for its shape; a set with a problem stops it. */
function loadSets(tasks) {
  const files = readdirSync(SETS)
    .filter((name) => name.endsWith(".json"))
    .sort();
  const known = files.map((name) => name.slice(0, -".json".length));
  const unknown = tasks.filter((task) => !known.includes(task));
  if (unknown.length > 0) fail(`Sem conjunto de avaliação: ${unknown.join(", ")}\nCom conjunto: ${known.join(", ")}`);
  const sets = [];
  const problems = [];
  for (const file of files.filter((name) => tasks.length === 0 || tasks.includes(name.slice(0, -".json".length)))) {
    let set;
    try {
      set = JSON.parse(readFileSync(join(SETS, file), "utf8"));
    } catch (error) {
      problems.push(`${file}: JSON ilegível (${error.message})`);
      continue;
    }
    problems.push(...setProblems(set, file));
    if (set?.task && `${set.task}.json` !== file) problems.push(`${file}: o nome do arquivo não é o da tarefa`);
    sets.push(set);
  }
  if (problems.length > 0) fail(`Conjuntos com problema:\n${problems.join("\n")}`);
  return sets;
}

function loadVersions(versionsFile) {
  const versions = readdirSync(SEEDS)
    .filter((name) => /^versoes.*\.sql$/u.test(name))
    .sort()
    .flatMap((name) => versionsFromSeedSql(readFileSync(join(SEEDS, name), "utf8")));
  if (versionsFile) {
    if (!existsSync(versionsFile)) fail(`--versions-file: ${versionsFile} não existe`);
    for (const version of versionsFromRows(JSON.parse(readFileSync(versionsFile, "utf8")))) {
      if (versions.some((known) => known.id === version.id)) fail(`--versions-file: a versão ${version.id} já existe`);
      versions.push(version);
    }
  }
  return versions;
}

async function main() {
  const args = parseEvalArgs(process.argv.slice(2));
  if ("error" in args) fail(`${args.error}\n\n${USAGE}`);
  if (args.help) {
    console.log(USAGE);
    return 0;
  }

  const key = process.env.ANTHROPIC_API_KEY?.trim() ?? "";
  const real = process.env.AI_FAKE_PROVIDER !== "1" && key !== "";
  const limitUsd = limitOf(args, real);
  if (typeof limitUsd !== "number") fail(limitUsd.error);

  const versions = loadVersions(args.versionsFile);
  const prices = pricesFromSeedSql(readFileSync(SETTINGS, "utf8"));

  let wanted = args.tasks;
  if (args.version !== "latest" && args.version !== "active") {
    const named = versions.find((version) => version.id === args.version);
    if (!named) fail(`--version: nenhuma versão com o id ${args.version}`);
    if (wanted.length > 0 && !wanted.every((task) => task === named.task)) {
      fail(`--version: a versão ${args.version} é da tarefa ${named.task}`);
    }
    wanted = [named.task];
  }
  const chosen = loadSets([...new Set(wanted)]);

  const byTask = new Map(chosen.map((set) => [set.task, chooseVersion(versions, set.task, args.version)]));
  const missing = [...byTask].filter(([, version]) => !version).map(([task]) => task);
  if (missing.length > 0) fail(`Sem versão (${args.version}) para: ${missing.join(", ")}`);
  if (real) {
    const unpriced = [...byTask.values()].filter((version) => !prices[version.model]).map((version) => version.model);
    if (unpriced.length > 0) fail(`Sem preço em ref.settings (ai_prices) para: ${[...new Set(unpriced)].join(", ")}`);
  }

  // The most the run could cost with the key, said before it starts: a cap below it may stop the run before its end.
  const day = today();
  const worst = chosen.reduce(
    (sum, set) =>
      sum +
      set.cases.reduce((total, item) => total + (worstCostMicros(byTask.get(set.task), item, prices, day) ?? 0), 0),
    0,
  );
  const dollars = (micros) => `US$ ${(micros / 1_000_000).toFixed(2).replace(".", ",")}`;
  const cases = chosen.reduce((sum, set) => sum + set.cases.length, 0);
  const short = real && worst > limitUsd * 1_000_000 ? " (pode parar antes do fim)" : "";
  console.error(
    `${cases} casos de ${chosen.length} tarefas · com a chave, no máximo ${dollars(worst)}` +
      ` · teto ${dollars(limitUsd * 1_000_000)}${short}${real ? "" : " · o provedor de teste não gasta"}`,
  );

  let anthropic = null;
  if (real) {
    const { AnthropicProvider } = await import("@onejur/ai/providers/anthropic");
    anthropic = new AnthropicProvider({ apiKey: key });
  }
  const startedAt = new Date().toISOString();
  const report = await runEvaluation({
    sets: chosen,
    versionFor: (task) => byTask.get(task) ?? null,
    providerFor: (name, item) =>
      real ? (name === "anthropic" ? anthropic : null) : new FakeChatProvider(name, () => item.reference),
    providerName: real ? "anthropic" : "fake",
    prices,
    limitUsd,
    day,
    onCase: (task, entry) => {
      const cost = (entry.costUsdMicros / 1_000_000).toFixed(4).replace(".", ",");
      console.error(`${task} · ${entry.name} · ${STATUS[entry.status]} · US$ ${cost}`);
    },
  });

  console.log(formatReport(report));
  if (args.out) {
    const out = resolve(args.out);
    mkdirSync(dirname(out), { recursive: true });
    const record = {
      startedAt,
      finishedAt: new Date().toISOString(),
      commit: commit(),
      asked: { tasks: chosen.map((set) => set.task), version: args.version },
      worstUsdMicros: worst,
      ...report,
    };
    writeFileSync(out, `${JSON.stringify(record, null, 2)}\n`);
    console.log(`\nRelatório: ${out}`);
  }
  return exitCodeOf(report);
}

process.exitCode = await main();
