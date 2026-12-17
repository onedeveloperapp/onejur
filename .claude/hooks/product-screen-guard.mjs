#!/usr/bin/env node
/**
 * PreToolUse guard for the authenticated app (product screens).
 *
 * Fires on every Write/Edit/MultiEdit of a product screen (`isProductScreenPath`:
 * the logged area, the link pages, the domains' views, the kit), injecting a non-blocking reminder so the
 * `product-screen` skill applies to NEW screens, EDITS and added sections
 * alike — the default drift into CRUD tables never gets a free pass.
 *
 * It also names the kit's components (apps/web/src/ui), so every generation
 * knows which shared component already covers the shape being written.
 * Without it, reviews keep discovering the same class of defect: a series,
 * a ratio or a counter set rendered as a sentence, while the component for
 * it sits unused in the repo.
 *
 * Marketing paths are excluded: they have their own guard.
 * Cross-platform: pure Node, no shell.
 */

import { readdirSync } from "node:fs";
import { join } from "node:path";

import { extractToolPaths, isCodexHook, isProductScreenPath } from "./lib/tool-paths.mjs";

function kitDigest(cwd) {
  try {
    const names = readdirSync(join(cwd, "apps", "web", "src", "ui"))
      .filter((name) => name.endsWith(".tsx") && !name.includes(".test."))
      .map((name) => name.replace(/\.tsx$/, ""));
    if (!names.length) return "";
    return `5. THE KIT (apps/web/src/ui) — check the shape against it BEFORE writing markup; a series, a ratio, a share or a counter set rendered as a sentence is a defect, and what the kit lacks is added to the kit, never improvised on a page: ${names.join(", ")}.`;
  } catch {
    return ""; // Kit unreadable — the reminder still stands on its own.
  }
}

let raw = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => (raw += chunk));
process.stdin.on("end", () => {
  let input = {};
  try {
    input = JSON.parse(raw || "{}");
  } catch {
    process.exit(0); // Malformed payload — never block a tool call.
  }

  const isProduct = extractToolPaths(input).some(isProductScreenPath);
  if (!isProduct) process.exit(0);

  const reminder = [
    "PRODUCT SCREEN — mandatory before this write/edit:",
    "1. Load the `product-screen` skill and obey it.",
    "2. GOAL, NOT TABLE: state who is on this screen, what job they came to do, and what success looks like. Do NOT default to a CRUD table of rows — a table is right only when the job really is scan/compare/manage many rows.",
    "3. Activation: a brand-new user must find a path to value (aha moment), never a blank screen. Every zero-data view uses the kit's `EmptyState` (a drawing or an icon + why + the one next action). Long setups use the kit's `SetupWizard` (progressive disclosure).",
    "4. Engagement: use completion drive (real setup or usage progress) and competence feedback. Do NOT add points, badges, leaderboards or streaks — they are documented failures and streaks carry regulatory risk.",
    "5a. OneJur's bindings of the skill (its examples, its words) are in `.claude/rules/app-ux.md`: read the rule that covers this screen.",
    kitDigest(input?.cwd ?? process.cwd()),
  ]
    .filter(Boolean)
    .join("\n");

  const output = isCodexHook(input)
    ? { systemMessage: reminder }
    : {
        hookSpecificOutput: { hookEventName: "PreToolUse", additionalContext: reminder },
      };

  process.stdout.write(JSON.stringify(output));
  process.exit(0);
});
