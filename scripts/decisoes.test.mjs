import { strict as assert } from "node:assert";
import { test } from "node:test";
import { buildIndex, citedIds, crossCheck, parseDecision } from "./decisoes.mjs";

const file = (data, titulo, extra = "") =>
  `---\ndata: ${data}\ntitulo: ${titulo}\n${extra}---\n# ${titulo}\n\nO texto da decisão, como o dono a tomou.\n`;

test("a well-formed decision parses with no error", () => {
  const decision = parseDecision("2026-11-07-linha-do-dinheiro.md", file("2026-11-07", "A linha do dinheiro"));
  assert.deepEqual(decision.errors, []);
  assert.equal(decision.id, "2026-11-07-linha-do-dinheiro");
  assert.equal(decision.titulo, "A linha do dinheiro");
});

test("the replaced decisions are a list", () => {
  const text = file("2026-11-14", "Sem menu", "substitui_em_parte: 2026-10-30-a, 2026-10-30-b\n");
  assert.deepEqual(parseDecision("2026-11-14-sem-menu.md", text).substitui_em_parte, ["2026-10-30-a", "2026-10-30-b"]);
});

test("a bad name, a date that is not the name's, an unknown key, a missing title or text fail", () => {
  assert.match(parseDecision("Linha.md", file("2026-11-07", "X")).errors[0], /o nome é/u);
  assert.match(parseDecision("2026-11-07-x.md", file("2026-11-08", "X")).errors[0], /a data do cabeçalho/u);
  assert.match(
    parseDecision("2026-11-07-x.md", file("2026-11-07", "X", "autor: alguém\n")).errors[0],
    /linha do cabeçalho desconhecida/u,
  );
  assert.ok(
    parseDecision("2026-11-07-x.md", "---\ndata: 2026-11-07\n---\n# \n").errors.some((e) => /falta o titulo/u.test(e)),
  );
  assert.match(
    parseDecision("2026-11-07-x.md", "---\ndata: 2026-11-07\ntitulo: X\n---\n# X\n").errors[0],
    /falta o texto/u,
  );
  assert.match(parseDecision("2026-11-07-x.md", "# X\n\ntexto\n").errors[0], /cabeçalho entre duas linhas/u);
  assert.match(
    parseDecision("2026-11-07-x.md", file("2026-11-07", "X").replace("# X", "# Y")).errors[0],
    /começa por/u,
  );
});

test("a decision that replaces one that does not exist, or a later one, fails", () => {
  const old = parseDecision("2026-10-08-velha.md", file("2026-10-08", "Velha"));
  const later = parseDecision("2026-12-01-depois.md", file("2026-12-01", "Depois"));
  const replacing = parseDecision(
    "2026-11-07-nova.md",
    file("2026-11-07", "Nova", "substitui: 2026-10-08-velha, 2026-12-01-depois, 2026-01-01-nunca\n"),
  );
  const errors = crossCheck([old, later, replacing]);
  assert.equal(errors.length, 2);
  assert.match(errors[0], /uma decisão posterior \(2026-12-01-depois\)/u);
  assert.match(errors[1], /2026-01-01-nunca, que não existe/u);
});

test("the index lists every decision by date, with what replaced it", () => {
  const old = parseDecision("2026-10-08-velha.md", file("2026-10-08", "Velha"));
  const partly = parseDecision(
    "2026-11-07-nova.md",
    file("2026-11-07", "Nova", "substitui_em_parte: 2026-10-08-velha\n"),
  );
  const whole = parseDecision("2026-12-03-outra.md", file("2026-12-03", "Outra", "substitui: 2026-11-07-nova\n"));
  const index = buildIndex([whole, old, partly]);
  const rows = index.split("\n").filter((line) => line.startsWith("| 20"));
  assert.deepEqual(rows, [
    "| 2026-10-08 | [Velha](2026-10-08-velha.md) | substituída em parte por [Nova](2026-11-07-nova.md) |",
    "| 2026-11-07 | [Nova](2026-11-07-nova.md) | substituída por [Outra](2026-12-03-outra.md) |",
    "| 2026-12-03 | [Outra](2026-12-03-outra.md) | em vigor |",
  ]);
  assert.ok(index.startsWith("<!-- GERADO por scripts/decisoes.mjs"));
});

test("the cited ids are the links to docs/decisoes/, and inside the folder its bare links too", () => {
  const text =
    "[a](docs/decisoes/2026-11-03-o-que-nao.md) e [b](decisoes/2026-12-05-geral.md); " +
    "[c](2026-11-07-linha.md) e decisoes/README.md";
  assert.deepEqual([...citedIds(text)].sort(), ["2026-11-03-o-que-nao", "2026-12-05-geral"]);
  assert.deepEqual([...citedIds(text, { inFolder: true })].sort(), [
    "2026-11-03-o-que-nao",
    "2026-11-07-linha",
    "2026-12-05-geral",
  ]);
});
