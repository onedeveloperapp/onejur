#!/usr/bin/env node
/**
 * PostToolUse lint for the marketing layer — the deterministic half of the
 * quality system (the PreToolUse guard reminds BEFORE writing; this checks
 * the RESULT after every Write/Edit, Lovable-style "adherence enforcement").
 *
 * Hard violations (token bypasses, library bypasses) come back as mandatory
 * hook feedback so the agent fixes them immediately; heuristic findings
 * (possible hardcoded copy, unregistered routes) come back as advisories.
 *
 * Cross-platform: pure Node (present in every derived project), no shell.
 * It must NEVER crash a tool call: any internal error exits silently.
 */

import { readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";

import { extractToolPaths, isCodexHook, normalizeToolPath, resolveToolPath } from "./lib/tool-paths.mjs";

const LINTABLE = /\.(tsx|ts|jsx|js|css)$/;

/** Tailwind's default palette — off-system here (tokens use primary/secondary/accent-N/grey). */
const TW_DEFAULT_PALETTE =
  /(?:^|[\s"'`:])(?:bg|text|border|from|to|via|fill|stroke|ring|decoration|outline|caret)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/;

/** Arbitrary values on spacing/size/type/color utilities, unless they reference a token var. */
const ARBITRARY_UTILITY =
  /(?:^|[\s"'`:])-?(?:(?:p|m)(?:x|y|t|b|l|r|s|e)?|gap(?:-[xy])?|space-[xy]|text|leading|tracking|w|h|size|max-w|min-w|max-h|min-h|top|left|right|bottom|inset(?:-x|-y)?|rounded(?:-\w+)?|bg|border(?:-[a-z]+)?|shadow|ring)-\[(?!var\(--)([^\]]*)\]/;

/** Values that are layout facts, not stealth design tokens (pure viewport units, var()-based calc). */
const ARBITRARY_ALLOWED = /^(?:\d+(?:\.\d+)?(?:d|s|l)?v[hw]|calc\(.*var\(--.*\))$/;

const RAW_HEX = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})(?![\w-])/;
const RAW_COLOR_FN = /\b(?:rgba?|oklch)\s*\(/;
const RAW_HSL = /\bhsla?\(\s*(?!var\()/;
const ICON_LIB_IMPORT = /from\s+["'](?:lucide-react|react-icons|@tabler\/icons|@mui\/icons-material)/;
/**
 * The heading face (Urbanist, as on MedChina's clinical-source home since
 * 2026-10-26) is set heavy: ExtraBold on the display scale, Bold below it. In
 * a light weight a small heading reads as body text beside the Mulish.
 */
const HEADING_FACE = /\bfont-(?:heading|display)\b/;
const SMALL_TEXT_SIZE = /(?:^|[\s"'`:])text-(?:xs|sm|base|lg|xl|2xl|3xl)\b/;
const LIGHT_WEIGHT = /\bfont-(?:thin|extralight|light|normal|medium)\b/;
/** JSX text node with 3+ words and no expression — likely copy that belongs in i18n. */
const JSX_TEXT = />\s*([A-Za-zÀ-ÿ][^<>{}]*?\s+\S+\s+\S+[^<>{}]*?)\s*</;
const ATTR_TEXT = /\b(?:alt|aria-label|placeholder)=["'][A-Za-zÀ-ÿ][^"']+["']/;

/** Nothing is exempt from the visual checks but the social card's route below. */
const COPY_FILE_PATTERNS = [];

/**
 * Open Graph / Twitter card routes — exempt for a different reason than the
 * Landing DS, which is why they are not in that list.
 *
 * These files are not pages and not CSS: Next renders them through Satori into
 * a PNG on the server, where there is no document, no stylesheet and no CSS
 * custom properties. `hsl(var(--token))` resolves to nothing there and
 * `next/image` cannot run at all — the token rule still holds, but the values
 * arrive CONCRETE through the `hsl()` helper of @onejur/design-tokens, which is
 * indistinguishable from a hardcoded colour to a line-by-line check.
 */
const SATORI_IMAGE_PATTERN = /\/(opengraph|twitter)-image\.tsx$/;

/** The public pages: app/(site)/** (one language, no prefix; .claude/rules/marketing.md). */
const MARKETING_PAGES = /\/app\/\(site\)\//;

function lint(filePath, content) {
  const p = filePath.replace(/\\/g, "/");
  const isPage = MARKETING_PAGES.test(p);
  const file = basename(p);
  const isExempt = COPY_FILE_PATTERNS.some((pattern) => pattern.test(p)) || SATORI_IMAGE_PATTERN.test(p);
  const violations = [];
  const advisories = [];
  const lines = content.split(/\r?\n/);

  lines.forEach((line, i) => {
    const at = `line ${i + 1}`;
    if (!isExempt) {
      if (RAW_HEX.test(line))
        violations.push(
          `[raw-color] ${at}: hex literal — colors come from tokens (hsl(var(--token)) / token Tailwind classes).`,
        );
      if (RAW_COLOR_FN.test(line)) violations.push(`[raw-color] ${at}: rgb()/oklch() literal — use hsl(var(--token)).`);
      if (RAW_HSL.test(line))
        violations.push(`[raw-color] ${at}: hsl() with raw values — only hsl(var(--token) / alpha) is allowed.`);
      if (TW_DEFAULT_PALETTE.test(line))
        violations.push(
          `[raw-color] ${at}: Tailwind default-palette class — use the token classes (primary/secondary/accent-1..4/grey-*).`,
        );
      const arb = line.match(ARBITRARY_UTILITY);
      // Any arbitrary value that RESOLVES THROUGH A TOKEN — bg-[hsl(var(--vg)/0.2)],
      // w-[calc(var(--x)*2)] — is the sanctioned escape hatch, not a bypass.
      if (arb && !ARBITRARY_ALLOWED.test(arb[1]) && !arb[1].includes("var(--"))
        violations.push(
          `[arbitrary-value] ${at}: "${arb[0].trim()}" — spacing/size/type come from the marketing tokens or the fluid display scale (text-display-*), never per-page arbitrary values.`,
        );
      if (ICON_LIB_IMPORT.test(line))
        violations.push(
          `[icon-import] ${at}: direct icon-library import — marketing imports icons only via @/icons/nexture/ni-* (see .claude/rules/icons.md).`,
        );
      if (HEADING_FACE.test(line) && SMALL_TEXT_SIZE.test(line) && LIGHT_WEIGHT.test(line))
        advisories.push(
          `[heading-weight] ${at}: a heading below the display scale in a light weight — the heading face is set Bold below the display scale and ExtraBold on text-display-*. Use font-bold here (docs/DESIGN.md, "Display type").`,
        );
    }
    if (isPage && !isExempt) {
      const text = line.match(JSX_TEXT);
      if (text)
        advisories.push(
          `[hardcoded-copy?] ${at}: JSX text "${text[1].slice(0, 60)}" — the site's copy goes through the site domain's catalog (apps/web/src/domains/site/messages.pt-BR.json).`,
        );
      if (ATTR_TEXT.test(line))
        advisories.push(
          `[hardcoded-copy?] ${at}: literal alt/aria-label/placeholder — say it through the site domain's catalog.`,
        );
    }
  });

  if (/from\s+["']@?gsap/.test(content))
    violations.push(`[gsap] GSAP imported — the site's motion is CSS only (.claude/rules/marketing.md).`);

  if (file !== "json-ld.tsx" && /application\/ld\+json/.test(content))
    violations.push(
      `[seo-jsonld] hand-written ld+json script — structured data goes through the site domain's JsonLd (domains/site/views/json-ld.tsx).`,
    );

  if (isPage && file === "page.tsx" && !/domains\/site\/index\.ts/.test(content))
    violations.push(
      `[library-bypass] public page with no import of the site domain's door (domains/site/index.ts) — pages compose Section/SectionHeader and the site's components, never raw layout.`,
    );

  // Imagery advisories (never block — imagery is a judgment call).
  if (!isExempt && /<img[\s>]/.test(content))
    advisories.push(`[raw-img] a raw <img> tag — use next/image for sizing, format and lazy loading.`);
  if (/from\s+["']next\/image["']/.test(content) && !/\bsizes=/.test(content))
    advisories.push(
      `[image-sizes] next/image used without a sizes= prop — add one so the browser fetches a sensibly sized webp/avif (LCP).`,
    );

  // A new public page enters the sitemap, or is named in its comment as noindex.
  if (isPage && file === "page.tsx" && p.includes("/src/app/")) {
    const route = routeFromPath(p);
    if (route) {
      const webRoot = p.slice(0, p.indexOf("/src/app/"));
      const prefix = "/" + route.split("/")[0];
      const sitemap = tryRead(join(webRoot, "src", "app", "sitemap.ts"));
      if (sitemap && !sitemap.includes(prefix))
        advisories.push(
          `[route] ${prefix} not found in src/app/sitemap.ts — an indexed page enters the sitemap; a noindex one is named in its exclusion comment.`,
        );
    }
  }

  return { violations, advisories };
}

/** app/(site)/contato/page.tsx → "contato"; the home ("") returns null. */
function routeFromPath(p) {
  const rel = p.split(MARKETING_PAGES)[1];
  if (!rel) return null;
  const segments = dirname(rel)
    .split("/")
    .filter((s) => s && s !== "." && !s.startsWith("("));
  return segments.length ? segments.join("/") : null;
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
      const isMarketing = MARKETING_PAGES.test(p) || /\/domains\/site\/views\//.test(p);
      if (!isMarketing || !LINTABLE.test(p)) continue;

      // PostToolUse: the file is already on disk — lint the real result.
      const filePath = resolveToolPath(input, toolPath);
      const content = tryRead(filePath) ?? String(input?.tool_input?.content ?? "");
      if (!content) continue;

      const result = lint(filePath, content);
      if (result.violations.length || result.advisories.length) {
        const displayPath = p.slice(p.indexOf("apps/") >= 0 ? p.indexOf("apps/") : 0);
        findings.push({ ...result, header: `MARKETING LINT — ${displayPath}` });
      }
    }

    if (!findings.length) process.exit(0);

    const hardFindings = findings.filter(({ violations }) => violations.length);
    if (hardFindings.length) {
      const reason = [
        "MARKETING LINT: the write breaks the marketing contract. Fix these NOW, then continue:",
        ...hardFindings.flatMap(({ header, violations, advisories }) => [
          header,
          ...violations.map((violation, index) => `${index + 1}. ${violation}`),
          ...(advisories.length ? ["Also check:", ...advisories.map((advisory) => `- ${advisory}`)] : []),
        ]),
        "Rules: .claude/rules/marketing.md + the marketing-page skill.",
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
