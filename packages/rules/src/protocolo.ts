/**
 * What holds a filing package (parity TB-073; docs/PLANO.md 4.8: the old `filing_blocker`, `filing_package_hold` and
 * `mayBeAtCourt` as one rule): a package is "ready to file" only when nothing here holds it, and the case, /protocolo,
 * the batch and the court's channel read this same answer. A package that may already be at the court is never said
 * ready. Pure: the facts are handed in.
 */

export const FILING_HOLD_RULE = "protocolo-segura-v1";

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
  if (input.classConfirmed === false) holds.push("class_unconfirmed");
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
