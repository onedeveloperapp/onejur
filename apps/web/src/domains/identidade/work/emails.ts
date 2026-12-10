// The identity domain's e-mails (docs/PLANO.md 4.5): the invitation, to found a firm or to join one. The renderer reads
// the invitation by the notice's subject and makes a link of its own while the invitation is open; with the invitation
// closed, or with no address of the app to link to (APP_ORIGIN), there is nothing to send.
import { fill } from "../../../infra/catalog.ts";
import type { EmailRenderer } from "../../../infra/notices.ts";
import messages from "../messages.pt-BR.json" with { type: "json" };

const day = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const text = (key: string, values?: Readonly<Record<string, string | number>>): string => {
  const value = (messages as Record<string, string>)[key];
  if (value === undefined) throw new Error(`catalog_key_missing:${key}`);
  return fill(value, values);
};

interface InvitationLink {
  token: string;
  email: string;
  kind: "found" | "join";
  firm_name: string | null;
  inviter_name: string | null;
  firm_function: string | null;
  expires_at: Date;
}

export const emails: Record<string, EmailRenderer> = {
  "core.invitation": async ({ sql, notice }) => {
    const origin = process.env.APP_ORIGIN?.replace(/\/+$/u, "");
    if (!origin) return null;
    const [link] = await sql<InvitationLink[]>`select * from worker.invitation_link(${notice.subject_id}::uuid)`;
    if (!link) return null;
    const firm = link.firm_name ?? "";
    const until = text("email.invitation.until", { day: day.format(link.expires_at) });
    const action = { label: text("email.invitation.action"), href: `${origin}/convite/${link.token}` };
    const notes = [text("email.invitation.note")];
    if (link.kind === "found") {
      return {
        to: [link.email],
        subject: text("email.invitation.found.subject", { firm }),
        content: {
          preview: text("email.invitation.found.preview"),
          heading: text("email.invitation.found.heading", { firm }),
          paragraphs: [text("email.invitation.found.body"), until],
          action,
          notes,
        },
      };
    }
    const fn = link.firm_function ? text(`function.${link.firm_function}`) : "";
    return {
      to: [link.email],
      subject: text("email.invitation.join.subject", { firm }),
      content: {
        preview: text("email.invitation.join.preview"),
        heading: text("email.invitation.join.heading", { firm }),
        paragraphs: [
          link.inviter_name
            ? text("email.invitation.join.body_by", { inviter: link.inviter_name, function: fn })
            : text("email.invitation.join.body", { function: fn }),
          until,
        ],
        action,
        notes,
      },
    };
  },
};
