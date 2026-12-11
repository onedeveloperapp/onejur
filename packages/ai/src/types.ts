// The AI layer's interface (docs/PLANO.md 4.7; parity IA-002). Every model call of OneJur goes through a ChatProvider:
// the Anthropic one over its Messages API, or the one in memory that stands in for it. OpenAI and OpenRouter do not
// come back (no version names them); Gemini stays a name only while decision D26 is open, with no provider built, so a
// version that names it fails recorded as "provider_not_configured" until the owner decides.

export type AiProviderName = "anthropic" | "gemini";

export const AI_PROVIDERS: readonly AiProviderName[] = ["anthropic", "gemini"];

/** How hard a model is asked to think. A version always names one (4.7: effort and output cap are required). */
export type AiEffort = "low" | "medium" | "high" | "xhigh" | "max";

export const AI_EFFORTS: readonly AiEffort[] = ["low", "medium", "high", "xhigh", "max"];

export const isAiEffort = (value: unknown): value is AiEffort => (AI_EFFORTS as readonly unknown[]).includes(value);

export interface ChatAttachment {
  /** `document` is a PDF (mime `application/pdf`); a provider that cannot read one is never sent it. */
  kind: "image" | "audio" | "document";
  mime: string;
  /** The raw bytes, base64 (no data: prefix). */
  dataBase64: string;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  attachments?: ChatAttachment[];
}

/** What one call asks of a model: the version's fields, never a sampling parameter (the current Claude models refuse them). */
export interface CallConfig {
  model: string;
  /** The version's instructions: the stable prefix, marked for the cache. */
  systemPrompt: string;
  /**
   * Stable content of the firm that goes after the instructions and before the variable input (the firm's profile, a
   * model, the library), cached as a second prefix. Never shared between firms: only the platform's instructions are.
   */
  firmPrefix?: string;
  maxTokens: number;
  effort: AiEffort | null;
}

/** The answer's JSON Schema, an object at the root. */
export interface StructuredOutput {
  /** [a-zA-Z0-9_-], up to 64. */
  name: string;
  schema: Record<string, unknown>;
}

/**
 * What one call consumed, as the provider reported it: the only honest input to its cost. A call that could not get
 * it is recorded with no usage, never with a guess (unpriced is never free).
 */
export interface ChatUsage {
  tokensIn: number;
  tokensOut: number;
  /** Input read from the prompt cache. */
  cacheReadTokensIn: number;
  /** Input written to the prompt cache (5 minutes). */
  cacheWriteTokensIn: number;
  /** The model that answered. */
  model: string;
}

export type UsageSink = (usage: ChatUsage) => void;

export interface ChatProvider {
  readonly name: AiProviderName;
  supportsAudio(model: string): boolean;
  supportsDocuments(model: string): boolean;
  /** The answer as a JSON value that the provider constrained to the schema. Usage is reported before any failure. */
  generateStructured(
    config: CallConfig,
    messages: ChatMessage[],
    output: StructuredOutput,
    onUsage: UsageSink,
    signal?: AbortSignal,
  ): Promise<unknown>;
  /** Text as it is written, for an answer a person watches (the one exception of rule 6, 4.5). */
  streamText(
    config: CallConfig,
    messages: ChatMessage[],
    onUsage: UsageSink,
    signal?: AbortSignal,
  ): AsyncGenerator<string>;
  /** Whether the platform's account at the provider answers (its key, its credit), with nothing of a firm in it. */
  check(model: string, signal?: AbortSignal): Promise<{ ok: true } | { ok: false; code: string }>;
}

/** Hands usage on without letting a metering bug break a call: bookkeeping never fails the work. */
export function reportUsage(onUsage: UsageSink | undefined, usage: ChatUsage): void {
  if (!onUsage) return;
  try {
    onUsage(usage);
  } catch {
    // Deliberately swallowed.
  }
}
