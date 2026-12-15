import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { FakeEmailSender } from "./fake.ts";
import { escapeHtml, layout } from "./layout.ts";
import { ResendEmailSender } from "./providers/resend.ts";
import type { EmailMessage, EmailSender } from "./types.ts";

// Invented addresses only: example.com is reserved for examples.
const MESSAGE: EmailMessage = {
  to: ["operador@example.com"],
  subject: "Falhas em action:/casos/abrir",
  html: "<p>Cinco falhas.</p>",
  text: "Cinco falhas.",
  idempotencyKey: "onejur-notice-1-1765238400000000",
};

// ---------- Resend as its reference describes it (read on 2026-12-09) ----------

type Answer = { status: number; body: unknown } | "network" | "timeout";

/**
 * A Resend that keeps keys for the test: the same key with the same body answers the first id again, with another
 * body 409 invalid_idempotent_request. The error bodies follow the shape Resend returns ({ statusCode, message, name });
 * its errors page names the codes and not the shape, so the client reads only the name and falls back to the status.
 */
function resendServer() {
  const keys = new Map<string, { body: string; id: string }>();
  const queue: Answer[] = [];
  const requests: { url: string; method: string; headers: Record<string, string>; body: Record<string, unknown> }[] =
    [];
  const delivered: string[] = [];
  const fetchImpl = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const raw = String(init?.body ?? "");
    requests.push({ url: String(input), method: init?.method ?? "GET", headers, body: JSON.parse(raw) });
    const answer = queue.shift();
    const json = (status: number, body: unknown) =>
      new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    if (answer === "network") throw new TypeError("fetch failed");
    if (answer === "timeout") throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
    if (answer) return json(answer.status, answer.body);
    if (headers.Authorization !== "Bearer re_teste")
      return json(401, {
        statusCode: 401,
        message: "Missing API key in the authorization header.",
        name: "missing_api_key",
      });
    const key = headers["Idempotency-Key"] ?? "";
    const known = keys.get(key);
    if (known && known.body !== raw)
      return json(409, {
        statusCode: 409,
        message: "Same idempotency key used with a different request payload.",
        name: "invalid_idempotent_request",
      });
    if (known) return json(200, { id: known.id });
    const id = `49a3999c-0ce1-4ea6-ab68-${String(delivered.length + 1).padStart(12, "0")}`;
    keys.set(key, { body: raw, id });
    delivered.push(id);
    return json(200, { id });
  }) as typeof fetch;
  return { fetchImpl, queue, requests, delivered };
}

const resendWith = (server: ReturnType<typeof resendServer>, apiKey = "re_teste") =>
  new ResendEmailSender({ apiKey, from: "OneJur <alertas@example.com>", fetch: server.fetchImpl });

// ---------- The contract any provider keeps ----------

interface Subject {
  sender: EmailSender;
  delivered(): number;
  /** The provider is busy for the next send: nothing goes. */
  busyNext(): void;
}

function emailContract(name: string, make: () => Subject) {
  describe(`e-mail contract: ${name}`, () => {
    it("sends a message and says its id", async () => {
      const subject = make();
      const outcome = await subject.sender.send(MESSAGE);
      assert.equal(outcome.kind, "sent");
      assert.equal(subject.delivered(), 1);
    });

    it("sends a message once, however many times it is tried under its key", async () => {
      const subject = make();
      const first = await subject.sender.send(MESSAGE);
      const second = await subject.sender.send(MESSAGE);
      assert.deepEqual(second, first);
      assert.equal(subject.delivered(), 1);
    });

    it("says seen, and sends nothing, when the key comes back with another message", async () => {
      const subject = make();
      await subject.sender.send(MESSAGE);
      const outcome = await subject.sender.send({ ...MESSAGE, text: "Seis falhas.", html: "<p>Seis falhas.</p>" });
      assert.deepEqual(outcome, { kind: "seen", code: "invalid_idempotent_request" });
      assert.equal(subject.delivered(), 1);
    });

    it("refuses a malformed message before anything leaves", async () => {
      const subject = make();
      const cases: [Partial<EmailMessage>, string][] = [
        [{ to: [] }, "recipients_count"],
        [{ to: Array.from({ length: 51 }, (_, i) => `p${i}@example.com`) }, "recipients_count"],
        [{ to: ["sem-arroba"] }, "recipient_invalid"],
        [{ subject: "linha\nquebrada" }, "subject_invalid"],
        [{ text: " " }, "body_empty"],
        [{ idempotencyKey: "k".repeat(257) }, "key_invalid"],
        [{ tags: [{ name: "tipo", value: "com espaço" }] }, "tag_invalid"],
      ];
      for (const [change, code] of cases) {
        assert.deepEqual(await subject.sender.send({ ...MESSAGE, ...change }), { kind: "refused", code });
      }
      assert.equal(subject.delivered(), 0);
    });

    it("after a busy provider, the same message under the same key goes exactly once", async () => {
      const subject = make();
      subject.busyNext();
      assert.equal((await subject.sender.send(MESSAGE)).kind, "retry");
      assert.equal(subject.delivered(), 0);
      assert.equal((await subject.sender.send(MESSAGE)).kind, "sent");
      assert.equal((await subject.sender.send(MESSAGE)).kind, "sent");
      assert.equal(subject.delivered(), 1);
    });
  });
}

emailContract("the provider in memory", () => {
  const fake = new FakeEmailSender();
  return {
    sender: fake,
    delivered: () => fake.sent.length,
    busyNext: () => void fake.script({ kind: "retry", code: "rate_limit_exceeded" }),
  };
});

emailContract("Resend", () => {
  const server = resendServer();
  return {
    sender: resendWith(server),
    delivered: () => server.delivered.length,
    busyNext: () =>
      void server.queue.push({
        status: 429,
        body: { statusCode: 429, message: "Too many requests.", name: "rate_limit_exceeded" },
      }),
  };
});

// ---------- What only Resend does ----------

describe("Resend", () => {
  it("posts the message as its reference asks, with the key in Idempotency-Key", async () => {
    const server = resendServer();
    await resendWith(server).send({
      ...MESSAGE,
      replyTo: "equipe@example.com",
      tags: [{ name: "tipo", value: "alerta" }],
    });
    const request = server.requests[0];
    assert.ok(request, "one request left");
    assert.equal(request.url, "https://api.resend.com/emails");
    assert.equal(request.method, "POST");
    assert.equal(request.headers.Authorization, "Bearer re_teste");
    assert.equal(request.headers["Idempotency-Key"], MESSAGE.idempotencyKey);
    assert.equal(request.headers["Content-Type"], "application/json");
    assert.ok(request.headers["User-Agent"], "Resend refuses a request with no User-Agent");
    assert.deepEqual(request.body, {
      from: "OneJur <alertas@example.com>",
      to: ["operador@example.com"],
      subject: MESSAGE.subject,
      html: MESSAGE.html,
      text: MESSAGE.text,
      reply_to: "equipe@example.com",
      tags: [{ name: "tipo", value: "alerta" }],
    });
  });

  it("posts a message's files as its reference asks: the name, the bytes in base64 and the type", async () => {
    const server = resendWith(resendServer());
    const sheet = Buffer.from("PK planilha").toString("base64");
    const server2 = resendServer();
    const sent = await resendWith(server2).send({
      ...MESSAGE,
      attachments: [
        { filename: "Pacote do contador 2026-11.xlsx", content: sheet, contentType: "application/vnd.ms-excel" },
      ],
    });
    assert.equal(sent.kind, "sent");
    assert.deepEqual(server2.requests[0]?.body.attachments, [
      { filename: "Pacote do contador 2026-11.xlsx", content: sheet, content_type: "application/vnd.ms-excel" },
    ]);
    // A file with no name, bytes that are not base64, a name with a path or more than the message holds never leave.
    for (const attachments of [
      [{ filename: "", content: sheet }],
      [{ filename: "a.xlsx", content: "não é base64" }],
      [{ filename: "../a.xlsx", content: sheet }],
      [{ filename: "a.xlsx", content: Buffer.alloc(11 * 1024 * 1024).toString("base64") }],
      Array.from({ length: 6 }, (_, n) => ({ filename: `${n}.xlsx`, content: sheet })),
    ]) {
      const outcome = await server.send({ ...MESSAGE, attachments });
      assert.equal(outcome.kind, "refused");
    }
  });

  it("tells what may be sent again from what would be refused again, by the name of the error", async () => {
    const cases: [Answer, string, string][] = [
      [
        { status: 422, body: { statusCode: 422, message: "Invalid `to` field.", name: "validation_error" } },
        "refused",
        "validation_error",
      ],
      [
        { status: 403, body: { statusCode: 403, message: "x", name: "validation_error" } },
        "refused",
        "validation_error",
      ],
      [
        { status: 429, body: { statusCode: 429, message: "x", name: "daily_quota_exceeded" } },
        "refused",
        "daily_quota_exceeded",
      ],
      [
        { status: 429, body: { statusCode: 429, message: "x", name: "rate_limit_exceeded" } },
        "retry",
        "rate_limit_exceeded",
      ],
      [
        { status: 409, body: { statusCode: 409, message: "x", name: "concurrent_idempotent_requests" } },
        "retry",
        "concurrent_idempotent_requests",
      ],
      [
        { status: 500, body: { statusCode: 500, message: "x", name: "application_error" } },
        "retry",
        "application_error",
      ],
      [{ status: 503, body: "não é JSON" }, "retry", "http_503"],
      ["network", "retry", "network"],
      ["timeout", "retry", "timeout"],
    ];
    for (const [answer, kind, code] of cases) {
      const server = resendServer();
      server.queue.push(answer);
      assert.deepEqual(await resendWith(server).send(MESSAGE), { kind, code }, `${kind} ${code}`);
    }
  });

  it("refuses with a wrong key, and never repeats the provider's words in the code", async () => {
    const server = resendServer();
    const outcome = await resendWith(server, "re_outra").send(MESSAGE);
    assert.deepEqual(outcome, { kind: "refused", code: "missing_api_key" });
    server.queue.push({ status: 422, body: { statusCode: 422, message: "operador@example.com", name: "Not A Name!" } });
    assert.deepEqual(await resendWith(server).send(MESSAGE), { kind: "refused", code: "http_422" });
  });

  it("stops when the worker's reservation is ending", async () => {
    const controller = new AbortController();
    const sender = new ResendEmailSender({
      apiKey: "re_teste",
      from: "OneJur <alertas@example.com>",
      fetch: ((_input: unknown, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        })) as typeof fetch,
    });
    const sending = sender.send(MESSAGE, controller.signal);
    controller.abort(new DOMException("ending", "AbortError"));
    assert.deepEqual(await sending, { kind: "retry", code: "aborted" });
  });
});

// ---------- The frame ----------

describe("the frame of a message", () => {
  it("escapes every value, and the text version says the same", () => {
    const { html, text } = layout({
      preview: "Uma <prévia>",
      heading: "Falhas & avisos",
      paragraphs: ['A rota "x" falhou.'],
      action: { label: "Abrir", href: "https://example.com/a?b=1&c=2" },
      notes: ["Você recebe este aviso porque opera a plataforma."],
    });
    assert.ok(html.includes("Falhas &amp; avisos"));
    assert.ok(html.includes("A rota &quot;x&quot; falhou."));
    assert.ok(html.includes('href="https://example.com/a?b=1&amp;c=2"'));
    assert.ok(!html.includes("<prévia>"));
    assert.equal(
      text,
      'Falhas & avisos\n\nA rota "x" falhou.\n\nAbrir: https://example.com/a?b=1&c=2\n\nVocê recebe este aviso porque opera a plataforma.',
    );
    assert.equal(escapeHtml(`<'&">`), "&lt;&#39;&amp;&quot;&gt;");
    assert.ok(!html.includes("<img"), "no logo unless the sender gives one");
  });

  it("draws the logo it is given at the top of the card, at its size, and says nothing of it in the text", () => {
    const content = { preview: "Prévia", heading: "Bem-vindo", paragraphs: ["Olá."], notes: [] };
    const { html, text } = layout(content, {
      logo: { src: "https://example.com/brand/logo.png?v=1&x=2", alt: "Marca", width: 146, height: 32 },
    });
    assert.ok(
      html.includes(
        '<img src="https://example.com/brand/logo.png?v=1&amp;x=2" alt="Marca" width="146" height="32" style="display:block;border:0;width:146px;height:32px">',
      ),
    );
    assert.ok(html.indexOf("<img") < html.indexOf("<h1 style="), "the logo comes before the heading");
    assert.equal(text, layout(content).text);
  });
});
