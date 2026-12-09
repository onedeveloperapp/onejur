// The owner's decisions (docs/PLANO.md, "As decisões de produto"): one decision per file in docs/decisoes/, the only
// place its text lives; CLAUDE.md and docs/PRODUCT.md summarize them and link to the file. `npm run decisoes` writes
// the index (docs/decisoes/README.md); with --check (in `npm run harness:check`) it fails when the index is stale, a
// file is malformed, a decision names one that does not exist, a link names a decision that does not exist, or
// docs/PRODUCT.md leaves one out.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ID = /^(\d{4}-\d{2}-\d{2})-[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const KEYS = new Set(["data", "titulo", "substitui", "substitui_em_parte"]);
const INDEX = "README.md";
const MARKER =
  "<!-- GERADO por scripts/decisoes.mjs a partir dos arquivos desta pasta. Não edite: npm run decisoes. -->";

/** One decision file: its id (the file's name without .md), its fields, and what is wrong with it. */
export function parseDecision(file, text) {
  const id = file.replace(/\.md$/u, "");
  const errors = [];
  const decision = { id, data: "", titulo: "", substitui: [], substitui_em_parte: [], errors };
  const match = ID.exec(id);
  if (!file.endsWith(".md") || !match)
    errors.push(`${file}: o nome é <AAAA-MM-DD>-<assunto>.md, em minúsculas e hífens.`);
  const lines = text.replace(/\r\n/gu, "\n").split("\n");
  const close = lines.indexOf("---", 1);
  if (lines[0] !== "---" || close < 0) {
    errors.push(`${file}: começa pelo cabeçalho entre duas linhas ---.`);
    return decision;
  }
  for (const line of lines.slice(1, close)) {
    const pair = /^([a-z_]+): (.+)$/u.exec(line);
    if (!pair || !KEYS.has(pair[1])) {
      errors.push(`${file}: linha do cabeçalho desconhecida: ${line}`);
      continue;
    }
    const [, key, value] = pair;
    if (key === "substitui" || key === "substitui_em_parte")
      decision[key] = value.split(",").map((part) => part.trim());
    else decision[key] = value.trim();
  }
  if (match && decision.data !== match[1]) errors.push(`${file}: a data do cabeçalho é a do nome do arquivo.`);
  if (!decision.titulo) errors.push(`${file}: falta o titulo.`);
  const body = lines
    .slice(close + 1)
    .join("\n")
    .trim();
  const heading = `# ${decision.titulo}`;
  if (body !== heading && !body.startsWith(`${heading}\n`)) errors.push(`${file}: o texto começa por "# " e o titulo.`);
  else if (!body.slice(decision.titulo.length + 2).trim()) errors.push(`${file}: falta o texto da decisão.`);
  return decision;
}

/** Errors across the files: a replaced decision that does not exist, or that is not older than the one replacing it. */
export function crossCheck(decisions) {
  const byId = new Map(decisions.map((decision) => [decision.id, decision]));
  const errors = [];
  for (const decision of decisions) {
    for (const key of ["substitui", "substitui_em_parte"]) {
      for (const other of decision[key]) {
        const target = byId.get(other);
        if (!target) errors.push(`${decision.id}.md: ${key} cita ${other}, que não existe.`);
        else if (target.data > decision.data)
          errors.push(`${decision.id}.md: substitui uma decisão posterior (${other}).`);
      }
    }
  }
  return errors;
}

function link(decision) {
  return `[${decision.titulo}](${decision.id}.md)`;
}

/** The generated index: every decision by date, with what replaced it. */
export function buildIndex(decisions) {
  const sorted = [...decisions].sort((a, b) => a.id.localeCompare(b.id));
  const replacedBy = new Map();
  for (const decision of sorted) {
    for (const [key, words] of [
      ["substitui", "substituída por"],
      ["substitui_em_parte", "substituída em parte por"],
    ]) {
      for (const other of decision[key]) {
        replacedBy.set(other, [...(replacedBy.get(other) ?? []), `${words} ${link(decision)}`]);
      }
    }
  }
  const rows = sorted.map(
    (decision) =>
      `| ${decision.data} | ${link(decision)} | ${(replacedBy.get(decision.id) ?? ["em vigor"]).join("; ")} |`,
  );
  return [
    MARKER,
    "",
    "# As decisões do dono",
    "",
    "Uma decisão do dono por arquivo, com o texto como o dono a tomou: é o único lugar dele, e o `CLAUDE.md` e o",
    "`docs/PRODUCT.md` só resumem e apontam para cá. Uma decisão nova é um arquivo novo, `<AAAA-MM-DD>-<assunto>.md`,",
    "com `data` e `titulo` no cabeçalho e o texto depois de `# <titulo>`; a que substitui outra, inteira ou em parte, a",
    "nomeia em `substitui` ou `substitui_em_parte`, e a substituída fica como está, com a sua data. O sentido de um",
    "arquivo nunca muda. Depois, `npm run decisoes` refaz este índice; `npm run harness:check` confere tudo.",
    "",
    "| Data | Decisão | Estado |",
    "| --- | --- | --- |",
    ...rows,
    "",
  ].join("\n");
}

/** The ids a text links to: docs/decisoes/<id>.md or decisoes/<id>.md, and <id>.md inside the folder itself. */
export function citedIds(text, { inFolder = false } = {}) {
  const found = new Set();
  for (const match of text.matchAll(/decisoes\/(\d{4}-\d{2}-\d{2}-[a-z0-9-]+)\.md/gu)) found.add(match[1]);
  if (inFolder) for (const match of text.matchAll(/\]\((\d{4}-\d{2}-\d{2}-[a-z0-9-]+)\.md\)/gu)) found.add(match[1]);
  return found;
}

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const folder = join(root, "docs", "decisoes");
  const check = process.argv.includes("--check");
  const files = readdirSync(folder).filter((file) => file !== INDEX);
  const decisions = files.map((file) => parseDecision(file, readFileSync(join(folder, file), "utf8")));
  const errors = [...decisions.flatMap((decision) => decision.errors), ...crossCheck(decisions)];
  const ids = new Set(decisions.map((decision) => decision.id));

  const summaries = ["CLAUDE.md", join("docs", "PRODUCT.md")];
  const rules = join(root, ".claude", "rules");
  if (existsSync(rules)) for (const file of readdirSync(rules)) summaries.push(join(".claude", "rules", file));
  for (const file of summaries) {
    for (const id of citedIds(readFileSync(join(root, file), "utf8"))) {
      if (!ids.has(id))
        errors.push(`${file.replaceAll("\\", "/")} cita a decisão ${id}, que não existe em docs/decisoes/.`);
    }
  }
  for (const file of files) {
    for (const id of citedIds(readFileSync(join(folder, file), "utf8"), { inFolder: true })) {
      if (!ids.has(id)) errors.push(`docs/decisoes/${file} cita a decisão ${id}, que não existe.`);
    }
  }
  const product = citedIds(readFileSync(join(root, "docs", "PRODUCT.md"), "utf8"));
  for (const id of ids) {
    if (!product.has(id)) errors.push(`docs/PRODUCT.md não resume a decisão ${id}: a seção 3 lista todas.`);
  }

  const index = buildIndex(decisions.filter((decision) => decision.errors.length === 0));
  const indexFile = join(folder, INDEX);
  const current = existsSync(indexFile) ? readFileSync(indexFile, "utf8").replace(/\r\n/gu, "\n") : null;
  if (check && current !== index) errors.push("docs/decisoes/README.md está desatualizado: rode npm run decisoes.");
  if (!check && errors.length === 0 && current !== index) writeFileSync(indexFile, index, "utf8");

  for (const error of errors) console.error(error);
  if (errors.length) process.exit(1);
  console.log(`As decisões conferem (${decisions.length} arquivos${check ? "" : ", índice escrito"}).`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
