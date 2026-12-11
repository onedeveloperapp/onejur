// The vault's store in memory, with the rules of the database's one (worker.vault_*) that the vault depends on: a
// token is sealed under a connection a person started; a cut or expired connection gives nothing to read and is not
// sealed again; a token past its validity is discarded when asked for; every read is recorded with its purpose; a
// custody is never read by the general read nor resealed by a rotation; and a reseal happens only if the token is still
// the one read. It also keeps the custodies' doors (worker.custody_*, worker.batch_code_*): a custody is sealed only
// in its own scheme, opened only for a use declared in the same call and kept, a cloud signature's test once per seal
// and soon after it, and a batch's code handed once within two minutes.
import type {
  CourtEnvelope,
  CustodyKind,
  CustodyOpenAnswer,
  CustodySealed,
  CustodyStore,
  CustodyUse,
  Envelope,
  OwnedPlace,
  ReadAnswer,
  SealedPlace,
  StoreAnswer,
  VaultStore,
} from "@onejur/connectors/types";

const CHECK_MINUTES = 15;
const CODE_MS = 2 * 60_000;
const SEVEN_DAYS_MS = 7 * 86_400_000;

type FakeConnection = {
  id: string;
  orgId: string;
  provider: string;
  externalId: string | null;
  custody: CustodyKind | null;
  ownerId: string | null;
  status: "pending" | "connected" | "error" | "expired" | "disconnected";
  expiresAt: string | null;
  metadata: Record<string, unknown>;
  lastError: string | null;
  envelope: Envelope | null;
  sealed: (CustodySealed & { at: number; checked: boolean }) | null;
};

export type FakeUse = {
  id: string;
  connectionId: string;
  purpose: string;
  subjectId: string | null;
  caseId: string | null;
  documents: string[];
  status: "opened" | "done" | "failed";
  count: number | null;
  errorCode: string | null;
};

export class FakeVaultStore implements VaultStore, CustodyStore {
  readonly connections = new Map<string, FakeConnection>();
  /** Every read, in order: what the trail records. */
  readonly reads: { connectionId: string; purpose: string }[] = [];
  /** Every use of a custody, as core.custody_uses keeps it. */
  readonly uses: FakeUse[] = [];
  /** The batches' codes, as custody.batch_codes keeps them. */
  readonly codes = new Map<string, { orgId: string; connectionId: string; envelope: CourtEnvelope; until: number }>();
  private sequence = 0;
  private readonly now: () => number;

  constructor(now: () => number = () => Date.now()) {
    this.now = now;
  }

  /** What api.begin_connection does for who manages the firm, and api.begin_custody for a lawyer (`ownerId`). */
  begin(
    orgId: string,
    provider: string,
    externalId: string | null = null,
    custody: CustodyKind | null = null,
    ownerId: string | null = custody ? "lawyer-1" : null,
  ): string {
    for (const connection of this.connections.values()) {
      if (
        connection.orgId === orgId &&
        connection.provider === provider &&
        connection.externalId === externalId &&
        connection.ownerId === ownerId
      ) {
        if (connection.status !== "connected" && connection.status !== "error") connection.status = "pending";
        return connection.id;
      }
    }
    this.sequence += 1;
    const id = `connection-${this.sequence}`;
    this.connections.set(id, {
      id,
      orgId,
      provider,
      externalId,
      custody,
      ownerId,
      status: "pending",
      expiresAt: null,
      metadata: {},
      lastError: null,
      envelope: null,
      sealed: null,
    });
    return id;
  }

  /** What api.disconnect_connection does: the token is discarded at once. */
  disconnect(connectionId: string): void {
    const connection = this.connections.get(connectionId);
    if (!connection) return;
    connection.status = "disconnected";
    connection.envelope = null;
    connection.sealed = null;
    for (const [batch, code] of this.codes) if (code.connectionId === connectionId) this.codes.delete(batch);
  }

  /** The connection, when it exists AND belongs to the firm: one of another firm is not found. */
  private of(place: SealedPlace): FakeConnection | null {
    const connection = this.connections.get(place.connectionId);
    return connection && connection.orgId === place.orgId ? connection : null;
  }

  async store(input: {
    place: SealedPlace;
    envelope: Envelope;
    expiresAt?: string | null;
    metadata?: Record<string, unknown> | null;
  }): Promise<StoreAnswer> {
    const connection = this.of(input.place);
    if (!connection) return { ok: false, code: "not_found" };
    if (connection.custody) return { ok: false, code: "custody" };
    if (connection.status === "disconnected" || connection.status === "expired") {
      return { ok: false, code: connection.status };
    }
    if (input.expiresAt && Date.parse(input.expiresAt) <= this.now()) return { ok: false, code: "already_expired" };
    const replaced = connection.envelope !== null;
    connection.envelope = { ...input.envelope };
    connection.status = "connected";
    connection.expiresAt = input.expiresAt ?? null;
    connection.lastError = null;
    if (input.metadata) connection.metadata = { ...input.metadata };
    return { ok: true, code: replaced ? "replaced" : "stored" };
  }

  async read(place: SealedPlace, purpose: string): Promise<ReadAnswer> {
    const connection = this.of(place);
    if (!connection) return { ok: false, code: "not_found" };
    if (connection.custody) return { ok: false, code: "custody" };
    const usable = connection.status === "connected" || connection.status === "error";
    if (usable && connection.expiresAt && Date.parse(connection.expiresAt) <= this.now()) {
      connection.status = "expired";
      connection.envelope = null;
      return { ok: false, code: "expired" };
    }
    if (connection.status !== "connected" && connection.status !== "error")
      return { ok: false, code: connection.status };
    if (!connection.envelope) return { ok: false, code: "no_secret" };
    this.reads.push({ connectionId: place.connectionId, purpose });
    return {
      ok: true,
      orgId: connection.orgId,
      provider: connection.provider,
      externalId: connection.externalId,
      status: connection.status,
      expiresAt: connection.expiresAt,
      envelope: { ...connection.envelope },
    };
  }

  async reportStatus(place: SealedPlace, ok: boolean, errorCode: string | null = null): Promise<void> {
    const connection = this.of(place);
    if (!connection || (connection.status !== "connected" && connection.status !== "error")) return;
    connection.status = ok ? "connected" : "error";
    connection.lastError = ok ? null : errorCode;
  }

  async rewrapPending(keyVersion: number, limit: number): Promise<SealedPlace[]> {
    return [...this.connections.values()]
      .filter((c) => !c.custody && c.envelope !== null && c.envelope.keyVersion < keyVersion)
      .slice(0, limit)
      .map((c) => ({ orgId: c.orgId, connectionId: c.id }));
  }

  async rewrapRead(place: SealedPlace): Promise<Envelope | null> {
    const connection = this.of(place);
    if (!connection || connection.custody || !connection.envelope) return null;
    return { ...connection.envelope };
  }

  async rewrap(input: { place: SealedPlace; fromVersion: number; envelope: Envelope }): Promise<boolean> {
    const connection = this.of(input.place);
    if (!connection?.envelope || connection.custody || connection.envelope.keyVersion !== input.fromVersion)
      return false;
    connection.envelope = { ...input.envelope };
    return true;
  }

  async discard(place: SealedPlace, code: "key_lost" | "seal_broken"): Promise<void> {
    const connection = this.of(place);
    if (!connection?.envelope || connection.custody) return;
    connection.envelope = null;
    if (connection.status === "connected" || connection.status === "error") {
      connection.status = "error";
      connection.lastError = code;
    }
  }

  async storeCustody(input: {
    place: OwnedPlace;
    sealed: CustodySealed;
    expiresAt: string | null;
  }): Promise<StoreAnswer> {
    const connection = this.of(input.place);
    if (!connection || connection.ownerId !== input.place.ownerId) return { ok: false, code: "not_found" };
    if (!connection.custody) return { ok: false, code: "not_custody" };
    if (connection.status === "disconnected" || connection.status === "expired") {
      return { ok: false, code: connection.status };
    }
    const scheme = connection.custody === "cloud_signature" ? "vault" : "court";
    if (input.sealed.scheme !== scheme) return { ok: false, code: "scheme" };
    if (scheme === "vault") {
      const end = input.expiresAt ? Date.parse(input.expiresAt) : Number.NaN;
      if (!Number.isFinite(end) || end <= this.now()) return { ok: false, code: "already_expired" };
      if (end > this.now() + SEVEN_DAYS_MS) return { ok: false, code: "too_long" };
    } else if (input.expiresAt) return { ok: false, code: "invalid_expiry" };
    const replaced = connection.sealed !== null;
    connection.sealed = { ...input.sealed, at: this.now(), checked: false } as FakeConnection["sealed"];
    connection.status = "connected";
    connection.expiresAt = input.expiresAt;
    connection.lastError = null;
    return { ok: true, code: replaced ? "replaced" : "stored" };
  }

  async openCustody(place: SealedPlace, use: CustodyUse): Promise<CustodyOpenAnswer> {
    const connection = this.of(place);
    if (!connection) return { ok: false, code: "not_found" };
    if (!connection.custody) return { ok: false, code: "not_custody" };
    const purposes =
      connection.custody === "cloud_signature"
        ? ["authorization.check", "filing.package"]
        : ["login.check", "filing.batch"];
    if (!purposes.includes(use.purpose)) return { ok: false, code: "invalid_purpose" };
    const usable = connection.status === "connected" || connection.status === "error";
    if (usable && connection.expiresAt && Date.parse(connection.expiresAt) <= this.now()) {
      connection.status = "expired";
      connection.sealed = null;
      return { ok: false, code: "expired" };
    }
    if (!usable) return { ok: false, code: connection.status };
    const sealed = connection.sealed;
    if (!sealed) return { ok: false, code: "no_secret" };
    if (use.purpose === "authorization.check") {
      if (sealed.checked) return { ok: false, code: "check_used" };
      if (this.now() - sealed.at > CHECK_MINUTES * 60_000) return { ok: false, code: "check_late" };
      sealed.checked = true;
    }
    this.sequence += 1;
    const id = `use-${this.sequence}`;
    this.uses.push({
      id,
      connectionId: connection.id,
      purpose: use.purpose,
      subjectId: use.subjectId ?? null,
      caseId: use.caseId ?? null,
      documents: [...(use.documents ?? [])],
      status: "opened",
      count: null,
      errorCode: null,
    });
    connection.status = "connected";
    return sealed.scheme === "vault"
      ? { ok: true, useId: id, scheme: "vault", envelope: { ...sealed.envelope } }
      : { ok: true, useId: id, scheme: "court", envelope: { ...sealed.envelope } };
  }

  async finishUse(
    place: SealedPlace,
    useId: string,
    ok: boolean,
    count: number | null = null,
    errorCode: string | null = null,
  ): Promise<void> {
    const use = this.uses.find((u) => u.id === useId && u.connectionId === place.connectionId);
    if (!use || use.status !== "opened" || !this.of(place)) return;
    use.status = ok ? "done" : "failed";
    use.count = count;
    use.errorCode = ok ? null : errorCode;
  }

  async endCustody(place: SealedPlace, reason: string): Promise<void> {
    const connection = this.of(place);
    if (!connection?.custody || connection.status === "disconnected") return;
    this.disconnect(connection.id);
    connection.lastError = reason;
  }

  async storeBatchCode(input: { place: OwnedPlace; batchId: string; envelope: CourtEnvelope }): Promise<StoreAnswer> {
    const connection = this.of(input.place);
    if (!connection || connection.ownerId !== input.place.ownerId) return { ok: false, code: "not_found" };
    if (connection.custody !== "court_login") return { ok: false, code: "not_court_login" };
    if (connection.status !== "connected" && connection.status !== "error")
      return { ok: false, code: connection.status };
    const replaced = this.codes.has(input.batchId);
    this.codes.set(input.batchId, {
      orgId: connection.orgId,
      connectionId: connection.id,
      envelope: { ...input.envelope },
      until: this.now() + CODE_MS,
    });
    return { ok: true, code: replaced ? "replaced" : "stored" };
  }

  async takeBatchCode(place: SealedPlace, batchId: string): Promise<CourtEnvelope | null> {
    const code = this.codes.get(batchId);
    if (!code || code.orgId !== place.orgId || code.connectionId !== place.connectionId) return null;
    this.codes.delete(batchId);
    return code.until > this.now() ? code.envelope : null;
  }
}
