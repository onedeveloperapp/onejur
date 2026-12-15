// What any e-mail provider does for OneJur (rule 3): send one message, once. The key of each message is what keeps a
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
  /** Files the message carries (the accountant's package of a month): at most five, ten megabytes in all. */
  attachments?: readonly EmailAttachment[];
}

/** A file a message carries: its name as the reader sees it, its bytes in base64 and, if known, its type. */
export interface EmailAttachment {
  filename: string;
  /** The bytes in base64 (RFC 4648, with its padding). */
  content: string;
  contentType?: string;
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
export const MAX_ATTACHMENTS = 5;
/** What the attachments of one message hold in all, in bytes once decoded. */
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const FILENAME = /^[^\\/\r\n\t"<>:|?*]{1,200}$/u;
/** Base64 with its padding: four characters a group, a character class alone so a file's length never recurses. */
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/u;
const isBase64 = (content: string): boolean => content.length % 4 === 0 && BASE64.test(content);
const CONTENT_TYPE = /^[a-z]+\/[a-z0-9.+-]{1,100}$/u;

/** The bytes a base64 text holds once decoded. */
const decodedBytes = (content: string): number =>
  (content.length / 4) * 3 - (content.endsWith("==") ? 2 : content.endsWith("=") ? 1 : 0);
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
  const files = message.attachments ?? [];
  if (files.length > MAX_ATTACHMENTS) return "attachments_count";
  if (
    files.some(
      (file) =>
        !FILENAME.test(file.filename) ||
        file.content.length === 0 ||
        !isBase64(file.content) ||
        (file.contentType !== undefined && !CONTENT_TYPE.test(file.contentType)),
    )
  )
    return "attachment_invalid";
  if (files.reduce((sum, file) => sum + decodedBytes(file.content), 0) > MAX_ATTACHMENT_BYTES)
    return "attachments_too_large";
  return null;
}
