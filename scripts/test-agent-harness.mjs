#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const hooksRoot = join(repoRoot, ".claude", "hooks");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function runHook(name, input) {
  const result = spawnSync(process.execPath, [join(hooksRoot, name)], {
    cwd: repoRoot,
    encoding: "utf8",
    input: JSON.stringify(input),
  });
  assert(result.status === 0, `${name} exited with ${result.status}: ${result.stderr}`);
  return result.stdout ? JSON.parse(result.stdout) : null;
}

const codexBase = {
  cwd: repoRoot,
  hook_event_name: "PreToolUse",
  model: "codex-harness-test",
};

const marketingPatch = [
  "*** Begin Patch",
  "*** Update File: apps/web/src/domains/site/views/home/hero.tsx",
  "*** End Patch",
].join("\n");
const marketingCodex = runHook("marketing-guard.mjs", {
  ...codexBase,
  tool_input: { command: marketingPatch },
});
assert(marketingCodex?.systemMessage?.includes("marketing-page"), "Codex marketing guard did not fire");
// The site domain's door (F8, docs/PLANO.md 5.1) is what the guard lists for composing a page.
const siteDoor = join(repoRoot, "apps", "web", "src", "domains", "site", "index.ts");
if (existsSync(siteDoor)) {
  assert(marketingCodex.systemMessage.includes("THE SITE DOMAIN'S DOOR"), "The site's door was not listed");
} else {
  console.log("skipped: the site door check (no site domain before F8)");
}

const marketingClaude = runHook("marketing-guard.mjs", {
  cwd: repoRoot,
  hook_event_name: "PreToolUse",
  tool_input: { file_path: join(repoRoot, "apps/web/src/app/(site)/page.tsx") },
});
assert(
  marketingClaude?.hookSpecificOutput?.additionalContext?.includes("marketing-page"),
  "Claude marketing guard compatibility failed",
);

const mixedPatch = [
  "*** Begin Patch",
  "*** Update File: apps/web/src/domains/site/views/home/hero.tsx",
  "*** Update File: apps/web/src/app/(app)/(casca)/settings/page.tsx",
  "*** End Patch",
].join("\n");
const productCodex = runHook("product-screen-guard.mjs", {
  ...codexBase,
  tool_input: { command: mixedPatch },
});
assert(productCodex?.systemMessage?.includes("product-screen"), "Codex product guard did not fire");
// Every folder of a product screen fires it, the site alone does not (the guard once looked for the old platform's
// screen folder, which never existed here, and fired on no screen from F1 to F11).
for (const screen of [
  "apps/web/src/app/(app)/(casca)/casos/page.tsx",
  "apps/web/src/app/(cliente)/c/[token]/page.tsx",
  "apps/web/src/domains/equipe/views/vagas-quadro.tsx",
  "apps/web/src/ui/card.tsx",
]) {
  const fired = runHook("product-screen-guard.mjs", {
    cwd: repoRoot,
    hook_event_name: "PreToolUse",
    tool_input: { file_path: join(repoRoot, screen) },
  });
  assert(
    fired?.hookSpecificOutput?.additionalContext?.includes("product-screen"),
    `Product guard did not fire on ${screen}`,
  );
}
const siteOnly = runHook("product-screen-guard.mjs", {
  cwd: repoRoot,
  hook_event_name: "PreToolUse",
  tool_input: { file_path: join(repoRoot, "apps/web/src/app/(site)/page.tsx") },
});
assert(!siteOnly?.hookSpecificOutput, "Product guard fired on the public site");

const lintPath = "apps/web/src/domains/site/views/__harness_probe__.tsx";
const lintCodex = runHook("marketing-lint.mjs", {
  ...codexBase,
  hook_event_name: "PostToolUse",
  tool_input: {
    command: `*** Begin Patch\n*** Add File: ${lintPath}\n*** End Patch`,
    content: 'export const probe = "#fff";',
  },
});
assert(lintCodex?.systemMessage?.includes("[raw-color]"), "Codex marketing lint did not report a violation");

const lintClaude = runHook("marketing-lint.mjs", {
  cwd: repoRoot,
  hook_event_name: "PostToolUse",
  tool_input: {
    file_path: join(repoRoot, lintPath),
    content: 'export const probe = "#fff";',
  },
});
assert(lintClaude?.decision === "block", "Claude marketing lint compatibility failed");

const productLintPath = "apps/web/src/app/(app)/(casca)/__harness_probe__/page.tsx";
const productViolation = [
  'const color = "#fff";',
  "export default function Probe() {",
  "  return <IconButton onClick={() => null}>x</IconButton>;",
  "}",
].join("\n");
const productLintCodex = runHook("product-lint.mjs", {
  ...codexBase,
  hook_event_name: "PostToolUse",
  tool_input: {
    command: `*** Begin Patch\n*** Add File: ${productLintPath}\n*** End Patch`,
    content: productViolation,
  },
});
assert(productLintCodex?.systemMessage?.includes("[raw-color]"), "Codex product lint missed the raw color");
assert(
  productLintCodex.systemMessage.includes("[a11y-icon-button]"),
  "Codex product lint missed the unnamed IconButton",
);

const productLintClaude = runHook("product-lint.mjs", {
  cwd: repoRoot,
  hook_event_name: "PostToolUse",
  tool_input: {
    file_path: join(repoRoot, productLintPath),
    content: productViolation,
  },
});
assert(productLintClaude?.decision === "block", "Claude product lint compatibility failed");

const productLintAdvisory = runHook("product-lint.mjs", {
  cwd: repoRoot,
  hook_event_name: "PostToolUse",
  tool_input: {
    file_path: join(repoRoot, productLintPath),
    content: 'load().catch(() => setRows([]));\nexport const f = <TextField name="cpf" />;',
  },
});
assert(
  productLintAdvisory?.hookSpecificOutput?.additionalContext?.includes("[error-as-empty?]") &&
    productLintAdvisory.hookSpecificOutput.additionalContext.includes("[semantic-field?]") &&
    !productLintAdvisory?.decision,
  "Product lint advisory path failed",
);

const productLintFieldCatalog = runHook("product-lint.mjs", {
  cwd: repoRoot,
  hook_event_name: "PostToolUse",
  tool_input: {
    file_path: join(repoRoot, "apps/web/src/components/product/fields/__probe__.tsx"),
    content: 'export const f = <TextField name="cpf" />;',
  },
});
assert(productLintFieldCatalog === null, "Product lint flagged the field catalog itself");

const productLintMarketing = runHook("product-lint.mjs", {
  cwd: repoRoot,
  hook_event_name: "PostToolUse",
  tool_input: {
    file_path: join(repoRoot, "apps/web/src/app/[locale]/(marketing)/page.tsx"),
    content: 'const color = "#fff";',
  },
});
assert(productLintMarketing === null, "Product lint fired for a marketing file");

const unrelated = runHook("marketing-guard.mjs", {
  ...codexBase,
  tool_input: { command: "*** Begin Patch\n*** Update File: README.md\n*** End Patch" },
});
assert(unrelated === null, "Marketing guard fired for an unrelated file");

const harnessSync = runHook("harness-sync.mjs", {
  ...codexBase,
  hook_event_name: "PostToolUse",
  tool_input: { command: "*** Begin Patch\n*** Update File: CLAUDE.md\n*** End Patch" },
});
assert(harnessSync === null, "Shared harness synchronization failed");

console.log("Claude/Codex harness tests passed.");
