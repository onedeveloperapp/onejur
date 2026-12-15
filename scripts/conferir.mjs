#!/usr/bin/env node
// The local check of what a change touches (docs/PLANO.md 5: under two minutes): the files changed since the point
// where this branch left origin/main, committed or not, decide which of the CI's steps run, in the CI's order, and the
// first failure stops the rest. `--tudo` runs every step, as the three jobs of the pipeline do (npm run ci:verify).
//   npm run conferir            what the change touches
//   npm run conferir -- --tudo  everything the CI runs
//   npm run conferir -- --plano only say which steps would run
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./db/lib.mjs";

const args = new Set(process.argv.slice(2));
const all = args.has("--tudo");
const planOnly = args.has("--plano");

const git = (...a) => {
  const out = spawnSync("git", a, { cwd: ROOT, encoding: "utf8" });
  return out.status === 0 ? out.stdout.trim() : "";
};
const lines = (text) => text.split("\n").filter(Boolean);

function changedFiles() {
  const base = git("merge-base", "HEAD", "origin/main") || "HEAD";
  const files = new Set([
    ...lines(git("diff", "--name-only", base)),
    ...lines(git("diff", "--name-only", "--cached")),
    ...lines(git("ls-files", "--others", "--exclude-standard")),
  ]);
  return [...files].map((f) => f.replace(/\\/gu, "/"));
}

const changed = all ? [] : changedFiles();
const touches = (pattern) => all || changed.some((f) => pattern.test(f));
const formatted = /\.(?:js|mjs|cjs|ts|tsx|json|css)$/u;
const linted = /\.(?:mjs|ts|tsx)$/u;
const present = (f) => fs.existsSync(path.join(ROOT, f));
const existing = (pattern) => changed.filter((f) => pattern.test(f) && present(f));
// A list of files on one command line has a limit on Windows (8191 characters for cmd): a change too big to name its
// files (a whole phase at once, 519 files on 2026-12-15) runs the step over the whole tree instead.
const fits = (files) => files.join(" ").length < 6000;
const whole = (pattern) => all || !fits(existing(pattern));
// The unit tests that read the app's files from the disk instead of importing them (the copy a person reads, the
// catalogs' keys): `vitest related` never finds them from a changed screen, so they run whenever the app changes.
// Found on 2026-12-10, when a screen's code read as copy passed here and failed in CI.
const SCANNERS = ["src/infra/copy-rules.test.ts", "src/infra/messages.test.ts"];

// What a page may download: anything under src but the worker's own code, the app's configuration and the tokens. The
// routes are measured only after a build, so both steps answer to the same files.
const screens =
  /^(?:apps\/web\/src\/(?!infra\/worker\/|domains\/[^/]+\/work\/)|apps\/web\/next\.config|apps\/web\/package\.json|packages\/(?:design-tokens|content)\/)/u;

/** Each step: its name, whether this change needs it, and the command. In the order of the CI's jobs. */
const steps = [
  // checar
  {
    name: "o harness e os seus ganchos",
    when: touches(
      /^(?:CLAUDE\.md|AGENTS\.md|\.claude\/|\.agents\/|\.codex\/|apps\/web\/CLAUDE\.md|apps\/web\/src\/domains\/[^/]+\/CLAUDE\.md|scripts\/(?:sync|test)-agent-harness\.mjs|scripts\/check-temporario|scripts\/decisoes|docs\/temporario\.json|docs\/decisoes\/|docs\/PRODUCT\.md|docs\/PLANO\.md)/u,
    ),
    run: "npm run -s harness:check && npm run -s harness:test",
  },
  { name: "as regras de packages/db", when: touches(/^packages\/db\//u), run: "npm run -s check:db" },
  { name: "os tipos", when: touches(/\.(?:ts|tsx|mts)$|tsconfig[^/]*\.json$/u), run: "npm run -s typecheck" },
  {
    name: "o lint",
    when: all || existing(linted).length > 0,
    run: whole(linted)
      ? "npm run -s lint && npm run -s test:lint"
      : `npx eslint --max-warnings 0 --no-warn-ignored ${existing(linted).join(" ")}` +
        (touches(/^(?:scripts\/eslint\/|eslint\.config\.mjs)/u) ? " && npm run -s test:lint" : ""),
  },
  {
    name: "o prettier",
    when: all || existing(formatted).length > 0,
    run: whole(formatted)
      ? 'npx prettier --check "scripts/**/*.mjs" ".claude/hooks/**/*.mjs" "apps/web/src/**/*.ts" "apps/web/worker/**/*.{ts,mjs}" "packages/*/src/**/*.ts" eslint.config.mjs package.json'
      : `npx prettier --check --ignore-unknown ${existing(formatted).join(" ")}`,
  },
  {
    name: "os testes de unidade",
    when: touches(/^apps\/web\//u),
    run: whole(/^apps\/web\/.*\.(?:ts|tsx|json)$/u)
      ? 'npm run -s test -- --exclude "**/*.costura.test.ts"'
      : `npx vitest related --run --root apps/web --passWithNoTests --exclude "**/*.costura.test.ts" ${existing(
          /^apps\/web\/.*\.(?:ts|tsx|json)$/u,
        )
          .map((f) => JSON.stringify(path.join(ROOT, f)))
          .join(" ")} && npx vitest run --root apps/web ${SCANNERS.join(" ")}`,
  },
  {
    name: "os adaptadores contra os seus contratos",
    when: touches(/^packages\/(?!db\/)[^/]+\/src\//u),
    run: all
      ? "npm run -s test:adapters"
      : [...new Set(changed.map((f) => /^packages\/([^/]+)\/src\//u.exec(f)?.[1]).filter((p) => p && p !== "db"))]
          .map((p) => `npm test --if-present -w @onejur/${p}`)
          .join(" && "),
  },
  // banco
  { name: "as migrações e o pgTAP", when: touches(/^(?:packages\/db\/|scripts\/db\/)/u), run: "npm run -s test:db" },
  {
    name: "o migrador e a fila sob reservas ao mesmo tempo",
    when: touches(/^(?:scripts\/db\/|packages\/db\/tests-node\/|packages\/db\/functions\/worker\/)/u),
    run: "npm run -s test:db:tools",
  },
  {
    name: "as políticas e os tipos de trabalho gerados",
    when: touches(
      /^(?:packages\/db\/migrations\/|apps\/web\/src\/domains\/[^/]+\/work\/kinds\.ts|scripts\/db\/gerar\.mjs)/u,
    ),
    run: "npm run -s check:db:gen",
  },
  {
    name: "o trabalhador contra o banco (a costura)",
    when: touches(/^(?:packages\/db\/|scripts\/db\/|apps\/web\/src\/(?:infra|domains)\/)/u),
    run: "npm run -s test:costura",
  },
  {
    name: "o pacote do trabalhador",
    when: touches(/^(?:apps\/web\/worker\/|apps\/web\/src\/(?:infra|domains)\/|packages\/[^/]+\/src\/)/u),
    run: "npm run -s build:worker -w @onejur/web",
  },
  // build
  {
    name: "o build de produção",
    when: touches(screens),
    run: "npm run -s build -w @onejur/web",
  },
  {
    name: "o JavaScript de cada rota contra budgets.json",
    when: touches(screens),
    run: budgets,
  },
];

/** What the CI's build job does after the build: the app served, and the JavaScript of each route measured. */
async function budgets() {
  const server = spawn("npx next start --port 3200", {
    cwd: path.join(ROOT, "apps", "web"),
    // The kit's page draws the frame with invented data, so it measures the shell without a session.
    env: { ...process.env, KIT_PAGE: "on" },
    shell: true,
    stdio: "ignore",
  });
  try {
    for (let i = 0; i < 60; i += 1) {
      const up = await fetch("http://localhost:3200/").then(
        (r) => r.ok,
        () => false,
      );
      if (up) break;
      await new Promise((r) => setTimeout(r, 1000));
    }
    return spawnSync("node scripts/orcamento-js.mjs http://localhost:3200", {
      cwd: ROOT,
      shell: true,
      stdio: "inherit",
    }).status;
  } finally {
    // The shell and the server under it: on Windows only taskkill takes the tree.
    if (process.platform === "win32")
      spawnSync("taskkill", ["/pid", String(server.pid), "/t", "/f"], { stdio: "ignore" });
    else server.kill("SIGTERM");
  }
}

const chosen = steps.filter((s) => s.when);
if (!all) console.log(`${changed.length} arquivos mudados desde origin/main.`);
if (chosen.length === 0) {
  console.log("Nada a conferir.");
  process.exit(0);
}
for (const step of chosen) console.log(`  · ${step.name}`);
if (planOnly) process.exit(0);

const started = performance.now();
for (const step of chosen) {
  const t = performance.now();
  console.log(`\n── ${step.name}`);
  const status =
    typeof step.run === "function"
      ? await step.run()
      : spawnSync(step.run, { cwd: ROOT, shell: true, stdio: "inherit" }).status;
  const s = ((performance.now() - t) / 1000).toFixed(1);
  if (status !== 0) {
    console.error(`\nFalhou: ${step.name} (${s} s). O resto não rodou.`);
    process.exit(1);
  }
  console.log(`   ok em ${s} s`);
}
console.log(`\nTudo certo em ${((performance.now() - started) / 1000).toFixed(1)} s.`);
