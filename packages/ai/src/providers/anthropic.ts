// Claude through the Messages API (`@anthropic-ai/sdk` 1.18.0; docs/PLANO.md 4.7; parity IA-002). Written for the
// current models: no sampling parameter is sent (Opus 5.5 refuses any), structured output is `output_config.format`
// (a forced tool choice is refused), and how hard the model thinks is `output_config.effort`, the version's field;
// thinking itself is never configured (Opus 5.5 refuses to have it turned off). The requests are made for the cache:
// the platform's instructions are the first prefix, the firm's stable content (its profile, a model, the library) the
// second, the variable input after both; the cache's reads and writes are reported for the ledger to price.
import Anthropic from "@anthropic-ai/sdk";

import { providerFailureCode, StructuredOutputError } from "@onejur/ai/errors";
import { toAnthropicJsonSchema } from "@onejur/ai/schema";
import {
  type CallConfig,
  type ChatMessage,
  type ChatProvider,
  type ChatUsage,
  reportUsage,
  type StructuredOutput,
  type UsageSink,
} from "@onejur/ai/types";

type ImageMime = "image/jpeg" | "image/png" | "image/gif" | "image/webp";

/** Images and PDFs go as blocks before the text; audio has no Anthropic input and never reaches here (the run refuses it). */
function toMessages(messages: ChatMessage[]): Anthropic.MessageParam[] {
  return messages.map((message) => {
    const blocks: Anthropic.ContentBlockParam[] = [];
    for (const attachment of message.attachments ?? []) {
      if (attachment.kind === "image") {
        blocks.push({
          type: "image",
          source: { type: "base64", media_type: attachment.mime as ImageMime, data: attachment.dataBase64 },
        });
      } else if (attachment.kind === "document" && attachment.mime === "application/pdf") {
        blocks.push({
          type: "document",
          source: { type: "base64", media_type: "application/pdf", data: attachment.dataBase64 },
        });
      }
    }
    blocks.push({ type: "text", text: message.content || "(sem texto)" });
    return { role: message.role, content: blocks };
  });
}

/** The instructions, then the firm's stable content, each a cached prefix. */
function systemOf(config: CallConfig): Anthropic.TextBlockParam[] {
  const blocks: Anthropic.TextBlockParam[] = [
    { type: "text", text: config.systemPrompt, cache_control: { type: "ephemeral" } },
  ];
  if (config.firmPrefix) blocks.push({ type: "text", text: config.firmPrefix, cache_control: { type: "ephemeral" } });
  return blocks;
}

function usageOf(usage: Partial<Anthropic.Usage> | undefined, model: string): ChatUsage {
  return {
    tokensIn: usage?.input_tokens ?? 0,
    tokensOut: usage?.output_tokens ?? 0,
    cacheReadTokensIn: usage?.cache_read_input_tokens ?? 0,
    cacheWriteTokensIn: usage?.cache_creation_input_tokens ?? 0,
    model,
  };
}

/**
 * An answer that may be longer than this is read as it is written, and given the time of a long step with no second
 * try: a request that waits whole for a long answer is cut by the time one request may take.
 */
export const LONG_ANSWER_TOKENS = 4096;
export const LONG_ANSWER_MS = 240_000;
export const SHORT_ANSWER_MS = 90_000;

export interface AnthropicOptions {
  apiKey: string;
  /** Only a test gives another (the recorded answers). */
  fetch?: typeof fetch;
  longAnswerMs?: number;
}

export class AnthropicProvider implements ChatProvider {
  readonly name = "anthropic" as const;
  private readonly options: AnthropicOptions;

  constructor(options: AnthropicOptions) {
    if (!options.apiKey) throw new Error("ANTHROPIC_API_KEY is not set");
    this.options = options;
  }

  private client(long: boolean): Anthropic {
    return new Anthropic({
      apiKey: this.options.apiKey,
      timeout: long ? (this.options.longAnswerMs ?? LONG_ANSWER_MS) : SHORT_ANSWER_MS,
      // A long answer is never asked twice inside one step; a short one gets one more try for a passing 5xx.
      maxRetries: long ? 0 : 1,
      ...(this.options.fetch ? { fetch: this.options.fetch } : {}),
    });
  }

  supportsAudio(): boolean {
    return false;
  }

  supportsDocuments(): boolean {
    return true;
  }

  async generateStructured(
    config: CallConfig,
    messages: ChatMessage[],
    output: StructuredOutput,
    onUsage: UsageSink,
    signal?: AbortSignal,
  ): Promise<unknown> {
    const long = config.maxTokens > LONG_ANSWER_TOKENS;
    const client = this.client(long);
    const request: Anthropic.MessageCreateParamsNonStreaming = {
      model: config.model,
      max_tokens: config.maxTokens,
      system: systemOf(config),
      messages: toMessages(messages),
      output_config: {
        ...(config.effort ? { effort: config.effort } : {}),
        format: { type: "json_schema", schema: toAnthropicJsonSchema(output.schema) as Record<string, unknown> },
      },
    };
    let response: Anthropic.Message;
    if (long) {
      const stream = client.messages.stream(request, { signal });
      const stop = setTimeout(() => stream.abort(), this.options.longAnswerMs ?? LONG_ANSWER_MS);
      try {
        response = await stream.finalMessage();
      } catch (error) {
        // An answer cut on the way was charged as far as it went: the stream counts what was written only at its end,
        // so until then it is estimated from what arrived, a token for every three characters (a ledger that errs,
        // errs high), never below what the stream had counted.
        const partial = stream.currentMessage;
        if (partial?.usage) {
          const written = partial.content.reduce(
            (sum, block) =>
              sum + (block.type === "text" ? block.text.length : block.type === "thinking" ? block.thinking.length : 0),
            0,
          );
          reportUsage(
            onUsage,
            usageOf(
              { ...partial.usage, output_tokens: Math.max(partial.usage.output_tokens ?? 0, Math.ceil(written / 3)) },
              partial.model ?? config.model,
            ),
          );
        }
        throw error;
      } finally {
        clearTimeout(stop);
      }
    } else {
      response = await client.messages.create(request, { signal });
    }

    // Reported before the failure checks: a call cut at its cap or refused was still billed.
    reportUsage(onUsage, usageOf(response.usage, response.model ?? config.model));
    const stopReason = response.stop_reason ?? undefined;
    if (stopReason === "max_tokens" || stopReason === "model_context_window_exceeded") {
      throw new StructuredOutputError("truncated", "anthropic", stopReason);
    }
    if (stopReason === "refusal") throw new StructuredOutputError("blocked", "anthropic", stopReason);
    const text = response.content
      .filter((block): block is Anthropic.TextBlock => block.type === "text")
      .map((block) => block.text)
      .join("")
      .trim();
    if (!text) throw new StructuredOutputError("empty", "anthropic", stopReason);
    try {
      return JSON.parse(text) as unknown;
    } catch {
      throw new StructuredOutputError("invalid_json", "anthropic", stopReason);
    }
  }

  async *streamText(
    config: CallConfig,
    messages: ChatMessage[],
    onUsage: UsageSink,
    signal?: AbortSignal,
  ): AsyncGenerator<string> {
    const stream = this.client(config.maxTokens > LONG_ANSWER_TOKENS).messages.stream(
      {
        model: config.model,
        max_tokens: config.maxTokens,
        system: systemOf(config),
        messages: toMessages(messages),
        ...(config.effort ? { output_config: { effort: config.effort } } : {}),
      },
      { signal },
    );
    for await (const event of stream) {
      if (event.type === "content_block_delta" && event.delta.type === "text_delta") yield event.delta.text;
    }
    const final = await stream.finalMessage();
    reportUsage(onUsage, usageOf(final.usage, final.model ?? config.model));
    if (final.stop_reason === "refusal") throw new StructuredOutputError("blocked", "anthropic", "refusal");
  }

  /** The smallest call the account answers: a few tokens of a fixed word, nothing of a firm. */
  async check(model: string, signal?: AbortSignal): Promise<{ ok: true } | { ok: false; code: string }> {
    try {
      await this.client(false).messages.create(
        { model, max_tokens: 16, messages: [{ role: "user", content: "ok" }], output_config: { effort: "low" } },
        { signal },
      );
      return { ok: true };
    } catch (error) {
      return { ok: false, code: providerFailureCode(error) };
    }
  }
}
