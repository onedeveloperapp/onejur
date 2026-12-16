// The provider of a firm's signature account, for the worker (docs/PLANO.md 4.6; parity CA-049, CA-050): ZapSign or
// D4Sign with the token the vault opens for one declared use, or the stand-in that plays a signature platform in
// development (SIGNATURES_SIMULATOR), kept in the database so the client signs on its page and the worker reads it
// back as it reads ZapSign, for a firm whose simulators the operator keeps on (the user, 2026-12-16). Production never
// takes the stand-in.
import { createHash } from "node:crypto";
import { D4SignProvider, d4signWebhookUrl } from "@onejur/signatures/providers/d4sign";
import { ZapSignProvider } from "@onejur/signatures/providers/zapsign";
import {
  type AccountSignatureProvider,
  type CancelAnswer,
  type CreateEnvelopeInput,
  type Envelope,
  EnvelopeNotSignedError,
  type EnvelopeStatus,
  type SignedDocument,
} from "@onejur/signatures/types";
import type { Sql } from "postgres";
import { firmSimulated, isProduction } from "./stand-in.ts";
import { workerVault } from "./vault.ts";

/** Whose account an envelope goes through. */
export interface SignatureAccount {
  org_id: string;
  method: "zapsign" | "d4sign" | "simulador";
  connection_id: string | null;
}

/** The app's own address, where the stand-in's page and D4Sign's webhook live; null when it is not set. */
export function appOrigin(): string | null {
  return process.env.APP_ORIGIN?.trim().replace(/\/+$/u, "") || null;
}

export type ProviderAccess =
  | { kind: "ready"; provider: AccountSignatureProvider; report: (ok: boolean, code?: string) => Promise<void> }
  | { kind: "refused"; code: string };

/**
 * The provider of an envelope's account, for one use (`signature.open`, `signature.sync`, `signature.cancel`): the
 * stand-in for a firm on its simulators outside production; ZapSign or D4Sign with the token the vault opens, the read
 * recorded with its purpose. A refusal is a short code: the account is gone, cut, or its token does not open; the
 * stand-in in production, or for a firm whose simulators the operator turned off.
 */
export async function providerFor(sql: Sql, target: SignatureAccount, purpose: string): Promise<ProviderAccess> {
  const none = async () => {};
  if (target.method === "simulador") {
    if (isProduction()) return { kind: "refused", code: "simulator_in_production" };
    if (!(await firmSimulated(sql, target.org_id))) return { kind: "refused", code: "simulator_off" };
    const origin = appOrigin();
    if (!origin) return { kind: "refused", code: "origin_missing" };
    return { kind: "ready", provider: new SimulatedSignatures(sql, target.org_id, origin), report: none };
  }
  if (!target.connection_id) return { kind: "refused", code: "account_missing" };
  const vault = workerVault(sql);
  if (!vault) return { kind: "refused", code: "vault_unavailable" };
  const place = { orgId: target.org_id, connectionId: target.connection_id };
  const opened = await vault.open(place, purpose);
  if (opened.kind !== "opened") return { kind: "refused", code: "account_unavailable" };
  const token = opened.payload;
  const report = (ok: boolean, code?: string) => vault.report(place, ok, code ?? null);
  const environment = token.environment === "sandbox" ? "sandbox" : "production";
  if (target.method === "zapsign") {
    if (!token.api_token) return { kind: "refused", code: "account_unavailable" };
    return { kind: "ready", provider: new ZapSignProvider({ apiToken: token.api_token, environment }), report };
  }
  if (!token.token_api) return { kind: "refused", code: "account_unavailable" };
  const origin = appOrigin();
  const secret = token.webhook_secret;
  return {
    kind: "ready",
    provider: new D4SignProvider({
      tokenApi: token.token_api,
      cryptKey: token.crypt_key ?? null,
      environment,
      safeUuid: token.safe_uuid ?? null,
      webhookFor: origin && secret ? (external) => d4signWebhookUrl(origin, external, secret) : undefined,
    }),
    report,
  };
}

const STATUS: Record<string, EnvelopeStatus> = {
  pending: "pending",
  signed: "signed",
  refused: "refused",
  expired: "expired",
  // A cancelled one reads as ended: nobody signs it any more.
  cancelled: "expired",
};

interface Simulated {
  id: string;
  external_id: string;
  status: string;
  signers: { name: string; signed_at: string | null }[];
}

/**
 * The stand-in of a signature platform (SIGNATURES_SIMULATOR): it keeps what a vendor keeps of an envelope in
 * docs.simulated_envelopes, gives each signer an address on its own page (/simulador/assinatura/{id}/{n}), where they
 * sign or refuse, and answers the reads as ZapSign would. The "signed" PDF is the original with a marker appended, so
 * the two files differ; it is not a signature.
 */
export class SimulatedSignatures implements AccountSignatureProvider {
  readonly name = "simulador";

  private readonly sql: Sql;
  private readonly orgId: string;
  private readonly origin: string;

  constructor(sql: Sql, orgId: string, origin: string) {
    this.sql = sql;
    this.orgId = orgId;
    this.origin = origin;
  }

  async createEnvelope(input: CreateEnvelopeInput): Promise<Envelope> {
    if (input.signers.length === 0) throw new Error("an envelope needs at least one signer");
    const names = input.signers.map((s) => s.name);
    const [row] = await this.sql<{ id: string }[]>`
      select worker.simulator_create(${this.orgId}::uuid, ${input.externalId}, ${input.title}, ${names}::text[],
        ${Buffer.from(input.pdf)}) as id`;
    const id = row!.id;
    return {
      id,
      externalId: input.externalId,
      status: "pending",
      signers: names.map((name, i) => ({
        name,
        signUrl: `${this.origin}/simulador/assinatura/${id}/${i + 1}`,
        signedAt: null,
      })),
    };
  }

  async getStatus(envelopeId: string): Promise<Envelope | null> {
    const [row] = await this.sql<{ s: Simulated | null }[]>`select worker.simulator_read(${envelopeId}) as s`;
    const s = row?.s;
    if (!s) return null;
    return {
      id: s.id,
      externalId: s.external_id,
      status: STATUS[s.status] ?? "pending",
      signers: s.signers.map((x, i) => ({
        name: x.name,
        signUrl: `${this.origin}/simulador/assinatura/${s.id}/${i + 1}`,
        signedAt: x.signed_at,
      })),
    };
  }

  async downloadSigned(envelopeId: string, known?: Envelope | null): Promise<SignedDocument> {
    const envelope = known ?? (await this.getStatus(envelopeId));
    if (!envelope) throw new EnvelopeNotSignedError(envelopeId, "unknown");
    if (envelope.status !== "signed") throw new EnvelopeNotSignedError(envelopeId, envelope.status);
    const [row] = await this.sql<{ pdf: Buffer | null }[]>`select worker.simulator_pdf(${envelopeId}) as pdf`;
    if (!row?.pdf) throw new EnvelopeNotSignedError(envelopeId, "unknown");
    const marker = Buffer.from(`\n%% assinado no simulador de assinatura: ${envelopeId}\n`, "latin1");
    const pdf = new Uint8Array(Buffer.concat([row.pdf, marker]));
    return {
      pdf,
      sha256: createHash("sha256").update(pdf).digest("hex"),
      evidence: envelope.signers.map((s) => ({ signerName: s.name, signedAt: s.signedAt ?? "" })),
    };
  }

  async cancelDocument(envelopeId: string): Promise<CancelAnswer> {
    const [row] = await this.sql<{ a: CancelAnswer }[]>`select worker.simulator_cancel(${envelopeId}) as a`;
    return row?.a ?? "not_found";
  }
}
