/**
 * robots.txt as RFC 9309 and Google's reading of it describe (sources
 * `rfc9309`, `google-robots-txt`): one group per crawler, the groups that name
 * it merged, `*` only when none names it; the longest matching rule wins and,
 * between an allow and a disallow of the same length, the allow. Paths are
 * case-sensitive, compared percent-encoded; `*` matches anything and `$`
 * anchors the end; `/robots.txt` itself is always allowed; Google reads at
 * most 500 KiB. Ported from flyee.club's search-presence (robots.mjs).
 */

export const ROBOTS_MAX_BYTES = 500 * 1024;

const AGENT_KEYS = new Set(["user-agent", "useragent", "user agent"]);
/** Google accepts these misspellings of "disallow" (google-robots-txt). */
const DISALLOW_KEYS = new Set(["disallow", "dissallow", "dissalow", "disalow", "diasllow", "disallaw"]);
const ALLOW_KEYS = new Set(["allow"]);
const SITEMAP_KEYS = new Set(["sitemap", "site-map"]);
/** Lines that declare how AI may use the content: drafts the app records and never interprets. */
const PREFERENCE_KEYS = new Set(["content-usage", "content-signal"]);

export type RobotsRule = { type: "allow" | "disallow"; path: string };
export type RobotsGroup = { agents: string[]; rules: RobotsRule[] };
export type ParsedRobots = {
  groups: RobotsGroup[];
  sitemaps: string[];
  preferences: string[];
  ignored: number;
  truncated: boolean;
};
export type RobotsDecision = { allowed: boolean; rule: RobotsRule | null; via: string | null };

/** Percent-encodes what is outside US-ASCII and writes every escape in upper case, as both sides must be compared. */
function canonicalPath(text: string): string {
  let out = "";
  for (const char of String(text)) {
    out += (char.codePointAt(0) ?? 0) > 0x7e ? encodeURIComponent(char) : char;
  }
  return out.replace(/%[0-9a-f]{2}/gi, (escape) => escape.toUpperCase());
}

/** The product token of a user-agent line: up to the first space or slash, lower case. */
function tokenOf(value: string): string {
  return (String(value).trim().split(/[\s/]/)[0] ?? "").toLowerCase();
}

export function parseRobots(text: string, { maxBytes = ROBOTS_MAX_BYTES }: { maxBytes?: number } = {}): ParsedRobots {
  let body = String(text ?? "");
  let truncated = false;
  const encoded = new TextEncoder().encode(body);
  if (encoded.byteLength > maxBytes) {
    body = new TextDecoder("utf-8").decode(encoded.subarray(0, maxBytes));
    truncated = true;
  }
  body = body.replace(/^\uFEFF/, "");
  const groups: RobotsGroup[] = [];
  const sitemaps: string[] = [];
  const preferences: string[] = [];
  let current: RobotsGroup | null = null;
  let lastWasAgent = false;
  let ignored = 0;
  for (const rawLine of body.split(/\r\n|\r|\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;
    const colon = line.indexOf(":");
    if (colon <= 0) {
      ignored += 1;
      continue;
    }
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (AGENT_KEYS.has(key)) {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      const token = tokenOf(value);
      if (token) current.agents.push(token);
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (SITEMAP_KEYS.has(key)) {
      if (value) sitemaps.push(value);
      continue;
    }
    if (PREFERENCE_KEYS.has(key)) {
      preferences.push(`${line.slice(0, colon).trim()}: ${value}`);
      continue;
    }
    if (DISALLOW_KEYS.has(key) || ALLOW_KEYS.has(key)) {
      if (!current) {
        ignored += 1;
        continue;
      }
      // An empty disallow allows everything: it adds no rule.
      if (!value) continue;
      current.rules.push({ type: ALLOW_KEYS.has(key) ? "allow" : "disallow", path: canonicalPath(value) });
      continue;
    }
    ignored += 1;
  }
  return { groups, sitemaps, preferences, ignored, truncated };
}

/**
 * The rules one crawler follows: every group that names its token, merged;
 * else the `fallback` crawler's groups (Applebot follows Googlebot's when
 * nothing names it); else the `*` groups. `via` says which: `own`,
 * `fallback:<token>`, `*`, or null when nothing applies.
 */
export function rulesFor(
  robots: ParsedRobots,
  token: string,
  { fallback = null }: { fallback?: string | null } = {},
): { rules: RobotsRule[]; via: string | null } {
  const want = String(token).toLowerCase();
  const pick = (name: string) => robots.groups.filter((group) => group.agents.includes(name));
  let matched = pick(want);
  let via: string | null = matched.length ? "own" : null;
  if (!matched.length && fallback) {
    matched = pick(String(fallback).toLowerCase());
    if (matched.length) via = `fallback:${fallback}`;
  }
  if (!matched.length) {
    matched = pick("*");
    if (matched.length) via = "*";
  }
  return { rules: matched.flatMap((group) => group.rules), via };
}

function matcherOf(pattern: string): RegExp {
  const anchored = pattern.endsWith("$");
  const body = anchored ? pattern.slice(0, -1) : pattern;
  const source = body
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${source}${anchored ? "$" : ""}`);
}

/**
 * Whether `token` may fetch `path` (the path and query of an address).
 * Answers the rule that decided, so the report can show it as evidence.
 */
export function allowed(
  robots: ParsedRobots,
  token: string,
  path: string,
  options: { fallback?: string | null } = {},
): RobotsDecision {
  const target = canonicalPath(path || "/");
  if (target === "/robots.txt") return { allowed: true, rule: null, via: null };
  const { rules, via } = rulesFor(robots, token, options);
  let best: RobotsRule | null = null;
  for (const rule of rules) {
    if (!matcherOf(rule.path).test(target)) continue;
    const length = rule.path.length;
    if (
      !best ||
      length > best.path.length ||
      (length === best.path.length && rule.type === "allow" && best.type === "disallow")
    )
      best = rule;
  }
  return { allowed: !best || best.type === "allow", rule: best, via };
}
