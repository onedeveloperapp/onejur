import {
  digits,
  documentOk,
  toCents,
  toReais,
  type BillingCode,
  type BillingProvider,
  type BillingResult,
  type Charge,
  type ChargeStatus,
  type Method,
  type Payer,
  type PixCode,
  type SubscriptionStart,
} from "@onejur/billing/types";

export const ASAAS_SANDBOX = "https://api-sandbox.asaas.com/v3";
export const ASAAS_PRODUCTION = "https://api.asaas.com/v3";

export interface AsaasOptions {
  /** The account's key (`ASAAS_API_KEY`): sent only in the `access_token` header. */
  apiKey: string;
  /** The sandbox unless said otherwise; an empty value counts as unset. */
  baseUrl?: string | null;
  fetch?: typeof fetch;
  timeoutMs?: number;
  /** How long to wait between the reads of a new subscription's first charge (the tests pass 0). */
  pollMs?: number;
}

type Fields = Record<string, unknown>;
type Answer = { ok: true; body: Fields } | { ok: false; code: BillingCode; detail?: string };

const text = (value: unknown): string | null => (typeof value === "string" && value.length > 0 ? value : null);
const list = (body: Fields): Fields[] =>
  Array.isArray(body.data) ? body.data.filter((row): row is Fields => row !== null && typeof row === "object") : [];

/** An answer the provider refused, as a code: its own code is kept in `detail`, its words never. */
export function codeOfAsaas(status: number, body: unknown): { code: BillingCode; detail?: string } {
  const errors = (body as { errors?: Array<{ code?: unknown }> } | null)?.errors;
  const detail = Array.isArray(errors) && typeof errors[0]?.code === "string" ? errors[0].code : undefined;
  if (status === 429 || status >= 500) return { code: "unavailable", ...(detail ? { detail } : {}) };
  if (status === 404) return { code: "not_found", ...(detail ? { detail } : {}) };
  if (detail && /cpfcnpj/iu.test(detail)) return { code: "document_invalid", detail };
  return { code: "refused", ...(detail ? { detail } : { detail: `http_${status}` }) };
}

const STATUS: Record<string, ChargeStatus> = {
  PENDING: "pending",
  OVERDUE: "overdue",
  RECEIVED: "paid",
  CONFIRMED: "paid",
  RECEIVED_IN_CASH: "paid",
  REFUNDED: "refunded",
};
const METHOD: Record<string, Method> = { PIX: "pix", CREDIT_CARD: "credit_card" };

function chargeOf(row: Fields): Charge | null {
  const id = text(row.id);
  const dueDate = text(row.dueDate);
  const invoiceUrl = text(row.invoiceUrl);
  if (!id || !dueDate || !invoiceUrl || row.deleted === true) return null;
  return {
    id,
    status: STATUS[text(row.status) ?? ""] ?? "other",
    method: METHOD[text(row.billingType) ?? ""] ?? null,
    valueCents: toCents(row.value),
    dueDate: dueDate.slice(0, 10),
    invoiceUrl,
  };
}

/** The provider's "2022-06-24 23:59:59" is Brasília's own time, which has kept -03:00 all year since 2019. */
function brasilia(value: unknown): string | null {
  const found = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})$/u.exec(text(value) ?? "");
  return found ? `${found[1]}T${found[2]}-03:00` : null;
}

const oldest = (charges: Charge[]): Charge | null =>
  charges.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.id.localeCompare(b.id))[0] ?? null;

/**
 * Asaas over its REST API v3 (its reference, read on 2026-12-10), with no library: the key in `access_token`, a
 * `User-Agent` the provider asks of accounts opened since 2024, an answer's code read from `errors[0].code`. Written
 * from the reference and the answers it documents; it has not yet run against an Asaas account (the sandbox key is the
 * owner's).
 */
export class AsaasBilling implements BillingProvider {
  readonly name = "asaas" as const;
  private readonly base: string;
  private readonly apiKey: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;
  private readonly pollMs: number;

  constructor(options: AsaasOptions) {
    this.base = (options.baseUrl?.trim() || ASAAS_SANDBOX).replace(/\/+$/u, "");
    this.apiKey = options.apiKey;
    this.fetchImpl = options.fetch ?? fetch;
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.pollMs = options.pollMs ?? 700;
  }

  private async call(method: string, route: string, body: unknown, signal: AbortSignal | undefined): Promise<Answer> {
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.base}${route}`, {
        method,
        headers: {
          access_token: this.apiKey,
          "user-agent": "OneJur",
          accept: "application/json",
          ...(body === undefined ? {} : { "content-type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.any([AbortSignal.timeout(this.timeoutMs), ...(signal ? [signal] : [])]),
      });
    } catch {
      return { ok: false, code: "unavailable" };
    }
    const answer = (await response.json().catch(() => null)) as unknown;
    if (!response.ok) return { ok: false, ...codeOfAsaas(response.status, answer) };
    return answer !== null && typeof answer === "object" && !Array.isArray(answer)
      ? { ok: true, body: answer as Fields }
      : { ok: false, code: "unavailable", detail: "unreadable" };
  }

  async ensureCustomer(payer: Payer, signal?: AbortSignal): Promise<BillingResult<{ customerId: string }>> {
    const document = digits(payer.document);
    if (!documentOk(document)) return { ok: false, code: "document_invalid" };

    const mine = await this.call(
      "GET",
      `/customers?externalReference=${encodeURIComponent(payer.firmId)}`,
      undefined,
      signal,
    );
    if (!mine.ok) return mine;
    const found = list(mine.body).find((row) => row.deleted !== true && text(row.id));
    if (found) return { ok: true, customerId: text(found.id)! };

    // A customer made in the panel, or by a call whose answer was lost before the reference was written: kept, and
    // stamped with the firm so the next call finds it by the firm.
    const same = await this.call("GET", `/customers?cpfCnpj=${document}`, undefined, signal);
    if (!same.ok) return same;
    const byDocument = list(same.body).find((row) => row.deleted !== true && text(row.id));
    if (byDocument) {
      const id = text(byDocument.id)!;
      const stamped = await this.call(
        "PUT",
        `/customers/${encodeURIComponent(id)}`,
        { externalReference: payer.firmId },
        signal,
      );
      return stamped.ok ? { ok: true, customerId: id } : stamped;
    }

    const phone = digits(payer.phone);
    const made = await this.call(
      "POST",
      "/customers",
      {
        name: payer.name,
        cpfCnpj: document,
        email: payer.email,
        externalReference: payer.firmId,
        ...(digits(payer.postalCode).length === 8 ? { postalCode: digits(payer.postalCode) } : {}),
        ...(payer.addressNumber?.trim() ? { addressNumber: payer.addressNumber.trim() } : {}),
        ...(phone.length === 10 || phone.length === 11 ? { mobilePhone: phone } : {}),
      },
      signal,
    );
    if (!made.ok) return made;
    const id = text(made.body.id);
    return id ? { ok: true, customerId: id } : { ok: false, code: "unavailable", detail: "no_id" };
  }

  private async liveSubscription(customerId: string, reference: string, signal?: AbortSignal) {
    const answer = await this.call(
      "GET",
      `/subscriptions?customer=${encodeURIComponent(customerId)}`,
      undefined,
      signal,
    );
    if (!answer.ok) return answer;
    const row = list(answer.body).find(
      (item) => item.deleted !== true && text(item.status) === "ACTIVE" && text(item.externalReference) === reference,
    );
    return { ok: true as const, id: row ? text(row.id) : null };
  }

  async startSubscription(
    input: SubscriptionStart,
    signal?: AbortSignal,
  ): Promise<BillingResult<{ subscriptionId: string; adopted: boolean; charge: Charge | null; pix: PixCode | null }>> {
    if (!Number.isInteger(input.valueCents) || input.valueCents <= 0)
      return { ok: false, code: "refused", detail: "value" };
    const live = await this.liveSubscription(input.customerId, input.reference, signal);
    if (!live.ok) return live;

    let subscriptionId = live.id;
    const adopted = subscriptionId !== null;
    if (!subscriptionId) {
      const body = {
        customer: input.customerId,
        billingType: input.method === "pix" ? "PIX" : "CREDIT_CARD",
        value: toReais(input.valueCents),
        nextDueDate: input.firstDue,
        cycle: input.cycle === "yearly" ? "YEARLY" : "MONTHLY",
        description: input.description.slice(0, 500),
        externalReference: input.reference,
      };
      const returnUrl = input.returnUrl && input.returnUrl.length <= 255 ? input.returnUrl : null;
      let made = await this.call(
        "POST",
        "/subscriptions",
        returnUrl ? { ...body, callback: { successUrl: returnUrl, autoRedirect: true } } : body,
        signal,
      );
      // An account may refuse the address it sends the person back to: a 400 made nothing, so the same subscription
      // goes again without it, and the page the person pays on stays the provider's.
      if (!made.ok && made.code === "refused" && returnUrl)
        made = await this.call("POST", "/subscriptions", body, signal);
      if (!made.ok) return made;
      subscriptionId = text(made.body.id);
      if (!subscriptionId) return { ok: false, code: "unavailable", detail: "no_id" };
    }

    let charge: Charge | null = null;
    for (let round = 0; round < 6 && !charge; round += 1) {
      if (round > 0 && this.pollMs > 0) await new Promise((done) => setTimeout(done, this.pollMs));
      const open = await this.openCharge(subscriptionId, signal);
      if (open.ok) charge = open.charge;
    }
    let pix: PixCode | null = null;
    if (charge && input.method === "pix") {
      const code = await this.pixCode(charge.id, signal);
      pix = code.ok ? code.pix : null;
    }
    return { ok: true, subscriptionId, adopted, charge, pix };
  }

  async openCharge(subscriptionId: string, signal?: AbortSignal): Promise<BillingResult<{ charge: Charge | null }>> {
    for (const status of ["OVERDUE", "PENDING"]) {
      const answer = await this.call(
        "GET",
        `/subscriptions/${encodeURIComponent(subscriptionId)}/payments?status=${status}`,
        undefined,
        signal,
      );
      if (!answer.ok) return answer;
      const charge = oldest(
        list(answer.body)
          .map(chargeOf)
          .filter((item): item is Charge => item !== null),
      );
      if (charge) return { ok: true, charge };
    }
    return { ok: true, charge: null };
  }

  async pixCode(chargeId: string, signal?: AbortSignal): Promise<BillingResult<{ pix: PixCode | null }>> {
    const answer = await this.call("GET", `/payments/${encodeURIComponent(chargeId)}/pixQrCode`, undefined, signal);
    if (!answer.ok) return answer;
    const image = text(answer.body.encodedImage);
    const copyPaste = text(answer.body.payload);
    return {
      ok: true,
      pix: image && copyPaste ? { chargeId, image, copyPaste, expiresAt: brasilia(answer.body.expirationDate) } : null,
    };
  }

  async changeValue(
    subscriptionId: string,
    valueCents: number,
    description: string,
    signal?: AbortSignal,
  ): Promise<BillingResult> {
    if (!Number.isInteger(valueCents) || valueCents <= 0) return { ok: false, code: "refused", detail: "value" };
    const answer = await this.call(
      "PUT",
      `/subscriptions/${encodeURIComponent(subscriptionId)}`,
      { value: toReais(valueCents), description: description.slice(0, 500), updatePendingPayments: true },
      signal,
    );
    return answer.ok ? { ok: true } : answer;
  }

  async endOn(subscriptionId: string, lastDay: string | null, signal?: AbortSignal): Promise<BillingResult> {
    const answer = await this.call(
      "PUT",
      `/subscriptions/${encodeURIComponent(subscriptionId)}`,
      { endDate: lastDay },
      signal,
    );
    return answer.ok ? { ok: true } : answer;
  }

  async cancel(subscriptionId: string, signal?: AbortSignal): Promise<BillingResult> {
    const answer = await this.call("DELETE", `/subscriptions/${encodeURIComponent(subscriptionId)}`, undefined, signal);
    return answer.ok || answer.code === "not_found" ? { ok: true } : answer;
  }

  async pixAvailable(signal?: AbortSignal): Promise<boolean> {
    const answer = await this.call("GET", "/pix/addressKeys", undefined, signal);
    return answer.ok && list(answer.body).some((row) => text(row.status) === "ACTIVE");
  }
}
