#!/usr/bin/env node
/**
 * Gives the next migration number and creates its file (docs/PLANO.md 11):
 *
 *   npm run db:new -- assunto da migração
 *
 * The allocator's state lives outside the versioned tree, in `<git common dir>/onejuri/migracoes.json`, which every
 * worktree of this machine shares, under an exclusive lock file beside it. With the lock it reads the state,
 * reserves the next number (never below one already in this tree or in NUMEROS.md), writes the state back, appends
 * "número · sessão · assunto · data" to packages/db/migrations/NUMEROS.md, creates the file and releases the lock.
 * NUMEROS.md is merged by union, and the session commits its line with its migration. A session off this machine
 * never creates a numbered migration.
 */
import fs from "node:fs";
import path from "node:path";
import { MIGRATIONS_DIR, NUMBERS_FILE, ROOT, gitCommonDir, listMigrations, readReservations } from "./db/lib.mjs";

const subject = process.argv.slice(2).join(" ").trim();
if (!subject) {
  console.error('Usage: npm run db:new -- <assunto>   (for example: npm run db:new -- "a fila e o trabalhador")');
  process.exit(1);
}
const slug = subject
  .normalize("NFD")
  .replace(/[̀-ͯ]/gu, "")
  .toLowerCase()
  .replace(/[^a-z0-9]+/gu, "_")
  .replace(/^_+|_+$/gu, "")
  .slice(0, 60);
if (!slug) {
  console.error("The subject needs letters or digits.");
  process.exit(1);
}

const common = gitCommonDir();
if (!common) {
  console.error("Not inside a git repository: the allocator keeps its state in the repository's common folder.");
  process.exit(1);
}
const stateDir = path.join(common, "onejuri");
const stateFile = path.join(stateDir, "migracoes.json");
const lockFile = path.join(stateDir, "migracoes.lock");
fs.mkdirSync(stateDir, { recursive: true });

async function takeLock() {
  for (let waited = 0; waited < 15000; waited += 100) {
    try {
      const fd = fs.openSync(lockFile, "wx");
      fs.writeSync(fd, `${process.pid} ${new Date().toISOString()}\n`);
      fs.closeSync(fd);
      return;
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      const age = Date.now() - fs.statSync(lockFile).mtimeMs;
      if (age > 60000) fs.rmSync(lockFile, { force: true }); // a lock older than a minute was left by a crash
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw new Error(`The allocator's lock is held (${lockFile}); try again in a moment.`);
}

const session = process.env.WORKTREE_SESSION || path.basename(ROOT);
// The day in Brasília, as every date of the project is written.
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
await takeLock();
try {
  const state = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, "utf8")) : { next: 1, given: [] };
  const inTree = Math.max(0, ...listMigrations().map((m) => m.number));
  const reserved = Math.max(0, ...readReservations().keys());
  const number = Math.max(state.next ?? 1, inTree + 1, reserved + 1);
  const name = `${String(number).padStart(4, "0")}_${slug}.sql`;
  const file = path.join(MIGRATIONS_DIR, name);
  if (fs.existsSync(file)) throw new Error(`${name} already exists.`);

  state.next = number + 1;
  state.given = [...(state.given ?? []), { number, session, subject, date: today, worktree: ROOT }];
  fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 1)}\n`);

  fs.mkdirSync(MIGRATIONS_DIR, { recursive: true });
  if (!fs.existsSync(NUMBERS_FILE)) {
    fs.writeFileSync(
      NUMBERS_FILE,
      "# Os números das migrações\n\nCada linha é escrita pelo alocador (`npm run db:new`) e vai no commit da sua migração. O arquivo é juntado por união (`.gitattributes`), e nunca é a fonte do próximo número: a fonte é o estado do alocador, fora da árvore.\n\n| Número | Sessão | Assunto | Data |\n|---|---|---|---|\n",
    );
  }
  fs.appendFileSync(
    NUMBERS_FILE,
    `| ${String(number).padStart(4, "0")} | ${session} | ${subject.replace(/\|/gu, "/")} | ${today} |\n`,
  );
  fs.writeFileSync(
    file,
    `-- ${String(number).padStart(4, "0")} · ${subject} · ${session} · ${today}\n-- Tabelas, colunas, índices e dados. Função, procedimento, gatilho e política vão nos arquivos que se reaplicam\n-- (packages/db/README.md).\n\n`,
  );
  console.log(`Created packages/db/migrations/${name} (number ${number}, session ${session}).`);
} finally {
  fs.rmSync(lockFile, { force: true });
}
