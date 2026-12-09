// What any e-mail provider does for Onejuri (rule 3): send one message, once. The key of each message is what keeps a
// second try from becoming a second e-mail: the provider keeps it for a day, and the same key with the same message
// is the same send (docs/PLANO.md 4.5, "reservar, depois enviar, uma vez").

export interface EmailMessage {
  /** One to fifty addresses. */
  to: readonly string[];
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  /** Extra headers, such as List-Unsubscribe; never one the provider sets itself. */
  headers?: Readonly<Record<string, string>>;
  /** Labels the provider keeps with the message: letters, digits, "_" and "-", at most 256 each. */
  tags?: readonly { name: string; value: string }[];
  /** 1 to 256 characters, unique to this message, and the same on every try of it. */
  idempotencyKey: string;
}

/**
 * What became of a send:
 * - `sent`: the provider took the message;
 * - `refused`: it did not, and the same message would be refused again (an address, the account, the quota);
 * - `retry`: it did not say (a timeout, a network failure, the provider down or busy): the same message with the same
 *   key may be sent again, and the provider sends it at most once;
 * - `seen`: the key had come with another message, so the first may have gone and this one must not.
 * A code says why, never the provider's text, which may repeat an address.
 */
export type SendOutcome =
  | { kind: "sent"; id: string }
  | { kind: "refused"; code: string }
  | { kind: "retry"; code: string }
  | { kind: "seen"; code: string };

export interface EmailSender {
  send(message: EmailMessage, signal?: AbortSignal): Promise<SendOutcome>;
}

export const MAX_RECIPIENTS = 50;
const ADDRESS = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]+$/u;
const TAG = /^[A-Za-z0-9_-]{1,256}$/u;

/** The code of the first thing wrong with a message before it is sent, or null. */
export function checkMessage(message: EmailMessage): string | null {
  if (message.to.length === 0 || message.to.length > MAX_RECIPIENTS) return "recipients_count";
  if (!message.to.every((address) => ADDRESS.test(address))) return "recipient_invalid";
  if (message.replyTo !== undefined && !ADDRESS.test(message.replyTo)) return "reply_to_invalid";
  if (!message.subject.trim() || /[\r\n]/u.test(message.subject)) return "subject_invalid";
  if (!message.html.trim() || !message.text.trim()) return "body_empty";
  if (message.idempotencyKey.length < 1 || message.idempotencyKey.length > 256) return "key_invalid";
  if (message.tags?.some((tag) => !TAG.test(tag.name) || !TAG.test(tag.value))) return "tag_invalid";
  return null;
}
