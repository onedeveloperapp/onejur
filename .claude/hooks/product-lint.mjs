#!/usr/bin/env node
/**
 * PostToolUse lint for the product layer (authenticated app) — the
 * deterministic half of the product quality system, the sibling of
 * marketing-lint.mjs (the PreToolUse guard reminds BEFORE writing; this
 * checks the RESULT after every Write/Edit).
 *
 * Born from a derived-project UX audit: the recurring, machine-checkable
 * failures were hardcoded theme values, unnamed icon buttons/switches
 * (a11y), errors silently rendered as empty states, swallowed promise
 * failures and native confirm() on destructive actions.
 *
 * Hard violations (token bypasses, unnamed controls, GSAP in product code)
 * come back as mandatory hook feedback so the agent fixes them immediately;
 * heuristic findings (error-as-empty, hardcoded copy) come back as advisories.
 *
 * Cross-platform: pure Node (present in every derived project), no shell.
 * It must NEVER crash a tool call: any internal error exits silently.
 */

import { readFileSync } from "node:fs";

import {
  extractToolPaths,
  isCodexHook,
  isProductScreenPath,
  normalizeToolPath,
  resolveToolPath,
} from "./lib/tool-paths.mjs";

const LINTABLE = /\.(tsx|ts|jsx|js|css)$/;

/**
 * Files that paint images, not the app's interface: the arts and the firm's static site take the firm's own palette,
 * and a photo or a logo is drawn on a canvas. Their colours are data, so the raw-colour rule does not read them.
 */
const PAINTS_IMAGES = [
  /\/domains\/marketing\/views\/(?:art-[\w-]+|site-facts)\.ts$/,
  /\/app\/_conta\/photo-prepare\.ts$/,
  /\/app\/\(cliente\)\/frame\.tsx$/,
];

const RAW_HEX = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})(?![\w-])/;
const RAW_COLOR_FN = /\b(?:rgba?|oklch)\s*\(/;
const RAW_HSL = /\bhsla?\(\s*(?!var\()/;
/** JSX text node with 3+ words and no expression — likely copy that belongs in i18n. */
const JSX_TEXT = />\s*([A-Za-zÀ-ÿ][^<>{}]*?\s+\S+\s+\S+[^<>{}]*?)\s*</;
/** `.catch(() => setX([]))` — a failed fetch rendered as "no data". */
const CATCH_ARROW_EMPTY = /\.catch\(\s*(?:\(\s*\w*\s*\)|\w+)?\s*=>\s*set[A-Z]\w*\(\s*(?:\[\]|null|""|'')\s*\)/;
/** try/catch that only resets state to empty — same failure, statement form. */
const CATCH_BLOCK_EMPTY =
  /\bcatch\s*(?:\([^)]*\)\s*)?\{[^{}]{0,200}?set[A-Z]\w*\(\s*(?:\[\]|null|""|'')\s*\)[^{}]{0,80}?\}/;
/** Swallowed failures: empty catch block / no-op .catch. */
const CATCH_SWALLOWED = /\bcatch\s*(?:\([^)]*\)\s*)?\{\s*\}|\.catch\(\s*\(\s*\)\s*=>\s*\{\s*\}\s*\)/;
const NATIVE_CONFIRM = /\bwindow\.(?:confirm|alert)\s*\(|(?<![.\w])confirm\s*\(/;
/** Card-ish chrome hand-written onto a generic container. */
const TILE_CHROME = /\brounded-(?:lg|xl|2xl|3xl)\b/;
const TILE_SURFACE = /\bborder\b|\bbg-background-paper\b|\bshadow-/;

/**
 * Find every `<TagName ...>` opening tag, tolerant of multi-line attributes,
 * arrow functions (`=>`) and nested braces inside attribute expressions.
 */
function scanOpeningTags(content, tagName) {
  const tags = [];
  const re = new RegExp(`<${tagName}\\b`, "g");
  let match;
  while ((match = re.exec(content))) {
    let i = match.index + match[0].length;
    let depth = 0;
    while (i < content.length) {
      const ch = content[i];
      if (ch === "{") depth++;
      else if (ch === "}") depth--;
      else if (ch === ">" && depth <= 0 && content[i - 1] !== "=") break;
      i++;
    }
    tags.push({ index: match.index, tag: content.slice(match.index, i + 1) });
  }
  return tags;
}

function lineOf(content, index) {
  return content.slice(0, index).split(/\r?\n/).length;
}

function hasAccessibleName(tag) {
  // The kit's IconButton, Switch and Checkbox take `label` and say it to a reader themselves (src/ui).
  return /aria-label|aria-labelledby|inputProps|slotProps|\blabel=|\.\.\./.test(tag);
}

/** A file that names its own `confirm` (a function, a binding, a prop) calls that, not the browser's popup. */
const OWN_CONFIRM = /\b(?:function\s+confirm|(?:const|let|var)\s+confirm)\b|[{,]\s*confirm\s*[,}:]/;

/** Whether the <label> opened at `index` wraps its own control, which associates the two as htmlFor does. */
function wrapsControl(content, index) {
  const end = content.indexOf("</label>", index);
  if (end < 0) return false;
  return /<(?:input|select|textarea|Checkbox|Switch|Radio\w*|Choice\w*)\b/.test(content.slice(index + 6, end));
}

function lint(filePath, content) {
  const p = filePath.replace(/\\/g, "/");
  // The operator's console is exempt from the copy rules — the hardcoded-copy
  // advisory applies to the screens people of a firm or a client read.
  const isScreen = !/\/app\/\(app\)\/admin\//.test(p) && !/\/domains\/operador\//.test(p);
  const violations = [];
  const advisories = [];
  const lines = content.split(/\r?\n/);
  const paints = PAINTS_IMAGES.some((re) => re.test(p));

  lines.forEach((line, i) => {
    const at = `line ${i + 1}`;
    if (!paints && RAW_HEX.test(line))
      violations.push(
        `[raw-color] ${at}: hex literal — theme values come from the design tokens / MUI theme, never hardcoded in an app (CLAUDE.md golden rule).`,
      );
    if (!paints && RAW_COLOR_FN.test(line))
      violations.push(`[raw-color] ${at}: rgb()/oklch() literal — use the theme/token value.`);
    if (!paints && RAW_HSL.test(line))
      violations.push(`[raw-color] ${at}: hsl() with raw values — only hsl(var(--token) / alpha) is allowed.`);
    if (NATIVE_CONFIRM.test(line) && !(OWN_CONFIRM.test(content) && !/\bwindow\.(?:confirm|alert)\s*\(/.test(line)))
      advisories.push(
        `[native-confirm?] ${at}: window.confirm/alert — destructive or consequential actions use a real dialog that names the consequence (and offers undo where feasible), not a browser popup.`,
      );
    if (isScreen) {
      const text = line.match(JSX_TEXT);
      if (text)
        advisories.push(
          `[hardcoded-copy?] ${at}: JSX text "${text[1].slice(0, 60)}" — copy for people goes through the domain's message catalog (domains/<name>/messages.pt-BR.json, said with t() or the island's words).`,
        );
    }
  });

  if (/from\s+["']@?gsap/.test(content))
    violations.push(
      `[gsap-in-product] GSAP imported in product code — GSAP lives ONLY in marketing client components (.claude/rules/marketing.md).`,
    );

  // a11y: every icon-only button needs an accessible name.
  for (const { index, tag } of scanOpeningTags(content, "IconButton")) {
    if (!hasAccessibleName(tag))
      violations.push(
        `[a11y-icon-button] line ${lineOf(content, index)}: <IconButton> without aria-label — icon-only controls MUST have an accessible name.`,
      );
  }

  // a11y: raw <label> must be associated with its control.
  for (const { index, tag } of scanOpeningTags(content, "label")) {
    if (!/htmlFor|\.\.\./.test(tag) && !wrapsControl(content, index))
      violations.push(
        `[a11y-label] line ${lineOf(content, index)}: <label> without htmlFor — associate it with the input's id (or wrap the control).`,
      );
  }

  // Semantic data in a raw TextField — the field catalog exists for these.
  if (!/\/src\/ui\//.test(p)) {
    for (const { index, tag } of [...scanOpeningTags(content, "TextField"), ...scanOpeningTags(content, "Field")]) {
      const semantic = tag.match(/\b(?:phone|celular|whatsapp|cpf|cnpj|cep|postal|zip.?code)\b/i);
      if (semantic)
        advisories.push(
          `[semantic-field?] line ${lineOf(content, index)}: a plain field named "${semantic[0]}" — use the kit's semantic fields (src/ui: PhoneField, DocumentField, CepField) for the mask, the check digits and the CEP's address; persist onlyDigits().`,
        );
    }
  }

  // a11y: a Switch/Checkbox without a name (the kit's `label`, a wrapping <label> or FormControlLabel's control={...} names it).
  for (const tagName of ["Switch", "Checkbox"]) {
    for (const { index, tag } of scanOpeningTags(content, tagName)) {
      const before = content.slice(Math.max(0, index - 60), index);
      if (!/control=\{\s*$/.test(before) && !hasAccessibleName(tag))
        advisories.push(
          `[a11y-switch?] line ${lineOf(content, index)}: <${tagName}> with no accessible name — use the kit's control with its \`label\` (src/ui), wrap it in a <label>, or give it an aria-label.`,
        );
    }
  }

  // A component invented where the kit already has one. The audit that
  // produced this rule found a filter row built from eleven buttons with a
  // border and a radius, next to a packaged tile that existed for exactly
  // that. Nothing caught it: hand-rolled markup type-checks perfectly.
  //
  // The kit (src/ui) is the first stop, always. When nothing there fits, the
  // new component is built in the kit's visual language (tokens, radii, tones,
  // type scale) and added to the kit in the same commit — never improvised.
  if (!/\/src\/ui\//.test(p)) {
    for (const tagName of ["Box", "div"]) {
      for (const { index, tag } of scanOpeningTags(content, tagName)) {
        if (!TILE_CHROME.test(tag) || !TILE_SURFACE.test(tag)) continue;
        const interactive = /component=["']button["']|onClick=/.test(tag);
        const line = lineOf(content, index);
        if (interactive) {
          violations.push(
            `[invented-component] line ${line}: a clickable <${tagName}> with a radius and a border is a CARD written by hand. ` +
              `Use the kit's shape (src/ui: Card, ChoiceCard, NumberCard, ToggleChip for a filter) ` +
              `or add the missing one to the kit, never a one-off on a page.`,
          );
          continue;
        }
        // Not interactive: only flag it when it is presenting a headline
        // number, which is what StatTile exists for.
        if (/variant=["']h[45]["']/.test(content.slice(index, index + 600)))
          advisories.push(
            `[invented-component?] line ${line}: a bordered, rounded <${tagName}> wrapping a headline value — that is the kit's NumberCard. ` +
              `Check src/ui first; if nothing fits, add the shape to the kit instead of improvising.`,
          );
      }
    }
  }

  // Async contract: error must never render as an empty state.
  if (CATCH_ARROW_EMPTY.test(content) || CATCH_BLOCK_EMPTY.test(content))
    advisories.push(
      `[error-as-empty?] a catch resets state to empty ([], null, "") — a failed request must render an ERROR with retry, never the empty state (loading | data | empty | error+retry).`,
    );
  if (CATCH_SWALLOWED.test(content))
    advisories.push(
      `[swallowed-error?] an empty catch block — failures must surface to the user (error state / snackbar), not vanish.`,
    );

  return { violations, advisories };
}

function tryRead(path) {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return null;
  }
}

let raw = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => (raw += chunk));
process.stdin.on("end", () => {
  try {
    const input = JSON.parse(raw || "{}");
    const findings = [];

    for (const toolPath of extractToolPaths(input)) {
      const p = normalizeToolPath(toolPath);
      if (!isProductScreenPath(p) || !LINTABLE.test(p)) continue;

      // PostToolUse: the file is already on disk — lint the real result.
      const filePath = resolveToolPath(input, toolPath);
      const content = tryRead(filePath) ?? String(input?.tool_input?.content ?? "");
      if (!content) continue;

      const result = lint(filePath, content);
      if (result.violations.length || result.advisories.length) {
        const displayPath = p.slice(p.indexOf("apps/") >= 0 ? p.indexOf("apps/") : 0);
        findings.push({ ...result, header: `PRODUCT LINT — ${displayPath}` });
      }
    }

    if (!findings.length) process.exit(0);

    const hardFindings = findings.filter(({ violations }) => violations.length);
    if (hardFindings.length) {
      const reason = [
        "PRODUCT LINT: the write breaks the product contract. Fix these NOW, then continue:",
        ...hardFindings.flatMap(({ header, violations, advisories }) => [
          header,
          ...violations.map((violation, index) => `${index + 1}. ${violation}`),
          ...(advisories.length ? ["Also check:", ...advisories.map((advisory) => `- ${advisory}`)] : []),
        ]),
        "Rules: the product-screen skill + CLAUDE.md golden rules.",
      ].join("\n");

      process.stdout.write(
        JSON.stringify(isCodexHook(input) ? { systemMessage: reason } : { decision: "block", reason }),
      );
    } else {
      const context = findings
        .flatMap(({ header, advisories }) => [
          `${header} — advisory findings (verify, fix if real):`,
          ...advisories.map((advisory) => `- ${advisory}`),
        ])
        .join("\n");
      process.stdout.write(
        JSON.stringify(
          isCodexHook(input)
            ? { systemMessage: context }
            : { hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: context } },
        ),
      );
    }
    process.exit(0);
  } catch {
    process.exit(0); // Never break a tool call.
  }
});
