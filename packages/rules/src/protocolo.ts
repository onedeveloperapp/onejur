import { normalizeMobileBr } from "@onejur/fields";

/**
 * What holds a filing package (parity TB-073; docs/PLANO.md 4.8: the old `filing_blocker`, `filing_package_hold` and
 * `mayBeAtCourt` as one rule): a package is "ready to file" only when nothing here holds it, and the case, /protocolo,
 * the batch and the court's channel read this same answer. A package that may already be at the court is never said
 * ready. Pure: the facts are handed in.
 */

export const FILING_HOLD_RULE = "protocolo-segura-v2";

/** The states of a submission of a package to a court (by the channel, OneJur's browser or the extension). */
export type SubmissionState =
  "reserved" | "sending" | "unknown" | "filed" | "refused" | "failed" | "unavailable" | "released";

/**
 * Whether a package may be at the court already: a submission sending, whose answer never came, or filed. `unavailable`
 * is only what can never have arrived (a name that does not resolve, a refused connection, a 503, a 429), and a
 * timeout, a 502, a 504 or a cut body is `unknown`, never sent again until a lawyer says the system does not have it.
 */
export function mayBeAtCourt(submissions: readonly { state: SubmissionState }[]): boolean {
  return submissions.some((s) => s.state === "sending" || s.state === "unknown" || s.state === "filed");
}

export type HoldCode =
  /** The lawsuit changed after the package was built (its claimants, lawyers, piece or court): built again. */
  | "lawsuit_changed"
  /** The petition is not issued yet. */
  | "piece_not_issued"
  /** A claimant's power of attorney is not signed yet. */
  | "power_missing"
  /** Nobody signs the lawsuit. */
  | "no_signer"
  /** The case itself holds (a pause, a refusal, a closing). */
  | "case_holds"
  /** Files of the package still to be signed where the court takes each file signed. */
  | "files_to_sign"
  /** The court's screen asks the claimant's e-mail and mobile, and the case lacks them. */
  | "contact_missing"
  /** A case of an area whose class and subject nobody confirmed. */
  | "class_unconfirmed"
  /** A case of an area with no opposing party named. */
  | "opponent_missing"
  /** The court's system OneJur named for the lawsuit, not approved by a person of the firm. */
  | "system_unapproved"
  /** A part of the package the system will not take (a file it cannot read, a page too large, a petition too large). */
  | "package_problem"
  /** May already be at the court. */
  | "may_be_at_court";

export interface HoldInput {
  /** The lawsuit's fingerprint the package was built for, and the lawsuit's now. */
  builtFor: string | null;
  lawsuitNow: string;
  pieceIssued: boolean;
  powersMissing: number;
  signers: number;
  caseHolds: boolean;
  filesToSign: number;
  contactMissing: boolean;
  /** Null where the lawsuit needs no confirmed class (not a case of an area). */
  classConfirmed: boolean | null;
  /** A case of an area with no opposing party (absent: none missing). */
  opponentMissing?: boolean;
  /** The court's system OneJur named was approved by a person, or there is none to approve (absent: approved). */
  systemApproved?: boolean;
  problems: number;
  submissions: readonly { state: SubmissionState }[];
}

/** Every reason that holds the package, in the order a person resolves them; empty is ready to file. */
export function holdOf(input: HoldInput): HoldCode[] {
  const holds: HoldCode[] = [];
  if (mayBeAtCourt(input.submissions)) holds.push("may_be_at_court");
  if (input.caseHolds) holds.push("case_holds");
  if (!input.pieceIssued) holds.push("piece_not_issued");
  if (input.powersMissing > 0) holds.push("power_missing");
  if (input.signers === 0) holds.push("no_signer");
  if (input.builtFor !== null && input.builtFor !== input.lawsuitNow) holds.push("lawsuit_changed");
  if (input.systemApproved === false) holds.push("system_unapproved");
  if (input.classConfirmed === false) holds.push("class_unconfirmed");
  if (input.opponentMissing === true) holds.push("opponent_missing");
  if (input.contactMissing) holds.push("contact_missing");
  if (input.problems > 0) holds.push("package_problem");
  if (input.filesToSign > 0) holds.push("files_to_sign");
  return holds;
}

/** What a package says, the same everywhere: ready only with nothing holding it. */
export function packageWord(built: boolean, holds: readonly HoldCode[]): "ready" | "held" | "building" {
  if (holds.length > 0) return "held";
  return built ? "ready" : "building";
}

/** The rule that finds the number of a filing whose answer was lost, in what the DJEN published (parity TB-086). */
export const LOST_NUMBER_RULE = "numero-no-djen-v1";

/** A communication of the DJEN as the rule reads it: the court, the number, the day and who it names on each side. */
export interface DjenSeen {
  court: string;
  cnj: string;
  availableOn: string;
  parties: readonly { name: string; side: "active" | "passive" | null }[];
}

/** A filing whose number is lost: its court, the day it went, who claims and who is sued. */
export interface LostFiling {
  court: string;
  sentOn: string;
  claimants: readonly string[];
  opponent: string | null;
  /** The numbers the firm's lawsuits already have: never taken again. */
  known: readonly string[];
}

/** A name as two writings of it compare: no accents, no case, single spaces. */
export function foldName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/gu, "")
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

/**
 * The number of a lost filing (parity TB-086): of the communications of the same court made available on or after the
 * day it went, those naming every claimant on the side that sues and, when the opponent is known, the opponent on the
 * side sued, with a number of 20 digits no lawsuit of the firm has. Only one such number is taken: with two candidates,
 * or none, the answer is null and a person looks. Pure.
 */
export function lostFilingNumber(filing: LostFiling, seen: readonly DjenSeen[]): string | null {
  const claimants = filing.claimants.map(foldName).filter(Boolean);
  if (claimants.length === 0) return null;
  const opponent = filing.opponent ? foldName(filing.opponent) : null;
  const known = new Set(filing.known);
  const found = new Set<string>();
  for (const c of seen) {
    if (c.court !== filing.court || c.availableOn < filing.sentOn || !/^\d{20}$/u.test(c.cnj) || known.has(c.cnj)) {
      continue;
    }
    const active = c.parties.filter((p) => p.side !== "passive").map((p) => foldName(p.name));
    const passive = c.parties.filter((p) => p.side !== "active").map((p) => foldName(p.name));
    if (!claimants.every((name) => active.includes(name))) continue;
    if (opponent && !passive.some((name) => name === opponent || name.startsWith(`${opponent} `))) continue;
    found.add(c.cnj);
  }
  return found.size === 1 ? [...found][0]! : null;
}

/** What a lawyer checks at their own computer before filing in a system with their certificate (parity TB-077). */
export const STATION_CHECKS = ["access", "signer", "validity", "authenticator"] as const;
export type StationCheck = (typeof STATION_CHECKS)[number];

/** The checks of a system: the authenticator only where the PJe asks it (its PJeOffice signs at the station). */
export const stationChecks = (system: "projudi" | "eproc" | "pje" | "esaj" | "outro"): StationCheck[] =>
  STATION_CHECKS.filter((check) => check !== "authenticator" || system === "pje");

/** A certificate the lawyer said ends on a day already past, or within the days given (parity TB-077). Pure. */
export function certificateExpiry(
  validUntil: string | null,
  today: string,
  warnDays = 30,
): "expired" | "soon" | "ok" | "unknown" {
  if (!validUntil) return "unknown";
  if (validUntil < today) return "expired";
  const limit = new Date(`${today}T00:00:00Z`);
  limit.setUTCDate(limit.getUTCDate() + warnDays);
  return validUntil <= limit.toISOString().slice(0, 10) ? "soon" : "ok";
}

/**
 * The e-mail and the mobile a client wrote in answer to what a court's screen asks of a claimant (`contato-v1`; parity
 * TB-081): the first address written as one, and the first Brazilian mobile, as the database keeps it (55, the area
 * code, the 9 and eight digits); null for what the answer does not say. Never a guess: a landline or a number cut short
 * reads as nothing, and the client is asked again.
 */
export const CONTACT_RULE = "contato-v1";

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/gu;

export function contactOfAnswer(text: string): { email: string | null; phone: string | null } {
  const raw = String(text ?? "");
  const found = raw.match(EMAIL)?.[0]?.toLowerCase() ?? null;
  const email = found && found.length <= 160 ? found : null;
  let phone: string | null = null;
  for (const match of raw.replace(EMAIL, " ").matchAll(/\+?\(?\d[\d\s().-]{8,20}\d/gu)) {
    // A CPF written with its dots is never a phone, whatever its digits.
    if (/\d{3}\.\d{3}\.\d{3}-\d{2}/u.test(match[0])) continue;
    const mobile = normalizeMobileBr(match[0]);
    if (mobile.ok) {
      phone = `55${mobile.digits}`;
      break;
    }
  }
  return { email, phone };
}
