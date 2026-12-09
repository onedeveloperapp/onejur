// The measurements read apps/web/.env.local by name and never print a value (docs/PLANO.md 13.1).
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../db/lib.mjs";

export function readEnv(name) {
  const file = path.join(ROOT, "apps", "web", ".env.local");
  const line = fs.existsSync(file)
    ? fs
        .readFileSync(file, "utf8")
        .split(/\r?\n/u)
        .find((l) => l.trim().startsWith(`${name}=`))
    : null;
  const value = line
    ? line
        .slice(line.indexOf("=") + 1)
        .trim()
        .replace(/^["']|["']$/gu, "")
    : "";
  if (!value) throw new Error(`${name} is empty in apps/web/.env.local.`);
  return value;
}

export const hostOf = (url) => {
  try {
    return new URL(url).hostname;
  } catch {
    return "(unreadable address)";
  }
};

export const pct = (values, p) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
};

/** The class of a failure without its message, which may carry an address. */
export const safeError = (error) => (error?.code ? String(error.code) : "an error (message withheld)");
