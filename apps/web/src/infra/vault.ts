// The vault of the firms' vendor tokens (rule 3; parity ID-058; docs/PLANO.md 4.2): @onejur/connectors with its store
// in SQL, the definer functions worker.vault_* (grants/core/connections.sql), which no role can read around. The app
// seals and reads as app_server; the worker reads, expires and rotates as app_worker. This module alone reads
// VAULT_KEYS, and never hands the keys out: with no keyring, there is no vault, and nothing is sealed or opened.
import {
  parseKeyring,
  Vault,
  type Envelope,
  type ReadAnswer,
  type SealedPlace,
  type StoreAnswer,
  type VaultStore,
} from "@onejur/connectors";
import type { Sql, TransactionSql } from "postgres";
import { asServer } from "./db.ts";

/** Runs one piece of the store's work in a transaction of the right role. */
type Run = <T>(work: (tx: TransactionSql) => Promise<T>) => Promise<T>;

interface EnvelopeRow {
  key_version: number;
  iv: string;
  ciphertext: string;
  tag: string;
}

const envelopeOf = (row: EnvelopeRow): Envelope => ({
  keyVersion: row.key_version,
  iv: row.iv,
  ciphertext: row.ciphertext,
  tag: row.tag,
});

/** The store of the vault over the database's definer functions. It never sees a token in the clear. */
export class SqlVaultStore implements VaultStore {
  private readonly run: Run;

  constructor(run: Run) {
    this.run = run;
  }

  async store(input: {
    place: SealedPlace;
    envelope: Envelope;
    expiresAt?: string | null;
    metadata?: Record<string, unknown> | null;
  }): Promise<StoreAnswer> {
    const { place, envelope } = input;
    const code = await this.run(async (tx) => {
      const [row] = await tx<{ code: string }[]>`
        select worker.vault_store(${place.orgId}, ${place.connectionId}, ${envelope.keyVersion}, ${envelope.iv},
          ${envelope.ciphertext}, ${envelope.tag}, ${input.expiresAt ?? null},
          ${input.metadata ? tx.json(input.metadata as Parameters<typeof tx.json>[0]) : null}) as code`;
      return row?.code ?? "not_found";
    });
    return code === "stored" || code === "replaced" ? { ok: true, code } : { ok: false, code };
  }

  async read(place: SealedPlace, purpose: string): Promise<ReadAnswer> {
    const answer = await this.run(async (tx) => {
      const [row] = await tx<{ answer: Record<string, unknown> }[]>`
        select worker.vault_read(${place.orgId}, ${place.connectionId}, ${purpose}) as answer`;
      return row?.answer;
    });
    if (!answer?.ok) return { ok: false, code: String(answer?.code ?? "not_found") };
    return {
      ok: true,
      envelope: envelopeOf(answer.envelope as EnvelopeRow),
      orgId: String(answer.org_id),
      provider: String(answer.provider),
      externalId: (answer.external_id as string | null) ?? null,
      status: answer.status as "connected" | "error",
      expiresAt: (answer.expires_at as string | null) ?? null,
    };
  }

  async reportStatus(place: SealedPlace, ok: boolean, errorCode: string | null = null): Promise<void> {
    await this.run((tx) => tx`select worker.vault_report(${place.orgId}, ${place.connectionId}, ${ok}, ${errorCode})`);
  }

  async rewrapPending(keyVersion: number, limit: number): Promise<SealedPlace[]> {
    const rows = await this.run(
      (tx) => tx<{ org_id: string; connection_id: string }[]>`
        select org_id, connection_id from worker.vault_rewrap_pending(${keyVersion}, ${limit})`,
    );
    return rows.map((row) => ({ orgId: row.org_id, connectionId: row.connection_id }));
  }

  async rewrapRead(place: SealedPlace): Promise<Envelope | null> {
    const [row] = await this.run(
      (tx) => tx<{ envelope: EnvelopeRow | null }[]>`
        select worker.vault_rewrap_read(${place.orgId}, ${place.connectionId}) as envelope`,
    );
    return row?.envelope ? envelopeOf(row.envelope) : null;
  }

  async rewrap(input: { place: SealedPlace; fromVersion: number; envelope: Envelope }): Promise<boolean> {
    const { place, envelope } = input;
    const [row] = await this.run(
      (tx) => tx<{ done: boolean }[]>`
        select worker.vault_rewrap(${place.orgId}, ${place.connectionId}, ${input.fromVersion}, ${envelope.keyVersion},
          ${envelope.iv}, ${envelope.ciphertext}, ${envelope.tag}) as done`,
    );
    return row?.done === true;
  }

  async discard(place: SealedPlace, code: "key_lost" | "seal_broken"): Promise<void> {
    await this.run((tx) => tx`select worker.vault_discard(${place.orgId}, ${place.connectionId}, ${code})`);
  }
}

/** The keyring of this process, or null when VAULT_KEYS is not set or not valid (its detail never names a key). */
function keyring() {
  const parsed = parseKeyring(process.env.VAULT_KEYS);
  return parsed.ok ? parsed.keyring : null;
}

/** The app's vault: each call of the store is one transaction in the role app_server. Null with no keyring. */
export function serverVault(): Vault | null {
  const keys = keyring();
  return keys ? new Vault(new SqlVaultStore((work) => asServer(work)), keys) : null;
}

/** The worker's vault, over its pool (logged in as app_worker). Null with no keyring. */
export function workerVault(sql: Sql): Vault | null {
  const keys = keyring();
  const run: Run = <T>(work: (tx: TransactionSql) => Promise<T>) =>
    sql.begin((tx) => work(tx)) as unknown as Promise<T>;
  return keys ? new Vault(new SqlVaultStore(run), keys) : null;
}

/**
 * Tells the database the newest key this worker seals with (worker.vault_key_seen): when a token waits under an older
 * one, custody.rekey is enqueued. Answers whether it was; false with no keyring.
 */
export async function announceVaultKey(sql: Sql): Promise<boolean> {
  const keys = keyring();
  if (!keys) return false;
  const [row] = await sql<{ enqueued: number }[]>`select worker.vault_key_seen(${keys.current}) as enqueued`;
  return (row?.enqueued ?? 0) > 0;
}
