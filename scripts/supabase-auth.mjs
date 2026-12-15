#!/usr/bin/env node
/**
 * The sign-in's e-mails and the Auth settings of a Supabase project (docs/PLANO.md F9; parity ID-A02, OP-039, SP-A11):
 * the six templates in pt-BR with the name OneJur, drawn from the identity's catalog by
 * apps/web/src/domains/identidade/auth-emails.ts, and the Resend as the Auth's mail server.
 *
 *   node scripts/supabase-auth.mjs                       writes infra/supabase/templates/<kind>.html and subjects.json
 *   node scripts/supabase-auth.mjs --apply --project <ref>
 *       sends the templates, the subjects, the SMTP of the Resend, the site's address and the allowed returns to the
 *       project, through the Management API. Reads SUPABASE_ACCESS_TOKEN, RESEND_API_KEY, EMAIL_FROM ("OneJur
 *       <login@dominio>") and APP_ORIGIN from the environment, and prints only the names of the fields it set.
 *
 * The logo comes from the project's own site address ({{ .SiteURL }}), which --apply sets to APP_ORIGIN. A unit test
 * (auth-emails.test.ts) fails when a written template differs from what the catalog draws.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "infra", "supabase", "templates");
const { authEmailTemplates, AUTH_EMAILS } = await import("../apps/web/src/domains/identidade/auth-emails.ts");

const LOGO = { src: "{{ .SiteURL }}/brand/email-logo.png", alt: "OneJur", width: 146, height: 32 };
const templates = authEmailTemplates(LOGO);

const args = process.argv.slice(2);
if (!args.includes("--apply")) {
  fs.mkdirSync(out, { recursive: true });
  for (const kind of AUTH_EMAILS) fs.writeFileSync(path.join(out, `${kind}.html`), `${templates[kind].html}\n`);
  const subjects = Object.fromEntries(AUTH_EMAILS.map((kind) => [kind, templates[kind].subject]));
  fs.writeFileSync(path.join(out, "subjects.json"), `${JSON.stringify(subjects, null, 2)}\n`);
  console.log(`Wrote ${AUTH_EMAILS.length} templates and their subjects to infra/supabase/templates/.`);
  process.exit(0);
}

const project = args[args.indexOf("--project") + 1];
const need = (name) => {
  const value = process.env[name]?.trim();
  if (!value) {
    console.error(`${name} is not set.`);
    process.exit(1);
  }
  return value;
};
if (!project || project.startsWith("--") || !/^[a-z0-9]{20}$/u.test(project)) {
  console.error("Name the project: --project <ref> (the 20 letters of its address).");
  process.exit(1);
}
const token = need("SUPABASE_ACCESS_TOKEN");
const resendKey = need("RESEND_API_KEY");
const from = need("EMAIL_FROM");
const origin = need("APP_ORIGIN").replace(/\/+$/u, "");
const address = /<([^>]+)>/u.exec(from)?.[1] ?? from;

const body = {
  site_url: origin,
  uri_allow_list: `${origin}/**`,
  mailer_secure_email_change_enabled: true,
  smtp_admin_email: address,
  smtp_sender_name: "OneJur",
  smtp_host: "smtp.resend.com",
  smtp_port: "465",
  smtp_user: "resend",
  smtp_pass: resendKey,
};
for (const kind of AUTH_EMAILS) {
  body[`mailer_subjects_${kind}`] = templates[kind].subject;
  body[`mailer_templates_${kind}_content`] = templates[kind].html;
}

const answer = await fetch(`https://api.supabase.com/v1/projects/${project}/config/auth`, {
  method: "PATCH",
  headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
  body: JSON.stringify(body),
  signal: AbortSignal.timeout(30_000),
});
if (!answer.ok) {
  console.error(`The Management API answered ${answer.status}.`);
  process.exit(1);
}
console.log(`Set on ${project}: ${Object.keys(body).join(", ")}.`);
