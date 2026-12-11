// What any ChatProvider must do (rule 3): the stand-in, the Anthropic provider against answers recorded in the shape
// of the Messages API, through the client's own fetch, and the Gemini provider against answers recorded in the shape
// of generateContent. No network, no key.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { classifyAiError, providerFailureCode, StructuredOutputError } from "./errors.ts";
import { FAKE_MODEL, FakeChatProvider } from "./fake.ts";
import { AnthropicProvider } from "./providers/anthropic.ts";
import { GEMINI_BASE, GeminiProvider, REASONING_ROOM } from "./providers/gemini.ts";
import { inRequiredOrder, sampleOf, toAnthropicJsonSchema } from "./schema.ts";
import type { CallConfig, ChatProvider, ChatUsage } from "./types.ts";

const config: CallConfig = {
  model: "claude-haiku-5-5",
  systemPrompt: "Você lê um documento de teste.",
  firmPrefix: "O escritório de teste atende em Goiânia.",
  maxTokens: 1024,
  effort: "low",
};

const OUTPUT = {
  name: "leitura",
  schema: {
    type: "object",
    required: ["tipo", "certeza"],
    properties: {
      certeza: { type: "number", minimum: 0, maximum: 1 },
      tipo: { type: "string", enum: ["rg", "cnh"] },
    },
    additionalProperties: false,
  },
};

type Reply = { text?: string; stopReason?: string; status?: number; error?: string; usage?: Record<string, number> };

const USAGE = { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 3, cache_creation_input_tokens: 2 };

/** A fetch that answers like the Messages API, recording the body it was sent. */
function recorded(reply: Reply): { fetch: typeof fetch; sent: Record<string, unknown>[] } {
  const sent: Record<string, unknown>[] = [];
  const fake = (async (_url: unknown, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    sent.push(body);
    if (reply.status && reply.status >= 400) {
      return new Response(JSON.stringify({ type: "error", error: { type: "error", message: reply.error ?? "erro" } }), {
        status: reply.status,
        headers: { "content-type": "application/json" },
      });
    }
    const usage = { ...USAGE, ...reply.usage };
    if (body.stream === true) {
      const events: [string, Record<string, unknown>][] = [
        [
          "message_start",
          {
            message: {
              id: "msg_test",
              type: "message",
              role: "assistant",
              model: String(body.model),
              content: [],
              stop_reason: null,
              stop_sequence: null,
              usage: { ...usage, output_tokens: 0 },
            },
          },
        ],
        ...(reply.text === undefined
          ? []
          : ([
              ["content_block_start", { index: 0, content_block: { type: "text", text: "" } }],
              ["content_block_delta", { index: 0, delta: { type: "text_delta", text: reply.text.slice(0, 3) } }],
              ["content_block_delta", { index: 0, delta: { type: "text_delta", text: reply.text.slice(3) } }],
              ["content_block_stop", { index: 0 }],
            ] as [string, Record<string, unknown>][])),
        [
          "message_delta",
          { delta: { stop_reason: reply.stopReason ?? "end_turn", stop_sequence: null }, usage: { output_tokens: 5 } },
        ],
        ["message_stop", {}],
      ];
      const text = events
        .map(([type, data]) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`)
        .join("");
      return new Response(text, { status: 200, headers: { "content-type": "text/event-stream" } });
    }
    return new Response(
      JSON.stringify({
        id: "msg_test",
        type: "message",
        role: "assistant",
        model: String(body.model),
        content: reply.text === undefined ? [] : [{ type: "text", text: reply.text }],
        stop_reason: reply.stopReason ?? "end_turn",
        stop_sequence: null,
        usage,
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }) as typeof fetch;
  return { fetch: fake, sent };
}

const anthropic = (reply: Reply) => {
  const { fetch, sent } = recorded(reply);
  return { provider: new AnthropicProvider({ apiKey: "sk-test", fetch }), sent };
};

type GeminiReply = {
  text?: string;
  thought?: string;
  finishReason?: string;
  blockReason?: string;
  status?: number;
  error?: string;
  stream?: string[];
};

const GEMINI_USAGE = {
  promptTokenCount: 40,
  cachedContentTokenCount: 30,
  candidatesTokenCount: 5,
  thoughtsTokenCount: 7,
};

/** A fetch that answers like the Gemini API, recording the address, the headers and the body it was sent. */
function gemini(reply: GeminiReply) {
  const sent: { url: string; key: string | null; method: string; body: Record<string, unknown> | null }[] = [];
  const fake = (async (url: unknown, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    sent.push({
      url: String(url),
      key: headers.get("x-goog-api-key"),
      method: init?.method ?? "GET",
      body: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null,
    });
    if (reply.status && reply.status >= 400) {
      return new Response(JSON.stringify({ error: { code: reply.status, message: reply.error ?? "erro" } }), {
        status: reply.status,
        headers: { "content-type": "application/json" },
      });
    }
    if (reply.stream) {
      const events = reply.stream.map((text, index) => {
        const last = index === reply.stream!.length - 1;
        const event = {
          candidates: [{ content: { parts: [{ text }] }, ...(last ? { finishReason: "STOP" } : {}) }],
          ...(last ? { usageMetadata: GEMINI_USAGE } : {}),
        };
        return `data: ${JSON.stringify(event)}\r\n\r\n`;
      });
      return new Response(events.join(""), { headers: { "content-type": "text/event-stream" } });
    }
    const parts = [
      ...(reply.thought ? [{ text: reply.thought, thought: true }] : []),
      ...(reply.text === undefined ? [] : [{ text: reply.text }]),
    ];
    return new Response(
      JSON.stringify({
        candidates: reply.blockReason ? [] : [{ content: { parts }, finishReason: reply.finishReason ?? "STOP" }],
        ...(reply.blockReason ? { promptFeedback: { blockReason: reply.blockReason } } : {}),
        usageMetadata: GEMINI_USAGE,
        modelVersion: "gemini-3.6-flash",
      }),
      { headers: { "content-type": "application/json" } },
    );
  }) as typeof fetch;
  return { provider: new GeminiProvider({ apiKey: "chave-de-teste", fetch: fake }), sent };
}

const geminiConfig: CallConfig = { ...config, model: "gemini-3.6-flash", effort: null };

async function structured(
  provider: ChatProvider,
  cfg: CallConfig = config,
): Promise<{ answer: unknown; usage: ChatUsage | null; error: unknown }> {
  let usage: ChatUsage | null = null;
  try {
    const answer = await provider.generateStructured(
      cfg,
      [{ role: "user", content: "{}" }],
      OUTPUT,
      (u) => (usage = u),
    );
    return { answer, usage, error: null };
  } catch (error) {
    return { answer: null, usage, error };
  }
}

describe("any provider", () => {
  for (const [name, make] of [
    ["the stand-in", () => new FakeChatProvider()],
    ["anthropic", () => anthropic({ text: '{"tipo":"rg","certeza":0.9}' }).provider],
    ["gemini", () => gemini({ text: '{"tipo":"rg","certeza":0.9}' }).provider],
  ] as const) {
    it(`${name}: answers an object of the schema and reports what it consumed, cache included`, async () => {
      const { answer, usage, error } = await structured(make());
      assert.equal(error, null);
      assert.equal(typeof answer, "object");
      assert.ok(["rg", "cnh"].includes((answer as { tipo: string }).tipo));
      assert.ok(usage);
      const u = usage as ChatUsage;
      assert.ok(u.tokensIn > 0 && u.tokensOut > 0);
      assert.equal(typeof u.cacheReadTokensIn, "number");
      assert.equal(typeof u.cacheWriteTokensIn, "number");
    });
  }
});

describe("the Anthropic provider", () => {
  it("sends the instructions and the firm's stable content as cached prefixes, the effort and the schema in its order", async () => {
    const { provider, sent } = anthropic({ text: '{"tipo":"rg","certeza":1}' });
    await structured(provider);
    const body = sent[0]!;
    assert.deepEqual(body.system, [
      { type: "text", text: config.systemPrompt, cache_control: { type: "ephemeral" } },
      { type: "text", text: config.firmPrefix, cache_control: { type: "ephemeral" } },
    ]);
    const output = body.output_config as { effort: string; format: { type: string; schema: Record<string, unknown> } };
    assert.equal(output.effort, "low");
    assert.equal(output.format.type, "json_schema");
    assert.deepEqual(Object.keys(output.format.schema.properties as object), ["tipo", "certeza"]);
    assert.equal(body.temperature, undefined, "no sampling parameter");
    assert.equal(body.thinking, undefined, "thinking is never configured");
  });

  it("reports the cache's reads and writes as the API gave them", async () => {
    const { usage } = await structured(anthropic({ text: '{"tipo":"rg","certeza":1}' }).provider);
    assert.deepEqual(usage, {
      tokensIn: 10,
      tokensOut: 5,
      cacheReadTokensIn: 3,
      cacheWriteTokensIn: 2,
      model: "claude-haiku-5-5",
    });
  });

  it("reports what a call cut at its cap or refused consumed, before failing it", async () => {
    for (const [stopReason, failure] of [
      ["max_tokens", "truncated"],
      ["refusal", "blocked"],
    ] as const) {
      const { usage, error } = await structured(anthropic({ text: '{"tipo":', stopReason }).provider);
      assert.ok(error instanceof StructuredOutputError);
      assert.equal((error as StructuredOutputError).failure, failure);
      assert.equal(usage?.tokensOut, 5);
    }
  });

  it("fails an empty or broken answer with its own reason", async () => {
    assert.equal(((await structured(anthropic({}).provider)).error as StructuredOutputError).failure, "empty");
    assert.equal(
      ((await structured(anthropic({ text: "não é json" }).provider)).error as StructuredOutputError).failure,
      "invalid_json",
    );
  });

  it("reads a long answer as it is written", async () => {
    const { provider, sent } = anthropic({ text: '{"tipo":"cnh","certeza":0.5}' });
    const { answer, usage } = await structured(provider, { ...config, maxTokens: 16000 });
    assert.equal(sent[0]!.stream, true);
    assert.deepEqual(answer, { tipo: "cnh", certeza: 0.5 });
    assert.equal(usage?.cacheReadTokensIn, 3);
  });

  it("streams text for an answer a person watches, and reports its usage at the end", async () => {
    const { fetch } = recorded({ text: "Olá, tudo certo." });
    const provider = new AnthropicProvider({ apiKey: "sk-test", fetch });
    let usage: ChatUsage | null = null;
    let text = "";
    for await (const piece of provider.streamText(config, [{ role: "user", content: "oi" }], (u) => (usage = u)))
      text += piece;
    assert.equal(text, "Olá, tudo certo.");
    assert.equal((usage as ChatUsage | null)?.tokensOut, 5);
  });

  it("tells the platform's account refused apart from a passing failure", async () => {
    const credit = await anthropic({ status: 400, error: "Your credit balance is too low" }).provider.check(
      "claude-haiku-5-5",
    );
    assert.deepEqual(credit, { ok: false, code: "provider_account" });
    const key = await anthropic({ status: 401, error: "invalid x-api-key" }).provider.check("claude-haiku-5-5");
    assert.deepEqual(key, { ok: false, code: "provider_account" });
    assert.deepEqual(await anthropic({ text: "ok" }).provider.check("claude-haiku-5-5"), { ok: true });
  });
});

describe("the Gemini provider", () => {
  it("sends the key in a header, the files before the text, and the schema with room for its thinking", async () => {
    const { provider, sent } = gemini({ text: '{"tipo":"rg","certeza":1}' });
    const answer = await provider.generateStructured(
      geminiConfig,
      [
        {
          role: "user",
          content: "Transcreva o áudio.",
          attachments: [{ kind: "audio", mime: "audio/ogg", dataBase64: "T2dnUw==" }],
        },
      ],
      OUTPUT,
      () => {},
    );
    assert.deepEqual(answer, { tipo: "rg", certeza: 1 });
    const call = sent[0]!;
    assert.equal(call.url, `${GEMINI_BASE}/gemini-3.6-flash:generateContent`);
    assert.equal(call.key, "chave-de-teste");
    assert.ok(!call.url.includes("chave-de-teste"), "the key never goes in the address");
    assert.deepEqual(call.body!.systemInstruction, {
      parts: [{ text: config.systemPrompt }, { text: config.firmPrefix }],
    });
    assert.deepEqual(call.body!.contents, [
      {
        role: "user",
        parts: [{ inlineData: { mimeType: "audio/ogg", data: "T2dnUw==" } }, { text: "Transcreva o áudio." }],
      },
    ]);
    assert.deepEqual(call.body!.generationConfig, {
      maxOutputTokens: config.maxTokens + REASONING_ROOM,
      responseMimeType: "application/json",
      responseJsonSchema: OUTPUT.schema,
    });
    assert.equal(provider.supportsAudio(), true);
  });

  it("reports the thinking as output and what the implicit cache served as a read", async () => {
    const { usage } = await structured(
      gemini({ text: '{"tipo":"rg","certeza":1}', thought: "pensando" }).provider,
      geminiConfig,
    );
    assert.deepEqual(usage, {
      tokensIn: 10,
      tokensOut: 12,
      cacheReadTokensIn: 30,
      cacheWriteTokensIn: 0,
      model: "gemini-3.6-flash",
    });
  });

  it("reads only the answer, never the thinking, and fails a cut, a refusal, an empty or a broken answer by its reason", async () => {
    const { answer } = await structured(
      gemini({ text: '{"tipo":"cnh","certeza":0}', thought: "{nao e a resposta" }).provider,
      geminiConfig,
    );
    assert.deepEqual(answer, { tipo: "cnh", certeza: 0 });
    for (const [reply, failure] of [
      [{ text: '{"tipo":', finishReason: "MAX_TOKENS" }, "truncated"],
      [{ text: "", finishReason: "SAFETY" }, "blocked"],
      [{ blockReason: "PROHIBITED_CONTENT" }, "blocked"],
      [{}, "empty"],
      [{ text: "não é json" }, "invalid_json"],
    ] as const) {
      const { usage, error } = await structured(gemini(reply).provider, geminiConfig);
      assert.ok(error instanceof StructuredOutputError, failure);
      assert.equal((error as StructuredOutputError).failure, failure);
      assert.equal(usage?.tokensOut, 12, "what it consumed is reported before the failure");
    }
  });

  it("streams text for an answer a person watches, and reports its usage at the end", async () => {
    const { provider, sent } = gemini({ stream: ["Olá, ", "tudo certo."] });
    let usage: ChatUsage | null = null;
    let text = "";
    for await (const piece of provider.streamText(geminiConfig, [{ role: "user", content: "oi" }], (u) => (usage = u)))
      text += piece;
    assert.equal(text, "Olá, tudo certo.");
    assert.equal(sent[0]!.url, `${GEMINI_BASE}/gemini-3.6-flash:streamGenerateContent?alt=sse`);
    assert.equal((usage as ChatUsage | null)?.tokensOut, 12);
  });

  it("checks the account by the model's record, with nothing generated, and tells the account refused apart", async () => {
    const ok = gemini({ text: "" });
    assert.deepEqual(await ok.provider.check("gemini-3.6-flash"), { ok: true });
    assert.equal(ok.sent[0]!.method, "GET");
    assert.equal(ok.sent[0]!.url, `${GEMINI_BASE}/gemini-3.6-flash`);
    assert.deepEqual(
      await gemini({ status: 400, error: "API key not valid. Please pass a valid API key." }).provider.check(
        "gemini-3.6-flash",
      ),
      { ok: false, code: "provider_account" },
    );
    assert.deepEqual(await gemini({ status: 403, error: "Permission denied" }).provider.check("gemini-3.6-flash"), {
      ok: false,
      code: "provider_account",
    });
    assert.deepEqual(await gemini({ status: 503, error: "overloaded" }).provider.check("gemini-3.6-flash"), {
      ok: false,
      code: "provider_unavailable",
    });
    assert.deepEqual(await gemini({ status: 404, error: "model not found" }).provider.check("gemini-9"), {
      ok: false,
      code: "provider_rejected",
    });
  });
});

describe("the reading of a failure", () => {
  it("keeps a code, never the provider's message", () => {
    const withStatus = (status: number, message = "x") => Object.assign(new Error(message), { status });
    assert.equal(providerFailureCode(withStatus(401)), "provider_account");
    assert.equal(providerFailureCode(withStatus(400, "Your credit balance is too low")), "provider_account");
    assert.equal(providerFailureCode(withStatus(529)), "provider_unavailable");
    assert.equal(providerFailureCode(withStatus(503)), "provider_unavailable");
    assert.equal(providerFailureCode(withStatus(404, "model not found")), "provider_rejected");
    assert.equal(providerFailureCode(new Error("socket hang up")), "provider_unavailable");
    assert.deepEqual(classifyAiError(new StructuredOutputError("blocked", "anthropic")), {
      status: null,
      transient: false,
      account: false,
    });
  });
});

describe("the schema as the providers read it", () => {
  it("puts the properties in the order required names them, and says in words the limits the API refuses", () => {
    const converted = toAnthropicJsonSchema(OUTPUT.schema) as Record<string, Record<string, Record<string, unknown>>>;
    assert.deepEqual(Object.keys(converted.properties!), ["tipo", "certeza"]);
    assert.equal(converted.properties!.certeza!.minimum, undefined);
    assert.equal(converted.properties!.certeza!.description, "Entre 0 e 1.");
    assert.deepEqual(toAnthropicJsonSchema(converted), converted, "idempotent");
    assert.deepEqual(
      inRequiredOrder({ b: 1, a: 2, c: 3 }, ["a", "b"]).map(([key]) => key),
      ["a", "b", "c"],
    );
  });

  it("fills every required key with a value of its kind, which is what the stand-in answers", () => {
    assert.deepEqual(sampleOf(OUTPUT.schema), { tipo: "rg", certeza: 0 });
    assert.deepEqual(
      sampleOf({ type: "object", properties: { a: { anyOf: [{ type: "null" }, { type: "integer" }] } } }),
      {
        a: 0,
      },
    );
    assert.deepEqual(sampleOf({ type: "array", minItems: 2, items: { type: "boolean" } }), [false, false]);
  });

  it("records the stand-in's runs under its own model, never the one it stood in for", async () => {
    const { usage } = await structured(new FakeChatProvider());
    assert.equal(usage?.model, FAKE_MODEL);
  });
});
