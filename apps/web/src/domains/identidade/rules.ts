// The pure rules of the door (parity ID-001, ID-004, ID-018, ID-025): what a name and a password must be, how an
// invited address is shown, where a person may be sent after signing in, and where the gate sends each viewer. No
// database, no service: tested alone.
import type { Viewer } from "../../infra/db.ts";

/** A name of three letters or more (parity ID-001). */
export function nameOk(name: string): boolean {
  return name.trim().length >= 3 && name.trim().length <= 120;
}

export type PasswordRule = "length" | "upper" | "lower" | "symbol";

/** What a password still lacks (parity ID-001, ID-006): 8 characters or more, upper case, lower case and a symbol. */
export function passwordMissing(password: string): PasswordRule[] {
  const missing: PasswordRule[] = [];
  if ([...password].length < 8) missing.push("length");
  if (!/\p{Lu}/u.test(password)) missing.push("upper");
  if (!/\p{Ll}/u.test(password)) missing.push("lower");
  if (!/[^\p{L}\p{N}\s]/u.test(password)) missing.push("symbol");
  return missing;
}

/**
 * An address as an invitation's page shows it (parity ID-002, ID-018): the first letter of the name and the whole
 * domain, so the person knows it is theirs and nobody reads it whole from the link.
 */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at < 1) return "•••";
  const name = email.slice(0, at);
  return `${name[0]}${"•".repeat(Math.min(Math.max(name.length - 1, 3), 8))}${email.slice(at)}`;
}

/** Where a person goes after signing in: only a path of this app (parity ID-004), never another site. */
export function safeNext(next: string | null | undefined, fallback = "/inicio"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if ([...next].some((char) => char.charCodeAt(0) < 0x20)) return fallback;
  return next;
}

/**
 * Where the gate sends a viewer who cannot see the logged area yet (parity ID-025; D3): signed out to sign in, a
 * factor to use to its challenge (back to where they were), a factor to register to its page, a person in no firm to
 * start (an operator to the console); a legal text not accepted yet to its page, before anything else (parity ID-A01);
 * and a setup never answered to itself, in place of the home. The gate is guidance; the fence is the database.
 */
export function gateFor(
  viewer: (Pick<Viewer, "code" | "operator"> & Partial<Pick<Viewer, "setup" | "terms_due">>) | null,
  path: string,
): string | null {
  if (!viewer) return null;
  if (viewer.terms_due) return `/aceite?next=${encodeURIComponent(safeNext(path))}`;
  switch (viewer.code) {
    case "ok":
      // A setup never answered opens in place of the home (parity ID-027, ID-029); every other page stays reachable.
      return viewer.setup && path.split("?")[0] === "/inicio" ? "/configurar" : null;
    case "no_session":
    case "session_ended":
      return "/entrar";
    case "factor_due":
      return `/entrar/fator?next=${encodeURIComponent(safeNext(path))}`;
    case "factor_missing":
      return "/fator";
    case "no_firm":
      return viewer.operator ? "/admin" : "/comecar";
  }
}

/** What a person may do to a row of the team (parity ID-019), so the screen offers only that; the database decides. */
export interface TeamActions {
  /** Change the row's function. */
  function: boolean;
  /** Make the row an admin or a member. */
  role: boolean;
  /** Take the row out of the firm. */
  remove: boolean;
  /** Hand the firm to the row. */
  transfer: boolean;
  /** Leave the firm (the reader's own row). */
  leave: boolean;
}

export function teamActions(
  mine: "owner" | "admin" | "member",
  row: { role: "owner" | "admin" | "member"; is_me: boolean },
): TeamActions {
  const manages = mine === "owner" || mine === "admin";
  const overRow = mine === "owner" || (mine === "admin" && (row.is_me || row.role === "member"));
  return {
    function: manages && overRow,
    role: mine === "owner" && row.role !== "owner",
    remove: manages && !row.is_me && row.role !== "owner" && (mine === "owner" || row.role === "member"),
    transfer: mine === "owner" && !row.is_me,
    leave: row.is_me && row.role !== "owner",
  };
}

export type Browser = "edge" | "opera" | "samsung" | "chrome" | "firefox" | "safari";
export type System = "windows" | "iphone" | "ipad" | "android" | "chromeos" | "macos" | "linux";

/**
 * The browser and the system a sign-in came from, read from the agent the sign-in service kept (parity ID-014,
 * OP-022), so a person tells their own entries apart: "Chrome no Windows". The order matters: Edge, Opera and Samsung
 * Internet carry "Chrome" in their agent too, and Chrome carries "Safari"; an iPhone carries "Mac OS X". What it does
 * not know is null, never a guess.
 */
export function deviceOf(agent: string | null | undefined): { browser: Browser | null; system: System | null } {
  const a = agent ?? "";
  const browser: Browser | null = /Edg(e|A|iOS)?\//u.test(a)
    ? "edge"
    : /OPR\/|Opera/u.test(a)
      ? "opera"
      : /SamsungBrowser\//u.test(a)
        ? "samsung"
        : /Chrome\/|CriOS\//u.test(a)
          ? "chrome"
          : /Firefox\/|FxiOS\//u.test(a)
            ? "firefox"
            : /Safari\//u.test(a) && /Version\//u.test(a)
              ? "safari"
              : null;
  const system: System | null = /Windows NT/u.test(a)
    ? "windows"
    : /iPhone|iPod/u.test(a)
      ? "iphone"
      : /iPad/u.test(a)
        ? "ipad"
        : /Android/u.test(a)
          ? "android"
          : /CrOS/u.test(a)
            ? "chromeos"
            : /Macintosh|Mac OS X/u.test(a)
              ? "macos"
              : /Linux/u.test(a)
                ? "linux"
                : null;
  return { browser, system };
}
