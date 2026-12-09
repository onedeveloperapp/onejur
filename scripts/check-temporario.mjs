// The check of docs/temporario.json (docs/PLANO.md 4.8, item 12.15), run by `npm run harness:check`: an entry that is
// malformed, names a decision the plan does not have or a path that no longer exists fails, because the session that
// changed the tree can fix it; a review date that has passed is only a warning, because what it waits on may be the
// owner's, and an owner's wait never stops a session.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const OWNERS = new Set(["dono", "usuario", "sessao"]);
const ENTRY_KEYS = new Set(["id", "what", "owner", "decision", "ends_when", "review_on", "leaves_with"]);
const LEAVES_KEYS = new Set(["paths", "notes"]);
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const DAY = /^\d{4}-\d{2}-\d{2}$/u;

function validDay(value) {
  if (typeof value !== "string" || !DAY.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function filled(value) {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * What is wrong with the register (errors) and what is due a look (warnings).
 * today: YYYY-MM-DD; exists(path): whether a path of the repository exists; decisions: the ids the plan's table has.
 */
export function checkRegister(register, { today, exists, decisions }) {
  const errors = [];
  const warnings = [];
  if (!register || typeof register !== "object" || !Array.isArray(register.entries)) {
    return { errors: ["falta a lista entries."], warnings };
  }
  if (!filled(register.about)) errors.push("falta o about, que diz como o registro é usado.");
  const seen = new Set();
  register.entries.forEach((entry, index) => {
    const where = `entrada ${index + 1}${entry && filled(entry.id) ? ` (${entry.id})` : ""}`;
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      errors.push(`${where}: não é um objeto.`);
      return;
    }
    for (const key of Object.keys(entry)) if (!ENTRY_KEYS.has(key)) errors.push(`${where}: campo desconhecido ${key}.`);
    if (!filled(entry.id) || !ID.test(entry.id))
      errors.push(`${where}: o id é palavras em minúsculas ligadas por hífen.`);
    else if (seen.has(entry.id)) errors.push(`${where}: o id se repete.`);
    else seen.add(entry.id);
    if (!filled(entry.what)) errors.push(`${where}: falta o que é (what).`);
    if (!OWNERS.has(entry.owner)) errors.push(`${where}: owner é dono, usuario ou sessao.`);
    if (!filled(entry.ends_when)) errors.push(`${where}: falta a condição de fim (ends_when).`);
    if (entry.decision !== undefined && !(filled(entry.decision) && decisions.has(entry.decision))) {
      errors.push(`${where}: a decisão ${entry.decision} não está na tabela de decisões do plano.`);
    }
    if (!validDay(entry.review_on)) errors.push(`${where}: review_on é uma data AAAA-MM-DD.`);
    else if (entry.review_on < today) {
      warnings.push(
        `${entry.id}: a data de rever (${entry.review_on}) passou. Encerre a entrada, ou leve a espera a quem decide ` +
          `(${entry.owner}${entry.decision ? `, ${entry.decision}` : ""}) e marque uma nova data.`,
      );
    }
    const leaves = entry.leaves_with;
    if (!leaves || typeof leaves !== "object" || Array.isArray(leaves)) {
      errors.push(`${where}: falta o que sai junto (leaves_with).`);
      return;
    }
    for (const key of Object.keys(leaves))
      if (!LEAVES_KEYS.has(key)) errors.push(`${where}: leaves_with.${key} é desconhecido.`);
    if (leaves.notes !== undefined && !filled(leaves.notes)) errors.push(`${where}: leaves_with.notes vazio.`);
    if (!Array.isArray(leaves.paths) || leaves.paths.length === 0) {
      errors.push(`${where}: leaves_with.paths lista ao menos um caminho.`);
      return;
    }
    for (const path of leaves.paths) {
      if (!filled(path) || path.startsWith("/") || path.includes("..") || path.includes("\\")) {
        errors.push(`${where}: o caminho ${JSON.stringify(path)} é relativo à raiz, com barras normais.`);
      } else if (!exists(path)) {
        errors.push(`${where}: ${path} não existe mais. Quem tirou o provisório tira a entrada no mesmo commit.`);
      }
    }
  });
  return { errors, warnings };
}

/** The decision ids of the plan's table (docs/PLANO.md, the rows "| D<n> |"). */
export function planDecisions(plan) {
  return new Set([...plan.matchAll(/^\| (D\d+) \|/gmu)].map((match) => match[1]));
}

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const file = join(root, "docs", "temporario.json");
  let register;
  try {
    register = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    console.error(`docs/temporario.json não pôde ser lido: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
  const { errors, warnings } = checkRegister(register, {
    today: new Date().toISOString().slice(0, 10),
    exists: (path) => existsSync(join(root, path)),
    decisions: planDecisions(readFileSync(join(root, "docs", "PLANO.md"), "utf8")),
  });
  for (const warning of warnings) console.warn(`aviso, docs/temporario.json: ${warning}`);
  for (const error of errors) console.error(`docs/temporario.json: ${error}`);
  if (errors.length) process.exit(1);
  console.log(
    `O registro do provisório confere (${register.entries.length} entradas` +
      `${warnings.length ? `, ${warnings.length} com a data de rever vencida` : ""}).`,
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
