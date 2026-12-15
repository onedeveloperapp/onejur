// The six e-mails of the sign-in that the Supabase Auth sends (parity ID-A02, OP-039, SP-A11), in pt-BR with the
// name OneJur, drawn with the same frame as every e-mail OneJur writes (@onejur/email's layout). They are templates of
// the service, so they carry its placeholders: a link comes back to /entrar/retorno with the token's hash and its type,
// after the address the code asked the service to return to (RedirectTo, which already holds `?next=`). Written to
// infra/supabase/templates/ by `npm run auth:templates`, and applied to a project by the same script with --apply.
import { BRAND } from "@onejur/content";
import { layout, type EmailLogo } from "@onejur/email";
import { fill } from "../../infra/catalog.ts";
import messages from "./messages.pt-BR.json" with { type: "json" };

export const AUTH_EMAILS = [
  "confirmation",
  "recovery",
  "email_change",
  "invite",
  "magic_link",
  "reauthentication",
] as const;
export type AuthEmail = (typeof AUTH_EMAILS)[number];

/** The link each e-mail carries: the return of the app with the token's hash and the type the return accepts. */
const LINKS: Record<AuthEmail, string | null> = {
  confirmation: "{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=signup",
  recovery: "{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=recovery",
  email_change: "{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=email_change",
  invite: "{{ .ConfirmationURL }}",
  magic_link: "{{ .ConfirmationURL }}",
  reauthentication: null,
};

const words = messages as Record<string, string>;
const say = (key: string, values: Readonly<Record<string, string>> = {}) => {
  const value = words[key];
  if (value === undefined) throw new Error(`catalog_key_missing:${key}`);
  return fill(value, { brand: BRAND.name, ...values });
};

/** Each template's subject and HTML, with the service's placeholders in place. Pure. */
export function authEmailTemplates(logo: EmailLogo | null): Record<AuthEmail, { subject: string; html: string }> {
  const out = {} as Record<AuthEmail, { subject: string; html: string }>;
  for (const kind of AUTH_EMAILS) {
    const values = { email: "{{ .Email }}", newEmail: "{{ .NewEmail }}", code: "{{ .Token }}" };
    const link = LINKS[kind];
    const { html } = layout(
      {
        preview: say(`auth_email.${kind}.heading`),
        heading: say(`auth_email.${kind}.heading`),
        paragraphs: [say(`auth_email.${kind}.body`, values)],
        ...(link ? { action: { label: say(`auth_email.${kind}.action`), href: link } } : {}),
        notes: [say(`auth_email.${kind}.note`)],
      },
      { logo },
    );
    out[kind] = { subject: say(`auth_email.${kind}.subject`), html };
  }
  return out;
}
