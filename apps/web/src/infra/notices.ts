// What each kind of notice writes by e-mail (docs/PLANO.md 4.5): every domain declares its renderers in work/emails.ts
// and the worker's registry gathers them. A renderer reads what the notice and its job carry, so every try of one
// notice writes the same message, and the provider's key keeps it to one send.
import type { EmailContent } from "@onejuri/email";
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
  reserved_at: Date;
}

export interface RenderedEmail {
  to: string[];
  subject: string;
  content: EmailContent;
}

export type EmailRenderer = (input: {
  sql: Sql;
  notice: NoticeRow;
  payload: Readonly<Record<string, unknown>>;
}) => Promise<RenderedEmail | null>;

/** The key the provider keeps a send by: the notice and the instant it was reserved, unique across environments. */
export function noticeKey(notice: Pick<NoticeRow, "id" | "reserved_at">): string {
  return `onejuri-notice-${notice.id}-${notice.reserved_at.getTime()}`;
}
