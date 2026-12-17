// The provider of a firm's signature account, for the worker (docs/PLANO.md 4.6; parity CA-049, CA-050): ZapSign or
// D4Sign with the token the vault opens for one declared use, or the stand-in that plays a signature platform in
// development (SIGNATURES_SIMULATOR), kept in the database so the client signs on its page and the worker reads it
// back as it reads ZapSign, for a firm whose simulators the operator keeps on (the user, 2026-12-16). Production never
// takes the stand-in.
import { createHash, randomBytes } from "node:crypto";
import {
  D4SignProvider,
  d4signKeyMatches,
  d4signWebhookUrl,
  readD4SignWebhook,
} from "@onejur/signatures/providers/d4sign";
import {
  readZapSignWebhook,
  webhookSecretHash,
  ZAPSIGN_WEBHOOK_HEADER,
  ZapSignProvider,
  zapSignExternalId,
} from "@onejur/signatures/providers/zapsign";
import {
  type AccountSignatureProvider,
  type CancelAnswer,
  type CreateEnvelopeInput,
  type Envelope,
  EnvelopeNotSignedError,
  type EnvelopeStatus,
  SignatureAuthError,
  type SignedDocument,
  SignatureUnavailableError,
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

/** Where ZapSign posts the events of a firm's account: one webhook for the account, with the connection's header. */
export const ZAPSIGN_WEBHOOK_PATH = "/api/webhooks/zapsign";

/** What the database keeps to take a delivery of an envelope: the hash of its connection's secret and its document. */
export interface DeliveryTarget {
  secret_sha256: string;
  provider_id: string | null;
}

/**
 * The readers of a webhook delivery (parity CA-050), here so a route never builds on a provider: which envelope it
 * names, and whether it carries that envelope's connection's secret and names its document. What it says is never the
 * state: the envelope is read again from the provider.
 */
export const signatureDeliveries = {
  zapsign: {
    header: ZAPSIGN_WEBHOOK_HEADER,
    envelopeOf: (body: string): string | null => zapSignExternalId(body),
    takes(body: string, header: string | null, target: DeliveryTarget): boolean {
      const event = readZapSignWebhook({ header, secretSha256: target.secret_sha256, body });
      return event !== null && (target.provider_id === null || event.documentToken === target.provider_id);
    },
  },
  d4sign: {
    /** The document a delivery's fields name, or null when they are not D4Sign's. */
    documentOf: (fields: Record<string, unknown>): string | null => readD4SignWebhook(fields)?.documentUuid ?? null,
    takes(document: string, key: string | null, target: DeliveryTarget): boolean {
      return (
        d4signKeyMatches(key, target.secret_sha256) && (target.provider_id === null || target.provider_id === document)
      );
    },
  },
};

/** What who manages the firm gives to connect its signature account (parity CA-050). */
export interface SignatureAccountGiven {
  method: "zapsign" | "d4sign";
  environment: "production" | "sandbox";
  /** ZapSign's API token, or D4Sign's tokenAPI. */
  token: string;
  /** D4Sign's cryptKey, where the account turned it on. */
  cryptKey: string | null;
  /** The D4Sign safe chosen, when the account has more than one. */
  safe: string | null;
  /** The webhook OneJur registered at ZapSign when this account was connected before, taken away once the new one is. */
  previousWebhook: string | null;
}

/** What the platform said of the account: ready to be sealed, a safe to choose, or a refusal's short code. */
export type SignatureAccountChecked =
  | { kind: "ready"; payload: Record<string, string>; metadata: Record<string, string>; label: string }
  | { kind: "choose_safe"; safes: { uuid: string; name: string }[] }
  | { kind: "refused"; code: string };

/**
 * Checks a firm's signature account at its platform before anything is sealed (parity CA-050), and prepares what the
 * vault keeps: ZapSign is asked first whether the account may create documents through the API (its "Plano de API" in
 * production), then takes the account's webhook (OneJur's address, with a header carrying a new secret), which only
 * a token that opens the account can do; D4Sign lists the account's safes, which only keys that open it can read, and
 * the papers go into the one safe it has or the one chosen. The secret's hash stays beside the connection, for the
 * webhook routes; the secret itself, only in the seal (D4Sign writes it in each document's address) or at ZapSign.
 * Nothing typed is ever logged or returned.
 */
export async function checkSignatureAccount(
  given: SignatureAccountGiven,
  options: { fetch?: typeof fetch; origin?: string | null } = {},
): Promise<SignatureAccountChecked> {
  const origin = options.origin === undefined ? appOrigin() : options.origin;
  if (!origin) return { kind: "refused", code: "origin_missing" };
  const secret = randomBytes(32).toString("base64url");
  const sandbox = given.environment === "sandbox";
  const refusal = (error: unknown): SignatureAccountChecked => {
    if (error instanceof SignatureAuthError) return { kind: "refused", code: "signature_token_refused" };
    if (error instanceof SignatureUnavailableError && error.code === "provider_rate_limited") {
      return { kind: "refused", code: "signature_rate_limited" };
    }
    return { kind: "refused", code: "signature_provider_unavailable" };
  };
  if (given.method === "zapsign") {
    const provider = new ZapSignProvider({
      apiToken: given.token,
      environment: given.environment,
      ...(options.fetch ? { fetch: options.fetch } : {}),
    });
    let webhookId: string;
    try {
      // An account with no "Plano de API" takes the webhook but refuses every document in production: said now,
      // before anything is kept, by a body that can never become a document.
      if (await provider.apiPlanMissing()) return { kind: "refused", code: "signature_api_plan" };
      webhookId = await provider.registerWebhook({ url: `${origin}${ZAPSIGN_WEBHOOK_PATH}`, secret });
    } catch (error) {
      return refusal(error);
    }
    if (given.previousWebhook && given.previousWebhook !== webhookId) {
      // The account's old webhook carries a secret no connection keeps: taken away, and nothing lost if it fails.
      await provider.deleteWebhook(given.previousWebhook).catch(() => undefined);
    }
    return {
      kind: "ready",
      payload: { api_token: given.token, environment: given.environment },
      metadata: { environment: given.environment, webhook_sha256: webhookSecretHash(secret), webhook_id: webhookId },
      label: sandbox ? "ZapSign, conta de teste" : "ZapSign",
    };
  }
  const provider = new D4SignProvider({
    tokenApi: given.token,
    cryptKey: given.cryptKey,
    environment: given.environment,
    ...(options.fetch ? { fetch: options.fetch } : {}),
  });
  let safes: { uuid: string; name: string }[];
  try {
    safes = await provider.listSafes();
  } catch (error) {
    return refusal(error);
  }
  if (safes.length === 0) return { kind: "refused", code: "signature_no_safe" };
  const safe = given.safe ? safes.find((s) => s.uuid === given.safe) : safes.length === 1 ? safes[0] : undefined;
  if (given.safe && !safe) return { kind: "refused", code: "signature_safe_unknown" };
  if (!safe) return { kind: "choose_safe", safes };
  return {
    kind: "ready",
    payload: {
      token_api: given.token,
      ...(given.cryptKey ? { crypt_key: given.cryptKey } : {}),
      safe_uuid: safe.uuid,
      environment: given.environment,
      webhook_secret: secret,
    },
    metadata: {
      environment: given.environment,
      webhook_sha256: webhookSecretHash(secret),
      safe_name: safe.name.slice(0, 120),
    },
    label: sandbox ? "D4Sign, conta de teste" : "D4Sign",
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
