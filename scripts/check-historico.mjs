#!/usr/bin/env node
/**
 * The commit-msg hook's check (docs/PLANO.md 11): docs/HISTORICO.md only grows. A commit that deletes any of its
 * lines is refused, unless its message says "[historico:corrige]" (a correction made on purpose). It runs at
 * commit-msg because the pre-commit hook runs before the message exists. Two sessions writing it from stale copies
 * erased each other's lines in the old ONE.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";

const messageFile = process.argv[2];
const message = messageFile && fs.existsSync(messageFile) ? fs.readFileSync(messageFile, "utf8") : "";
const stat = execFileSync("git", ["diff", "--cached", "--numstat", "--", "docs/HISTORICO.md"], {
  encoding: "utf8",
}).trim();
const deleted = stat ? Number(stat.split("\t")[1]) : 0;
if (deleted > 0 && !message.includes("[historico:corrige]")) {
  console.error(
    `This commit deletes ${deleted} line(s) of docs/HISTORICO.md, which only grows. Fetch and rebase main, add your entry to the file as it is now, and commit again; to correct an entry on purpose, say [historico:corrige] in the message.`,
  );
  process.exitCode = 1;
}
