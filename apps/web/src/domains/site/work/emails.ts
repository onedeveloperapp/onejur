// The site's e-mail: a visitor's contact told to OneJur's operators (parity SP-002), read from the contact at the send
// so nothing of the visitor stays on the notice. With no operator's address configured, nothing goes and the contact
// stays in /admin/leads.
import type { EmailRenderer } from "../../../infra/notices.ts";
import { operatorAddresses } from "../../../infra/email.ts";
import { t } from "../views/words.ts";

export const emails: Record<string, EmailRenderer> = {
  "pub.contact": async ({ sql, notice }) => {
    const to = operatorAddresses();
    if (to.length === 0) return null;
    const [row] = await sql<{ v: { name: string; email: string; message: string } | null }[]>`
      select worker.contact_notice_read(${notice.subject_id}::uuid) as v`;
    const lead = row?.v;
    if (!lead) return null;
    return {
      to,
      subject: t("email.contact.subject", { name: lead.name }),
      content: {
        preview: t("email.contact.preview", { name: lead.name }),
        heading: t("email.contact.heading"),
        paragraphs: [
          t("email.contact.from", { name: lead.name, email: lead.email }),
          ...lead.message
            .split(/\n{2,}/u)
            .map((part) => part.trim())
            .filter(Boolean),
        ],
        notes: [t("email.contact.note")],
      },
      headers: { "Reply-To": lead.email },
    };
  },
};
