// The provider in memory, deterministic (rule 3): the tests' and, in development, the simulator that stands where
// Resend stands, so nothing reaches anyone outside. It keeps the provider's promise on keys: the same key with the
// same message is the first send again, and with another message it is `seen`.
import { checkMessage, type EmailMessage, type EmailSender, type SendOutcome } from "@onejuri/email/types";

export interface SentEmail {
  id: string;
  message: EmailMessage;
}

const sameMessage = (a: EmailMessage, b: EmailMessage) =>
  JSON.stringify({ ...a, idempotencyKey: "" }) === JSON.stringify({ ...b, idempotencyKey: "" });

export class FakeEmailSender implements EmailSender {
  readonly sent: SentEmail[] = [];
  private readonly scripted: SendOutcome[] = [];
  private readonly byKey = new Map<string, SentEmail>();
  private count = 0;

  /** The next sends answer these outcomes, in order, before any real behaviour; a `retry` or a `refused` sends nothing. */
  script(...outcomes: SendOutcome[]): this {
    this.scripted.push(...outcomes);
    return this;
  }

  async send(message: EmailMessage, signal?: AbortSignal): Promise<SendOutcome> {
    if (signal?.aborted) return { kind: "retry", code: "aborted" };
    const problem = checkMessage(message);
    if (problem) return { kind: "refused", code: problem };
    const previous = this.byKey.get(message.idempotencyKey);
    if (previous) {
      return sameMessage(previous.message, message)
        ? { kind: "sent", id: previous.id }
        : { kind: "seen", code: "invalid_idempotent_request" };
    }
    const next = this.scripted.shift();
    if (next && next.kind !== "sent") return next;
    this.count += 1;
    const entry: SentEmail = { id: `fake-${this.count}`, message };
    this.byKey.set(message.idempotencyKey, entry);
    this.sent.push(entry);
    return { kind: "sent", id: entry.id };
  }
}
