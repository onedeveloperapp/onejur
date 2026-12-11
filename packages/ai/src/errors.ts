// Why a call produced no answer, as a short code a run records (parity IA-001, IA-002, IA-008). Never the provider's
// message: it may echo the input, which was a client's document.
import type { AiProviderName } from "@onejur/ai/types";

/**
 * `truncated`: the model ran out of output budget (another try may work; the version's cap is the fix). `blocked`: the
 * provider refused (the same prompt will not pass). `empty` and `invalid_json`: nothing usable came back.
 */
export type StructuredOutputFailure = "truncated" | "blocked" | "empty" | "invalid_json";

export class StructuredOutputError extends Error {
  readonly failure: StructuredOutputFailure;
  readonly provider: AiProviderName;
  readonly finishReason: string | undefined;

  constructor(failure: StructuredOutputFailure, provider: AiProviderName, finishReason?: string) {
    super(`${provider} structured output ${failure}${finishReason ? ` (${finishReason})` : ""}`);
    this.name = "StructuredOutputError";
    this.failure = failure;
    this.provider = provider;
    this.finishReason = finishReason;
  }
}

export function isStructuredOutputError(error: unknown): error is StructuredOutputError {
  // instanceof alone breaks across two copies of this module in one bundle.
  return (
    error instanceof StructuredOutputError ||
    (typeof error === "object" && error !== null && (error as { name?: unknown }).name === "StructuredOutputError")
  );
}

/**
 * Words a provider uses when it refuses the platform's account, whatever was asked: a key it does not know, no credit
 * left. Read beside a 400, 402 or 429 (Anthropic answers an empty balance with a 400); a 401 or 403 is the account by
 * its status alone.
 */
const ACCOUNT_MARKERS = [
  "credit balance",
  "credits are depleted",
  "prepayment",
  "billing",
  "api key not valid",
  "invalid api key",
  "invalid x-api-key",
  "incorrect api key",
];

export interface AiFailure {
  status: number | null;
  /** Trying again later could work. */
  transient: boolean;
  /** The provider refused the platform's account: nothing the work did, and nothing works until the platform fixes it. */
  account: boolean;
}

export function classifyAiError(error: unknown): AiFailure {
  if (isStructuredOutputError(error)) return { status: null, transient: error.failure !== "blocked", account: false };
  const statusProperty = (error as { status?: unknown } | null)?.status;
  const status = typeof statusProperty === "number" && Number.isInteger(statusProperty) ? statusProperty : null;
  const lower = (error instanceof Error ? error.message : String(error ?? "")).toLowerCase();
  if (status === 401 || status === 403) return { status, transient: false, account: true };
  if (status !== null && [400, 402, 429].includes(status) && ACCOUNT_MARKERS.some((m) => lower.includes(m))) {
    return { status, transient: false, account: true };
  }
  if (status === 429 || status === 529) return { status, transient: true, account: false };
  if (status !== null && [408, 409, 500, 502, 503, 504].includes(status))
    return { status, transient: true, account: false };
  // A retired model, a refused request: another try changes nothing.
  if (status !== null && status >= 400 && status < 500) return { status, transient: false, account: false };
  // No status: aborted, timed out, the network.
  return { status, transient: true, account: false };
}

export type ProviderFailureCode = "provider_unavailable" | "provider_rejected" | "provider_account";

/** `provider_unavailable` may work on another try, `provider_rejected` will not, `provider_account` is the platform's. */
export function providerFailureCode(error: unknown): ProviderFailureCode {
  const failure = classifyAiError(error);
  if (failure.account) return "provider_account";
  return failure.transient ? "provider_unavailable" : "provider_rejected";
}
