// What the vault keeps, and the store it keeps it in (docs/PLANO.md 4.2; parity ID-058). One thing per account of a
// firm at a vendor: the API token OneJur needs to act on that account, and what goes with it (an app secret, a refresh
// token). Never a lawyer's own credential: a password, a PIN, a one-time code or its seed, a certificate or a private
// key is refused by name before anything is sealed.

/** The fields of a vendor token, all text: `{ access_token: "…" }`. */
export type SecretPayload = Record<string, string>;

/** A token sealed with AES-256-GCM: the key version that sealed it, the nonce, the ciphertext and the tag, base64. */
export interface Envelope {
  keyVersion: number;
  iv: string;
  ciphertext: string;
  tag: string;
}

/**
 * Where a sealed token belongs: the firm and its connection. Every call to the store names both, so work done for one
 * firm cannot reach an account of another by a wrong id, and the seal itself is bound to both: moved anywhere else, it
 * does not open.
 */
export interface SealedPlace {
  orgId: string;
  connectionId: string;
}

export type StoreAnswer = { ok: true; code: "stored" | "replaced" } | { ok: false; code: string };

export interface StoredConnection {
  orgId: string;
  provider: string;
  externalId: string | null;
  status: "connected" | "error";
  expiresAt: string | null;
}

export type ReadAnswer = ({ ok: true; envelope: Envelope } & StoredConnection) | { ok: false; code: string };

/**
 * The store of the vault: in the app and the worker, the definer functions of the database (worker.vault_*), which no
 * role can read around; in tests, a fake with the same rules. It never sees a token in the clear.
 */
export interface VaultStore {
  /** Seals the token of a connection a person started. */
  store(input: {
    place: SealedPlace;
    envelope: Envelope;
    expiresAt?: string | null;
    metadata?: Record<string, unknown> | null;
  }): Promise<StoreAnswer>;
  /** The sealed token of a connection, for a purpose that is recorded with the read. */
  read(place: SealedPlace, purpose: string): Promise<ReadAnswer>;
  /** How the last call with the connection went: a failure is a short code. */
  reportStatus(place: SealedPlace, ok: boolean, errorCode?: string | null): Promise<void>;
  /** The connections whose token was sealed by a key older than `keyVersion`. */
  rewrapPending(keyVersion: number, limit: number): Promise<SealedPlace[]>;
  /** The sealed token itself, for the rotation only: no purpose, no status, refused for a custody's seal. */
  rewrapRead(place: SealedPlace): Promise<Envelope | null>;
  /** Replaces a sealed token with the same token sealed by a newer key, if it is still the one read. */
  rewrap(input: { place: SealedPlace; fromVersion: number; envelope: Envelope }): Promise<boolean>;
  /**
   * Discards a sealed token nothing opens any more: its key left the keyring (key_lost) or the seal does not open
   * (seal_broken). The account shows the error, so the firm connects it again.
   */
  discard(place: SealedPlace, code: "key_lost" | "seal_broken"): Promise<void>;
}

/** A court login sealed for OneJur's browser (custody 2): the exchange's key made for this seal travels with it. */
export interface CourtEnvelope {
  keyVersion: number;
  ephemeralKey: string;
  iv: string;
  ciphertext: string;
  tag: string;
}

/** The two custodies of a lawyer (parity ID-059, ID-060; the owner, 2026-10-14). */
export type CustodyKind = "cloud_signature" | "court_login";

/**
 * What a custody is opened for, declared before it opens and kept with what came of it (core.custody_uses):
 *   authorization.check  the test of a cloud signature that just arrived: one text, once;
 *   filing.package       the files of a filing package, by their SHA-256;
 *   login.check          the test of a court login that was just given;
 *   filing.batch         a batch of filings the lawyer approved, in its run.
 */
export type CustodyPurpose = "authorization.check" | "filing.package" | "login.check" | "filing.batch";

export interface CustodyUse {
  purpose: CustodyPurpose;
  /** The package or the batch the use is for. */
  subjectId?: string | null;
  caseId?: string | null;
  /** The SHA-256 of each document to be signed, in hexadecimal (a cloud signature only). */
  documents?: readonly string[] | null;
}

/** A custody's place and the lawyer it is of: the server seals only for the person it acts for. */
export interface OwnedPlace extends SealedPlace {
  ownerId: string;
}

export type CustodySealed = { scheme: "vault"; envelope: Envelope } | { scheme: "court"; envelope: CourtEnvelope };

export type CustodyOpenAnswer = ({ ok: true; useId: string } & CustodySealed) | { ok: false; code: string };

/**
 * The custodies' doors of the store: in the app and the worker, the definer functions worker.custody_* and
 * worker.batch_code_*; in tests, the fake. A custody is never read by the general read (VaultStore.read) nor resealed
 * by the rotation.
 */
export interface CustodyStore {
  /** Seals a custody the lawyer started for themself; a cloud signature lasts at most 7 days. */
  storeCustody(input: { place: OwnedPlace; sealed: CustodySealed; expiresAt: string | null }): Promise<StoreAnswer>;
  /** Opens a custody for a use declared in the same call, which is kept with the seal it opened. */
  openCustody(place: SealedPlace, use: CustodyUse): Promise<CustodyOpenAnswer>;
  /** What came of a use: done, or failed with a short code. */
  finishUse(
    place: SealedPlace,
    useId: string,
    ok: boolean,
    count?: number | null,
    errorCode?: string | null,
  ): Promise<void>;
  /**
   * Ends a custody by the system: the PSC or the court refused it, its certificate is gone, or nothing opens its seal
   * any more. The seal is discarded at once.
   */
  endCustody(place: SealedPlace, reason: string): Promise<void>;
  /** Keeps the court's code a lawyer typed for a batch, sealed to the batch, for two minutes. */
  storeBatchCode(input: { place: OwnedPlace; batchId: string; envelope: CourtEnvelope }): Promise<StoreAnswer>;
  /** Hands the batch's code once and forgets it; null when there is none or its two minutes ended. */
  takeBatchCode(place: SealedPlace, batchId: string): Promise<CourtEnvelope | null>;
}
