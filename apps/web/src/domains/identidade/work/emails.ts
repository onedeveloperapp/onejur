// The identity domain's e-mails (docs/PLANO.md 4.5): the invitation, to found a firm or to join one, and the support's
// request for access. The invitation's renderer reads the invitation by the notice's subject and makes a link of its
// own while the invitation is open; the request's reads the request and the person it goes to while it is open and
// they still decide for the firm. Closed, or with no address of the app to link to (APP_ORIGIN), nothing is sent.
import { fill } from "../../../infra/catalog.ts";
import type { EmailRenderer } from "../../../infra/notices.ts";
import messages from "../messages.pt-BR.json" with { type: "json" };
import { LOCALE } from "@onejur/content";

const day = new Intl.DateTimeFormat(LOCALE, {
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

interface SupportRequestEmail {
  email: string;
  firm_name: string;
  reason: string;
}

export const emails: Record<string, EmailRenderer> = {
  "core.support_request": async ({ sql, notice }) => {
    const origin = process.env.APP_ORIGIN?.replace(/\/+$/u, "");
    if (!origin) return null;
    const [row] = await sql<SupportRequestEmail[]>`
      select * from worker.support_request_email(${notice.subject_id}::uuid, ${notice.recipient}::uuid)`;
    if (!row) return null;
    const firm = row.firm_name;
    return {
      to: [row.email],
      subject: text("email.support_request.subject", { firm }),
      content: {
        preview: text("email.support_request.preview"),
        heading: text("email.support_request.heading", { firm }),
        paragraphs: [text("email.support_request.body", { reason: row.reason }), text("email.support_request.how")],
        action: { label: text("email.support_request.action"), href: `${origin}/settings/suporte` },
        notes: [text("email.support_request.note")],
      },
    };
  },

  // The welcome of a person who founded a firm or joined one (parity ID-013).
  "core.welcome": async ({ sql, notice }) => {
    const origin = process.env.APP_ORIGIN?.replace(/\/+$/u, "");
    if (!origin) return null;
    const [row] = await sql<{ email: string; firm_name: string; founded: boolean }[]>`
      select * from worker.welcome_email(${notice.subject_id}::uuid)`;
    if (!row) return null;
    const firm = row.firm_name;
    return {
      to: [row.email],
      subject: text("email.welcome.subject"),
      content: {
        preview: text("email.welcome.preview", { firm }),
        heading: text("email.welcome.heading"),
        paragraphs: [
          text(row.founded ? "email.welcome.founded" : "email.welcome.joined", { firm }),
          text("email.welcome.how"),
        ],
        action: { label: text("email.welcome.action"), href: `${origin}/inicio` },
        notes: [],
      },
    };
  },

  // The answer to a request to delete an account, without deleting it (parity OP-A18): the operator's own words.
  "core.deletion_declined": async ({ sql, notice }) => {
    const origin = process.env.APP_ORIGIN?.replace(/\/+$/u, "");
    if (!origin) return null;
    const [row] = await sql<{ email: string; answer: string }[]>`
      select * from worker.data_request_email(${notice.subject_id}::uuid)`;
    if (!row) return null;
    return {
      to: [row.email],
      subject: text("email.deletion_declined.subject"),
      content: {
        preview: text("email.deletion_declined.preview"),
        heading: text("email.deletion_declined.heading"),
        paragraphs: [text("email.deletion_declined.body"), row.answer, text("email.deletion_declined.how")],
        action: { label: text("email.deletion_declined.action"), href: `${origin}/settings/seus-dados` },
        notes: [],
      },
    };
  },

  // The account is gone: the address is on the notice alone, until it is sent (worker.notice_done).
  "core.account_deleted": async ({ notice }) => {
    const to = notice.params.to;
    if (typeof to !== "string" || !to) return null;
    return {
      to: [to],
      subject: text("email.account_deleted.subject"),
      content: {
        preview: text("email.account_deleted.preview"),
        heading: text("email.account_deleted.heading"),
        paragraphs: [text("email.account_deleted.body")],
        notes: [text("email.account_deleted.note")],
      },
    };
  },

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
