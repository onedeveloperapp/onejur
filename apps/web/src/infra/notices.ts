// What each kind of notice writes by e-mail (docs/PLANO.md 4.5): every domain declares its renderers in work/emails.ts
// and the worker's registry gathers them. A renderer reads the notice alone (its params: ids and numbers, never a
// person's data), so every try of one notice, and a send the hourly net asks again, writes the same message, and the
// provider's key keeps it to one send.
import type { EmailContent } from "@onejur/email";
import type { Sql } from "postgres";

export interface NoticeRow {
  id: string;
  org_id: string | null;
  kind: string;
  channel: string;
  subject_type: string;
  subject_id: string;
  recipient: string;
  occurrence: string;
  params: Readonly<Record<string, unknown>>;
  reserved_at: Date;
}

export interface RenderedEmail {
  to: string[];
  subject: string;
  content: EmailContent;
  /** Extra headers a mail program reads, such as the one-click stop (List-Unsubscribe, RFC 8058). */
  headers?: Readonly<Record<string, string>>;
}

export type EmailRenderer = (input: { sql: Sql; notice: NoticeRow }) => Promise<RenderedEmail | null>;

/** The key the provider keeps a send by: the notice and the instant it was reserved, unique across environments. */
export function noticeKey(notice: Pick<NoticeRow, "id" | "reserved_at">): string {
  return `onejur-notice-${notice.id}-${notice.reserved_at.getTime()}`;
}
