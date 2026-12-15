// The two custodies of a lawyer in the vault (parity ID-059, ID-060; docs/PLANO.md 4.2 and 4.5): @onejur/connectors'
// Custody with its store in SQL, the definer functions worker.custody_* and worker.batch_code_* (grants/core/
// connections.sql). The app seals, as app_server, with VAULT_KEYS and the court's public keys
// (COURT_LOGIN_PUBLIC_KEYS), so it never reads a court login back; the worker opens a cloud signature with VAULT_KEYS;
// only OneJur's browser holds COURT_LOGIN_KEYS and opens a court login. The firm's MNI credential (the owner,
// 2026-12-15, D53) has a door of its own, MniDoor over worker.mni_credential_*, sealed by the app the same way and opened
// by OneJur's browser alone. This module alone reads those keys.
import {
  Custody,
  MniDoor,
  parseCourtKeyring,
  parseKeyring,
  type CourtEnvelope,
  type CustodyOpenAnswer,
  type CustodySealed,
  type CustodyStore,
  type CustodyUse,
  type MniOpenAnswer,
  type MniStore,
  type OwnedPlace,
  type SealedPlace,
  type StoreAnswer,
} from "@onejur/connectors";
import type { Sql, TransactionSql } from "postgres";
import { asServer } from "./db.ts";

type Run = <T>(work: (tx: TransactionSql) => Promise<T>) => Promise<T>;

interface EnvelopeRow {
  key_version: number;
  iv: string;
  ciphertext: string;
  tag: string;
  ephemeral_key?: string;
}

const courtOf = (row: EnvelopeRow): CourtEnvelope => ({
  keyVersion: row.key_version,
  ephemeralKey: row.ephemeral_key ?? "",
  iv: row.iv,
  ciphertext: row.ciphertext,
  tag: row.tag,
});

const stored = (code: string): StoreAnswer =>
  code === "stored" || code === "replaced" ? { ok: true, code } : { ok: false, code };

/** The custodies' store over the database's definer functions. It never sees a token or a login in the clear. */
export class SqlCustodyStore implements CustodyStore {
  private readonly run: Run;

  constructor(run: Run) {
    this.run = run;
  }

  async storeCustody(input: { place: OwnedPlace; sealed: CustodySealed; expiresAt: string | null }) {
    const { place, sealed } = input;
    const e = sealed.envelope;
    const ephemeral = sealed.scheme === "court" ? sealed.envelope.ephemeralKey : null;
    const code = await this.run(async (tx) => {
      const [row] = await tx<{ code: string }[]>`
        select worker.custody_store(${place.orgId}, ${place.connectionId}, ${place.ownerId}, ${sealed.scheme},
          ${e.keyVersion}, ${e.iv}, ${e.ciphertext}, ${e.tag}, ${ephemeral}, ${input.expiresAt}) as code`;
      return row?.code ?? "not_found";
    });
    return stored(code);
  }

  async openCustody(place: SealedPlace, use: CustodyUse): Promise<CustodyOpenAnswer> {
    const answer = await this.run(async (tx) => {
      const [row] = await tx<{ answer: Record<string, unknown> }[]>`
        select worker.custody_open(${place.orgId}, ${place.connectionId}, ${use.purpose}, ${use.subjectId ?? null},
          ${use.caseId ?? null}, ${use.documents ? [...use.documents] : null}::text[]) as answer`;
      return row?.answer;
    });
    if (!answer?.ok) return { ok: false, code: String(answer?.code ?? "not_found") };
    const envelope = answer.envelope as EnvelopeRow;
    const useId = String(answer.use_id);
    return answer.scheme === "court"
      ? { ok: true, useId, scheme: "court", envelope: courtOf(envelope) }
      : {
          ok: true,
          useId,
          scheme: "vault",
          envelope: {
            keyVersion: envelope.key_version,
            iv: envelope.iv,
            ciphertext: envelope.ciphertext,
            tag: envelope.tag,
          },
        };
  }

  async finishUse(
    place: SealedPlace,
    useId: string,
    ok: boolean,
    count: number | null = null,
    errorCode: string | null = null,
  ) {
    await this.run(
      (tx) =>
        tx`select worker.custody_finish(${place.orgId}, ${place.connectionId}, ${useId}, ${ok}, ${count}, ${errorCode})`,
    );
  }

  async endCustody(place: SealedPlace, reason: string) {
    await this.run((tx) => tx`select worker.custody_end(${place.orgId}, ${place.connectionId}, ${reason})`);
  }

  async storeBatchCode(input: { place: OwnedPlace; batchId: string; envelope: CourtEnvelope }) {
    const { place, envelope: e } = input;
    const code = await this.run(async (tx) => {
      const [row] = await tx<{ code: string }[]>`
        select worker.batch_code_store(${place.orgId}, ${place.connectionId}, ${place.ownerId}, ${input.batchId},
          ${e.keyVersion}, ${e.ephemeralKey}, ${e.iv}, ${e.ciphertext}, ${e.tag}) as code`;
      return row?.code ?? "not_found";
    });
    return stored(code);
  }

  async takeBatchCode(place: SealedPlace, batchId: string): Promise<CourtEnvelope | null> {
    const [row] = await this.run(
      (tx) => tx<{ envelope: EnvelopeRow | null }[]>`
        select worker.batch_code_take(${place.orgId}, ${place.connectionId}, ${batchId}) as envelope`,
    );
    return row?.envelope ? courtOf(row.envelope) : null;
  }
}

/** The keys this process holds, each null when its variable is not set or not valid (a detail never names a key). */
function keys(names: { vault?: boolean; courtPublic?: boolean; courtPrivate?: boolean }) {
  const vault = names.vault ? parseKeyring(process.env.VAULT_KEYS) : null;
  const pub = names.courtPublic ? parseCourtKeyring(process.env.COURT_LOGIN_PUBLIC_KEYS) : null;
  const priv = names.courtPrivate ? parseCourtKeyring(process.env.COURT_LOGIN_KEYS) : null;
  return {
    vault: vault?.ok ? vault.keyring : null,
    courtPublic: pub?.ok ? pub.keyring : null,
    courtPrivate: priv?.ok ? priv.keyring : null,
  };
}

/** The app's custody: seals with VAULT_KEYS and the court's public keys, each call one transaction as app_server. */
export function serverCustody(): Custody {
  return new Custody(new SqlCustodyStore((work) => asServer(work)), keys({ vault: true, courtPublic: true }));
}

/**
 * The worker's custody, over its pool (app_worker): it opens a cloud signature with VAULT_KEYS; the court's private
 * keys only in the process of OneJur's browser (`browser`), which reads COURT_LOGIN_KEYS.
 */
export function workerCustody(sql: Sql, browser = false): Custody {
  const run: Run = <T>(work: (tx: TransactionSql) => Promise<T>) =>
    sql.begin((tx) => work(tx)) as unknown as Promise<T>;
  return new Custody(new SqlCustodyStore(run), keys({ vault: !browser, courtPrivate: browser }));
}

/** The MNI's door of the store, over worker.mni_credential_* (D53). `actor` is who the app seals for. */
export class SqlMniStore implements MniStore {
  private readonly run: Run;
  private readonly actor: string | null;

  constructor(run: Run, actor: string | null = null) {
    this.run = run;
    this.actor = actor;
  }

  async storeMni(input: Parameters<MniStore["storeMni"]>[0]) {
    const { place, envelope: e } = input;
    const code = await this.run(async (tx) => {
      const [row] = await tx<{ code: string }[]>`
        select worker.mni_credential_store(${place.orgId}, ${place.connectionId}, ${this.actor}, ${e.keyVersion},
          ${e.iv}, ${e.ciphertext}, ${e.tag}, ${e.ephemeralKey}, ${input.expiresAt},
          ${tx.json(input.metadata)}::jsonb) as code`;
      return row?.code ?? "not_found";
    });
    return stored(code);
  }

  async openMni(place: SealedPlace, batchId: string): Promise<MniOpenAnswer> {
    const answer = await this.run(async (tx) => {
      const [row] = await tx<{ answer: Record<string, unknown> }[]>`
        select worker.mni_credential_open(${place.orgId}, ${place.connectionId}, ${batchId}) as answer`;
      return row?.answer;
    });
    if (!answer?.ok) return { ok: false, code: String(answer?.code ?? "not_found") };
    return { ok: true, useId: String(answer.use_id), envelope: courtOf(answer.envelope as EnvelopeRow) };
  }

  async finishUse(
    place: SealedPlace,
    useId: string,
    ok: boolean,
    count: number | null = null,
    errorCode: string | null = null,
  ) {
    await this.run(
      (tx) =>
        tx`select worker.custody_finish(${place.orgId}, ${place.connectionId}, ${useId}, ${ok}, ${count}, ${errorCode})`,
    );
  }
}

/** The app's MNI door: seals for `actor`, who manages the firm, with the court's public keys, as app_server. */
export function serverMni(actor: string): MniDoor {
  return new MniDoor(new SqlMniStore((work) => asServer(work), actor), keys({ courtPublic: true }));
}

/** The MNI door of OneJur's browser, over its pool: it opens the firm's credential with COURT_LOGIN_KEYS. */
export function browserMni(sql: Sql): MniDoor {
  const run: Run = <T>(work: (tx: TransactionSql) => Promise<T>) =>
    sql.begin((tx) => work(tx)) as unknown as Promise<T>;
  return new MniDoor(new SqlMniStore(run), keys({ courtPrivate: true }));
}
