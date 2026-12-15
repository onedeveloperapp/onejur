// Where the journeys run (docs/PLANO.md 4.8, Jornadas): the app at E2E_BASE_URL (a local `next start` on 3201 by
// default, the staging after F9) and the database that app uses. A value is read from the process's environment first
// and then, by its name only, from apps/web/.env.local; no value is ever printed, and a missing one is named, never
// shown. With VERCEL_AUTOMATION_BYPASS_SECRET set, every request to the app carries Vercel's protection bypass.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const WEB_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/** A value of apps/web/.env.local by its name, or null. */
export function envLocal(name: string): string | null {
  const file = path.join(WEB_DIR, ".env.local");
  if (!fs.existsSync(file)) return null;
  const line = fs
    .readFileSync(file, "utf8")
    .split(/\r?\n/u)
    .find((l) => l.trim().startsWith(`${name}=`));
  if (!line) return null;
  const value = line
    .slice(line.indexOf("=") + 1)
    .trim()
    .replace(/^["']|["']$/gu, "");
  return value || null;
}

/** The process's own value under `own` first, then .env.local's under `local`; refused by name when neither has it. */
export function setting(own: string, local: string): string {
  const value = process.env[own] || envLocal(local);
  if (!value) throw new Error(`${own} is not set, and ${local} is empty in apps/web/.env.local.`);
  return value;
}

export const BASE_URL = (process.env.E2E_BASE_URL || "http://localhost:3201").replace(/\/$/u, "");
export const ORIGIN = new URL(BASE_URL).origin;

/** Vercel's protection bypass for automation (docs/PLANO.md 3.2), for the staging behind Vercel's login. */
export const BYPASS_HEADERS: Record<string, string> = process.env.VERCEL_AUTOMATION_BYPASS_SECRET
  ? {
      "x-vercel-protection-bypass": process.env.VERCEL_AUTOMATION_BYPASS_SECRET,
      "x-vercel-set-bypass-cookie": "true",
    }
  : {};

/** The paths whose page may show a secret (a password typed, the second factor's key): never photographed. */
export const SECRET_PAGES = /^\/(?:fator|entrar|senha|convite|settings\/seguranca)(?:\/|$)/u;

/** The class of a failure without its message, which may carry an address. */
export const safeError = (error: unknown): string => {
  const code = (error as { code?: unknown } | null)?.code;
  return code ? String(code) : "an error (message withheld)";
};
