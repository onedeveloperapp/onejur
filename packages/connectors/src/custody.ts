// The two custodies of a lawyer in the vault (parity ID-059, ID-060; the owner, 2026-10-14 and 2026-11-20): what an
// automation of OneJur needs of a lawyer, kept as a connection of that lawyer, given only by the lawyer for themself,
// never read by the vault's general read, opened only for a use declared first and kept on record, and ended at once.
//   1. The cloud signature: the token of a signature session the lawyer's PSC hands back, sealed with VAULT_KEYS like a
//      vendor's token, for at most 7 days; never the certificate, its key or the factors that unlock it.
//   2. The court login: a login and a password, nothing else, sealed with the browser's public key, so the app that
//      takes it cannot read it back; the court's code of a batch is typed by the lawyer each time, sealed to the
//      batch, and handed once within two minutes. Never a second factor's seed nor a certificate.
import { openSecret, sealSecret, VaultOpenError, type Keyring } from "@onejur/connectors/crypto";
import { openFromCourt, sealForCourt, type CourtKeyring } from "@onejur/connectors/court";
import type { CustodyStore, CustodyUse, OwnedPlace, SealedPlace, SecretPayload } from "@onejur/connectors/types";
import { checkPayload } from "@onejur/connectors/vault";

/** The most a cloud signature's authorization lives (DOC-ICP-17.01, a natural person's session). */
export const CLOUD_SIGNATURE_DAYS = 7;
const DAY_MS = 86_400_000;
const SHA256 = /^[0-9a-f]{64}$/u;
const BATCH_CODE = /^[0-9A-Za-z]{4,12}$/u;

/** The place alone, as a seal binds it: the lawyer travels beside it, never inside the authenticated data. */
const placeOf = (where: SealedPlace): SealedPlace => ({ orgId: where.orgId, connectionId: where.connectionId });

export type CustodySealResult = { kind: "sealed"; replaced: boolean } | { kind: "refused"; code: string };
export type CustodyOpenResult =
  { kind: "opened"; useId: string; payload: Record<string, string> } | { kind: "refused"; code: string };

/** Why a use is refused before the store is asked, or null. */
export function checkUse(use: CustodyUse, kind: "cloud_signature" | "court_login"): string | null {
  const documents = use.documents ?? null;
  if (kind === "cloud_signature") {
    if (use.purpose !== "authorization.check" && use.purpose !== "filing.package") return "invalid_purpose";
    if (!documents || documents.length < 1 || documents.length > 200 || documents.some((d) => !SHA256.test(d)))
      return "invalid_documents";
    if (use.purpose === "authorization.check" && (documents.length !== 1 || use.subjectId)) return "invalid_use";
    if (use.purpose === "filing.package" && !use.subjectId) return "invalid_use";
    return null;
  }
  if (use.purpose !== "login.check" && use.purpose !== "filing.batch") return "invalid_purpose";
  if (documents) return "invalid_use";
  if (use.purpose === "filing.batch" && !use.subjectId) return "invalid_use";
  return null;
}

/** Why a court login is refused: exactly a login and a password, each a line of text. */
export function checkCourtLogin(login: Record<string, unknown>): string | null {
  const keys = Object.keys(login).sort();
  if (keys.join(",") !== "login,password") return "login_fields";
  for (const key of keys) {
    const value = login[key];
    if (typeof value !== "string" || value.length === 0 || value.length > 200 || /[\r\n]/u.test(value))
      return "login_invalid";
  }
  return null;
}

export class Custody {
  private readonly store: CustodyStore;
  private readonly vaultKeys: Keyring | null;
  private readonly courtPublic: CourtKeyring | null;
  private readonly courtPrivate: CourtKeyring | null;
  private readonly now: () => number;

  /**
   * The app holds the vault's keys and the court's public keys; only the browser process holds the court's private
   * keys. A door whose keys this process lacks refuses with `no_keys`.
   */
  constructor(
    store: CustodyStore,
    keys: { vault?: Keyring | null; courtPublic?: CourtKeyring | null; courtPrivate?: CourtKeyring | null },
    now: () => number = () => Date.now(),
  ) {
    this.store = store;
    this.vaultKeys = keys.vault ?? null;
    this.courtPublic = keys.courtPublic ?? null;
    this.courtPrivate = keys.courtPrivate ?? null;
    this.now = now;
  }

  /** Seals the PSC's authorization of a lawyer's cloud signature, until its end (at most 7 days away). */
  async sealCloudSignature(where: OwnedPlace, payload: SecretPayload, expiresAt: string): Promise<CustodySealResult> {
    if (!this.vaultKeys) return { kind: "refused", code: "no_keys" };
    const problem = checkPayload(payload);
    if (problem) return { kind: "refused", code: problem };
    const end = Date.parse(expiresAt);
    if (!Number.isFinite(end) || end <= this.now()) return { kind: "refused", code: "already_expired" };
    if (end > this.now() + CLOUD_SIGNATURE_DAYS * DAY_MS) return { kind: "refused", code: "too_long" };
    const answer = await this.store.storeCustody({
      place: where,
      sealed: { scheme: "vault", envelope: sealSecret(this.vaultKeys, payload, placeOf(where)) },
      expiresAt: new Date(end).toISOString(),
    });
    return answer.ok
      ? { kind: "sealed", replaced: answer.code === "replaced" }
      : { kind: "refused", code: answer.code };
  }

  /** Opens a cloud signature for a use declared in the same call: the documents it signs, by their SHA-256. */
  async openCloudSignature(where: SealedPlace, use: CustodyUse): Promise<CustodyOpenResult> {
    if (!this.vaultKeys) return { kind: "refused", code: "no_keys" };
    const problem = checkUse(use, "cloud_signature");
    if (problem) return { kind: "refused", code: problem };
    const answer = await this.store.openCustody(where, use);
    if (!answer.ok) return { kind: "refused", code: answer.code };
    if (answer.scheme !== "vault") return this.lost(where, answer.useId, "seal_broken");
    try {
      return { kind: "opened", useId: answer.useId, payload: openSecret(this.vaultKeys, answer.envelope, where) };
    } catch (error) {
      if (!(error instanceof VaultOpenError)) throw error;
      return this.lost(where, answer.useId, error.code === "unknown_key_version" ? "key_lost" : "seal_broken");
    }
  }

  /** Seals a lawyer's court login with the browser's public key: this process cannot read it back. */
  async sealCourtLogin(where: OwnedPlace, login: { login: string; password: string }): Promise<CustodySealResult> {
    if (!this.courtPublic) return { kind: "refused", code: "no_keys" };
    const problem = checkCourtLogin(login);
    if (problem) return { kind: "refused", code: problem };
    const answer = await this.store.storeCustody({
      place: where,
      sealed: { scheme: "court", envelope: sealForCourt(this.courtPublic, { ...login }, placeOf(where)) },
      expiresAt: null,
    });
    return answer.ok
      ? { kind: "sealed", replaced: answer.code === "replaced" }
      : { kind: "refused", code: answer.code };
  }

  /** Opens a court login for a batch the lawyer approved, in OneJur's browser alone (it holds the private keys). */
  async openCourtLogin(where: SealedPlace, use: CustodyUse): Promise<CustodyOpenResult> {
    if (!this.courtPrivate) return { kind: "refused", code: "no_keys" };
    const problem = checkUse(use, "court_login");
    if (problem) return { kind: "refused", code: problem };
    const answer = await this.store.openCustody(where, use);
    if (!answer.ok) return { kind: "refused", code: answer.code };
    if (answer.scheme !== "court") return this.lost(where, answer.useId, "seal_broken");
    try {
      return { kind: "opened", useId: answer.useId, payload: openFromCourt(this.courtPrivate, answer.envelope, where) };
    } catch (error) {
      if (!(error instanceof VaultOpenError)) throw error;
      return this.lost(where, answer.useId, error.code === "unknown_key_version" ? "key_retired" : "seal_broken");
    }
  }

  /** Keeps the court's code the lawyer typed for a batch, sealed to that batch for the browser. */
  async sealBatchCode(where: OwnedPlace, batchId: string, code: string): Promise<CustodySealResult> {
    if (!this.courtPublic) return { kind: "refused", code: "no_keys" };
    if (!BATCH_CODE.test(code)) return { kind: "refused", code: "code_invalid" };
    const answer = await this.store.storeBatchCode({
      place: where,
      batchId,
      envelope: sealForCourt(this.courtPublic, { code }, placeOf(where), batchId),
    });
    return answer.ok
      ? { kind: "sealed", replaced: answer.code === "replaced" }
      : { kind: "refused", code: answer.code };
  }

  /** The batch's code, once, in the browser; null when none was typed, it was taken, or its two minutes ended. */
  async takeBatchCode(where: SealedPlace, batchId: string): Promise<string | null> {
    if (!this.courtPrivate) return null;
    const envelope = await this.store.takeBatchCode(where, batchId);
    if (!envelope) return null;
    try {
      return openFromCourt(this.courtPrivate, envelope, where, batchId).code ?? null;
    } catch (error) {
      if (error instanceof VaultOpenError) return null;
      throw error;
    }
  }

  /** What came of a use. A failure is a short code; the PSC's or the court's refusal also ends the custody. */
  async finish(where: SealedPlace, useId: string, outcome: { ok: boolean; count?: number; errorCode?: string }) {
    await this.store.finishUse(where, useId, outcome.ok, outcome.count ?? null, outcome.errorCode ?? null);
  }

  /** Ends a custody by the system's word (psc_refused, certificate_missing, court_refused, key_retired). */
  end(where: SealedPlace, reason: string): Promise<void> {
    return this.store.endCustody(where, reason);
  }

  /** A seal nothing opens: its use failed and the custody ends, so the lawyer gives it again. */
  private async lost(where: SealedPlace, useId: string, code: string): Promise<CustodyOpenResult> {
    await this.store.finishUse(where, useId, false, null, code);
    await this.store.endCustody(where, code);
    return { kind: "refused", code };
  }
}
