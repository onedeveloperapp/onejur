// Resend over its REST API (POST https://api.resend.com/emails, read in its reference on 2026-12-09): one request per
// message, the key in the Idempotency-Key header, kept by Resend for 24 hours. No SDK: one call, the network given
// in, so the contract test runs on recorded answers.
import { checkMessage, type EmailMessage, type EmailSender, type SendOutcome } from "@onejur/email/types";

export interface ResendOptions {
  apiKey: string;
  /** The sender, "Name <address>" on a domain verified at Resend. */
  from: string;
  fetch?: typeof fetch;
  /** Shorter than the worker's reservation of the send. */
  timeoutMs?: number;
  baseUrl?: string;
}

/** Not sent, and sending it again as it is would be refused again. */
const REFUSED_BY_STATUS = new Set([400, 401, 403, 404, 405, 422]);
/** Not sent, or not known: the same message under the same key is safe to send again. */
const RETRY_NAMES = new Set(["rate_limit_exceeded", "concurrent_idempotent_requests", "application_error"]);
/** The key had come with another message: the first may have gone. */
const SEEN_NAMES = new Set(["invalid_idempotent_request"]);
const NAME = /^[a-z_]{1,64}$/u;

async function errorName(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as { name?: unknown } | null;
  return typeof body?.name === "string" && NAME.test(body.name) ? body.name : `http_${response.status}`;
}

export class ResendEmailSender implements EmailSender {
  private readonly options: Required<Omit<ResendOptions, "fetch">> & { fetch: typeof fetch };

  constructor(options: ResendOptions) {
    this.options = {
      fetch: options.fetch ?? fetch,
      timeoutMs: options.timeoutMs ?? 15_000,
      baseUrl: options.baseUrl ?? "https://api.resend.com",
      apiKey: options.apiKey,
      from: options.from,
    };
  }

  async send(message: EmailMessage, signal?: AbortSignal): Promise<SendOutcome> {
    const problem = checkMessage(message);
    if (problem) return { kind: "refused", code: problem };
    const timeout = AbortSignal.timeout(this.options.timeoutMs);
    let response: Response;
    try {
      response = await this.options.fetch(`${this.options.baseUrl}/emails`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.options.apiKey}`,
          "Content-Type": "application/json",
          "User-Agent": "onejur-worker",
          "Idempotency-Key": message.idempotencyKey,
        },
        body: JSON.stringify({
          from: this.options.from,
          to: message.to,
          subject: message.subject,
          html: message.html,
          text: message.text,
          ...(message.replyTo ? { reply_to: message.replyTo } : {}),
          ...(message.headers ? { headers: message.headers } : {}),
          ...(message.tags?.length ? { tags: message.tags } : {}),
          ...(message.attachments?.length
            ? {
                attachments: message.attachments.map((file) => ({
                  filename: file.filename,
                  content: file.content,
                  ...(file.contentType ? { content_type: file.contentType } : {}),
                })),
              }
            : {}),
        }),
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
    } catch (error) {
      // The request may have reached Resend: the key makes another try the same send.
      const code = signal?.aborted ? "aborted" : (error as Error)?.name === "TimeoutError" ? "timeout" : "network";
      return { kind: "retry", code };
    }
    if (response.ok) {
      const body = (await response.json().catch(() => null)) as { id?: unknown } | null;
      return typeof body?.id === "string"
        ? { kind: "sent", id: body.id }
        : { kind: "retry", code: "answer_unreadable" };
    }
    const name = await errorName(response);
    if (SEEN_NAMES.has(name)) return { kind: "seen", code: name };
    if (RETRY_NAMES.has(name) || response.status >= 500) return { kind: "retry", code: name };
    if (REFUSED_BY_STATUS.has(response.status) || response.status === 409 || response.status === 429) {
      return { kind: "refused", code: name };
    }
    return { kind: "retry", code: name };
  }
}
