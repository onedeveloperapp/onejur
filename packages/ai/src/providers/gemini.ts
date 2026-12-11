// Gemini through its REST API (generateContent; docs/PLANO.md 4.7; parity IA-067), the provider of what a model hears:
// Anthropic's takes no audio, so the transcription of a client's audio runs here, as long as the owner keeps Gemini
// for it (D26). No SDK: one fetch per call, the key in a header, the answer constrained by the version's JSON Schema.
// On Gemini 3 the output cap covers the model's thinking too, so a structured call gets room for it on top of the
// version's cap (the old platform's lesson: answers cut in the middle of the JSON). The audio a model hears is an
// input token like the others: Gemini 3.6 Flash prices it as text (the pricing page, read on 2026-12-11); the cache is
// implicit, read and reported, never written by a call.
import { providerFailureCode, StructuredOutputError } from "@onejur/ai/errors";
import {
  type CallConfig,
  type ChatMessage,
  type ChatProvider,
  type ChatUsage,
  reportUsage,
  type StructuredOutput,
  type UsageSink,
} from "@onejur/ai/types";

export const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
/** The thinking a structured call may spend before its answer, on top of the version's cap. */
export const REASONING_ROOM = 2048;
export const GEMINI_TIMEOUT_MS = 90_000;

/** The reasons an answer stopped that mean the provider refused it: the same request will not pass. */
const BLOCKED = new Set([
  "SAFETY",
  "RECITATION",
  "BLOCKLIST",
  "PROHIBITED_CONTENT",
  "SPII",
  "IMAGE_SAFETY",
  "LANGUAGE",
]);

/** A refusal of the API with its status, read by classifyAiError (the account, a passing failure, a bad request). */
export class GeminiHttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "GeminiHttpError";
    this.status = status;
  }
}

interface Part {
  text?: string;
  thought?: boolean;
  inlineData?: { mimeType: string; data: string };
}

interface GenerateResponse {
  candidates?: { content?: { parts?: Part[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  usageMetadata?: {
    promptTokenCount?: number;
    cachedContentTokenCount?: number;
    candidatesTokenCount?: number;
    thoughtsTokenCount?: number;
  };
  modelVersion?: string;
}

/** The thinking is billed as output, and what the implicit cache served is a read, apart from the rest of the input. */
function usageOf(metadata: GenerateResponse["usageMetadata"], model: string): ChatUsage {
  const prompt = metadata?.promptTokenCount ?? 0;
  const cached = Math.min(prompt, metadata?.cachedContentTokenCount ?? 0);
  return {
    tokensIn: prompt - cached,
    tokensOut: (metadata?.candidatesTokenCount ?? 0) + (metadata?.thoughtsTokenCount ?? 0),
    cacheReadTokensIn: cached,
    cacheWriteTokensIn: 0,
    model,
  };
}

/** The files first (an audio, an image, a PDF, each as inline data), then the text. */
function contentsOf(messages: ChatMessage[]) {
  return messages.map((message) => ({
    role: message.role === "assistant" ? "model" : "user",
    parts: [
      ...(message.attachments ?? []).map((attachment) => ({
        inlineData: { mimeType: attachment.mime, data: attachment.dataBase64 },
      })),
      { text: message.content || "(sem texto)" },
    ],
  }));
}

/** The instructions, then the firm's stable content: Gemini caches a repeated prefix by itself. */
function systemOf(config: CallConfig) {
  const parts = [{ text: config.systemPrompt }];
  if (config.firmPrefix) parts.push({ text: config.firmPrefix });
  return { parts };
}

/** The words of an event, never its thinking: a piece of a stream as it came, a whole answer trimmed. */
const textOf = (response: GenerateResponse): string =>
  (response.candidates?.[0]?.content?.parts ?? [])
    .filter((part) => !part.thought && typeof part.text === "string")
    .map((part) => part.text)
    .join("");
const answerText = (response: GenerateResponse): string => textOf(response).trim();

export interface GeminiOptions {
  apiKey: string;
  /** Only a test gives another (the recorded answers). */
  fetch?: typeof fetch;
  timeoutMs?: number;
}

export class GeminiProvider implements ChatProvider {
  readonly name = "gemini" as const;
  private readonly options: GeminiOptions;

  constructor(options: GeminiOptions) {
    if (!options.apiKey) throw new Error("GEMINI_API_KEY is not set");
    this.options = options;
  }

  supportsAudio(): boolean {
    return true;
  }

  supportsDocuments(): boolean {
    return true;
  }

  /** One request with the key in its header and a deadline of its own; a refusal becomes a GeminiHttpError. */
  private async post(path: string, body: unknown, signal?: AbortSignal): Promise<Response> {
    const deadline = AbortSignal.timeout(this.options.timeoutMs ?? GEMINI_TIMEOUT_MS);
    const response = await (this.options.fetch ?? fetch)(`${GEMINI_BASE}/${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { "x-goog-api-key": this.options.apiKey, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
    });
    if (!response.ok) {
      const answer = (await response.json().catch(() => null)) as { error?: { message?: unknown } } | null;
      // The provider's words only for classifying the account; never stored (a run keeps a code).
      throw new GeminiHttpError(response.status, String(answer?.error?.message ?? `gemini ${response.status}`));
    }
    return response;
  }

  async generateStructured(
    config: CallConfig,
    messages: ChatMessage[],
    output: StructuredOutput,
    onUsage: UsageSink,
    signal?: AbortSignal,
  ): Promise<unknown> {
    const response = await this.post(
      `${encodeURIComponent(config.model)}:generateContent`,
      {
        systemInstruction: systemOf(config),
        contents: contentsOf(messages),
        generationConfig: {
          maxOutputTokens: config.maxTokens + REASONING_ROOM,
          responseMimeType: "application/json",
          responseJsonSchema: output.schema,
        },
      },
      signal,
    );
    const answer = (await response.json()) as GenerateResponse;
    // Reported before the failure checks: a call cut at its cap or refused was still billed.
    reportUsage(onUsage, usageOf(answer.usageMetadata, answer.modelVersion ?? config.model));
    if (answer.promptFeedback?.blockReason) {
      throw new StructuredOutputError("blocked", "gemini", answer.promptFeedback.blockReason);
    }
    const reason = answer.candidates?.[0]?.finishReason;
    if (reason === "MAX_TOKENS") throw new StructuredOutputError("truncated", "gemini", reason);
    if (reason && BLOCKED.has(reason)) throw new StructuredOutputError("blocked", "gemini", reason);
    const text = answerText(answer);
    if (!text) throw new StructuredOutputError("empty", "gemini", reason);
    try {
      return JSON.parse(text) as unknown;
    } catch {
      throw new StructuredOutputError("invalid_json", "gemini", reason);
    }
  }

  async *streamText(
    config: CallConfig,
    messages: ChatMessage[],
    onUsage: UsageSink,
    signal?: AbortSignal,
  ): AsyncGenerator<string> {
    const response = await this.post(
      `${encodeURIComponent(config.model)}:streamGenerateContent?alt=sse`,
      {
        systemInstruction: systemOf(config),
        contents: contentsOf(messages),
        generationConfig: { maxOutputTokens: config.maxTokens + REASONING_ROOM },
      },
      signal,
    );
    if (!response.body) throw new StructuredOutputError("empty", "gemini");
    const decoder = new TextDecoder();
    let pending = "";
    let last: GenerateResponse | null = null;
    const chunks = function* (lines: string[]): Generator<GenerateResponse> {
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (!data) continue;
        try {
          yield JSON.parse(data) as GenerateResponse;
        } catch {
          // A line that is not an event of the API is skipped.
        }
      }
    };
    for await (const bytes of response.body as unknown as AsyncIterable<Uint8Array>) {
      pending += decoder.decode(bytes, { stream: true });
      const lines = pending.split(/\r?\n/u);
      pending = lines.pop() ?? "";
      for (const chunk of chunks(lines)) {
        // Every event carries the usage so far; the last carries the whole.
        last = chunk.usageMetadata ? chunk : (last ?? chunk);
        const text = textOf(chunk);
        if (text) yield text;
      }
    }
    for (const chunk of chunks([pending])) {
      last = chunk.usageMetadata ? chunk : (last ?? chunk);
      const text = textOf(chunk);
      if (text) yield text;
    }
    reportUsage(onUsage, usageOf(last?.usageMetadata, last?.modelVersion ?? config.model));
  }

  /** The model's own record, which answers only to a key the provider knows: nothing is generated, nothing billed. */
  async check(model: string, signal?: AbortSignal): Promise<{ ok: true } | { ok: false; code: string }> {
    try {
      await this.post(encodeURIComponent(model), undefined, signal);
      return { ok: true };
    } catch (error) {
      return { ok: false, code: providerFailureCode(error) };
    }
  }
}
