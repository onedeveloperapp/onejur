// The MNI credential of a firm (the owner, 2026-12-15, D53; parity TB-009, TB-A01): what a court grants the firm as an
// entity to file through its channel for machines, kept as a connection of the firm (`mni.<court>`), never of a
// lawyer. Two kinds, each the court's choice: the manifestante's identifier and password, or the firm's own e-CNPJ A1
// (its PFX and the PFX's password), presented as the TLS client certificate. Never a lawyer's personal login, and
// never a lawyer's certificate. This is the only door of the vault that takes a password or a certificate of the firm:
// the general seal keeps refusing every credential's name. Sealed with the browser's public key, as a court login, so
// the app that takes it never reads it back and only OneJur's browser process opens it, for a batch a lawyer approved;
// every opening is recorded with its batch.
import { createSecureContext, TLSSocket } from "node:tls";
import { openFromCourt, sealForCourt, type CourtKeyring } from "@onejur/connectors/court";
import { VaultOpenError } from "@onejur/connectors/crypto";
import type { CourtEnvelope, SealedPlace, StoreAnswer } from "@onejur/connectors/types";

/** A connection's provider for the MNI of one court: `mni.tjgo`. */
export const MNI_PROVIDER = /^mni[.][a-z0-9]{2,8}$/u;
/** The most a PFX may weigh: an e-CNPJ A1 with its chain is 3 to 8 KB. */
export const MNI_PFX_MAX_BYTES = 12_000;

export type MniCredential =
  | { kind: "password"; manifestante: string; senha_manifestante: string }
  | { kind: "certificate"; certificado_pfx: string; senha_certificado: string };

const LINE = /^[^\r\n]{1,200}$/u;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/u;

/** Why a credential is refused before anything is sealed: exactly the fields of its kind, each a line of text. */
export function checkMniCredential(credential: Record<string, unknown>): string | null {
  const keys = Object.keys(credential).sort().join(",");
  if (credential.kind === "password") {
    if (keys !== "kind,manifestante,senha_manifestante") return "mni_fields";
    const id = credential.manifestante;
    const password = credential.senha_manifestante;
    if (typeof id !== "string" || !/^[^\r\n]{1,100}$/u.test(id) || !id.trim()) return "mni_invalid";
    if (typeof password !== "string" || !LINE.test(password)) return "mni_invalid";
    return null;
  }
  if (credential.kind === "certificate") {
    if (keys !== "certificado_pfx,kind,senha_certificado") return "mni_fields";
    const pfx = credential.certificado_pfx;
    const password = credential.senha_certificado;
    if (typeof pfx !== "string" || !BASE64.test(pfx)) return "certificate_invalid";
    const bytes = Buffer.from(pfx, "base64");
    if (bytes.toString("base64") !== pfx || bytes.length < 100) return "certificate_invalid";
    if (bytes.length > MNI_PFX_MAX_BYTES) return "certificate_too_large";
    if (typeof password !== "string" || !LINE.test(password)) return "certificate_password";
    return null;
  }
  return "mni_kind";
}

export type PfxReading = { ok: true; certificatePem: string } | { ok: false; code: string };

/**
 * The holder's certificate of a PFX, opened with its password by Node's own TLS (no parser of PKCS #12 of ours): the
 * PFX must be one a TLS connection can present. A wrong password is `certificate_password`; a PFX of the old format
 * (RC2-40, which OpenSSL 3 keeps out by default) is `certificate_old_format`, exported again in AES or 3DES.
 */
export function readPfx(pfxBase64: string, password: string): PfxReading {
  let socket: TLSSocket | null = null;
  try {
    const context = createSecureContext({ pfx: Buffer.from(pfxBase64, "base64"), passphrase: password });
    socket = new TLSSocket(null as never, { secureContext: context, isServer: true });
    const certificate = socket.getCertificate();
    const raw = certificate && "raw" in certificate ? certificate.raw : null;
    if (!raw || raw.length === 0) return { ok: false, code: "certificate_invalid" };
    const lines = raw.toString("base64").match(/.{1,64}/gu) ?? [];
    return {
      ok: true,
      certificatePem: `-----BEGIN CERTIFICATE-----\n${lines.join("\n")}\n-----END CERTIFICATE-----\n`,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/mac verify|bad decrypt|invalid password/iu.test(message)) return { ok: false, code: "certificate_password" };
    if (/unsupported/iu.test(message)) return { ok: false, code: "certificate_old_format" };
    return { ok: false, code: "certificate_invalid" };
  } finally {
    socket?.destroy();
  }
}

/** What the store answers when the browser opens the credential for a batch: the use kept, and the seal. */
export type MniOpenAnswer = { ok: true; useId: string; envelope: CourtEnvelope } | { ok: false; code: string };

/**
 * The MNI's doors of the store: in the app and the browser's process, the definer functions worker.mni_credential_*;
 * in tests, the fake. The general read (VaultStore.read) never reads one: its seal is not the vault's.
 */
export interface MniStore {
  /** Seals the firm's credential under the connection who manages the firm started; a certificate until its end. */
  storeMni(input: {
    place: SealedPlace;
    envelope: CourtEnvelope;
    expiresAt: string | null;
    metadata: Record<string, string>;
  }): Promise<StoreAnswer>;
  /** Opens the credential for a batch a lawyer approved, the use kept with the batch. */
  openMni(place: SealedPlace, batchId: string): Promise<MniOpenAnswer>;
  /** What came of a use: done with how many filings, or failed with a short code. */
  finishUse(
    place: SealedPlace,
    useId: string,
    ok: boolean,
    count?: number | null,
    errorCode?: string | null,
  ): Promise<void>;
}

export type MniSealResult = { kind: "sealed"; replaced: boolean } | { kind: "refused"; code: string };
export type MniOpenResult =
  { kind: "opened"; useId: string; credential: MniCredential } | { kind: "refused"; code: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

export class MniDoor {
  private readonly store: MniStore;
  private readonly courtPublic: CourtKeyring | null;
  private readonly courtPrivate: CourtKeyring | null;

  /** The app holds the court's public keys and seals; only the browser's process holds the private keys and opens. */
  constructor(store: MniStore, keys: { courtPublic?: CourtKeyring | null; courtPrivate?: CourtKeyring | null }) {
    this.store = store;
    this.courtPublic = keys.courtPublic ?? null;
    this.courtPrivate = keys.courtPrivate ?? null;
  }

  /** Seals the firm's credential: this process cannot read it back. */
  async seal(
    where: SealedPlace,
    credential: MniCredential,
    options: { expiresAt: string | null; metadata: Record<string, string> },
  ): Promise<MniSealResult> {
    if (!this.courtPublic) return { kind: "refused", code: "no_keys" };
    const problem = checkMniCredential(credential);
    if (problem) return { kind: "refused", code: problem };
    const payload: Record<string, string> = { ...credential };
    const answer = await this.store.storeMni({
      place: { orgId: where.orgId, connectionId: where.connectionId },
      envelope: sealForCourt(this.courtPublic, payload, { orgId: where.orgId, connectionId: where.connectionId }),
      expiresAt: options.expiresAt,
      metadata: options.metadata,
    });
    return answer.ok
      ? { kind: "sealed", replaced: answer.code === "replaced" }
      : { kind: "refused", code: answer.code };
  }

  /** Opens the credential for the batch a lawyer approved, in OneJur's browser process alone. */
  async open(where: SealedPlace, batchId: string): Promise<MniOpenResult> {
    if (!this.courtPrivate) return { kind: "refused", code: "no_keys" };
    if (!UUID.test(batchId)) return { kind: "refused", code: "invalid_use" };
    const answer = await this.store.openMni(where, batchId);
    if (!answer.ok) return { kind: "refused", code: answer.code };
    try {
      const payload = openFromCourt(this.courtPrivate, answer.envelope, where);
      if (checkMniCredential(payload) !== null) throw new VaultOpenError("tampered");
      return { kind: "opened", useId: answer.useId, credential: payload as unknown as MniCredential };
    } catch (error) {
      if (!(error instanceof VaultOpenError)) throw error;
      const code = error.code === "unknown_key_version" ? "key_retired" : "seal_broken";
      await this.store.finishUse(where, answer.useId, false, null, code);
      return { kind: "refused", code };
    }
  }

  /** What came of a use. */
  async finish(where: SealedPlace, useId: string, ok: boolean, count: number | null, errorCode: string | null) {
    await this.store.finishUse(where, useId, ok, count, errorCode);
  }
}
