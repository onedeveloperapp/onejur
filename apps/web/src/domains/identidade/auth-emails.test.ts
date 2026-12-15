import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AUTH_EMAILS, authEmailTemplates } from "./auth-emails.ts";

const written = path.resolve(__dirname, "..", "..", "..", "..", "..", "infra", "supabase", "templates");
const logo = { src: "{{ .SiteURL }}/brand/email-logo.png", alt: "OneJur", width: 146, height: 32 };

describe("the sign-in's e-mails of the Supabase Auth", () => {
  const templates = authEmailTemplates(logo);

  it("are written as the catalog draws them (npm run auth:templates writes them again)", () => {
    for (const kind of AUTH_EMAILS) {
      expect(fs.readFileSync(path.join(written, `${kind}.html`), "utf8"), kind).toBe(`${templates[kind].html}\n`);
    }
    const subjects = JSON.parse(fs.readFileSync(path.join(written, "subjects.json"), "utf8")) as Record<string, string>;
    expect(subjects).toEqual(Object.fromEntries(AUTH_EMAILS.map((kind) => [kind, templates[kind].subject])));
  });

  it("bring each link back to the app's return with the token's hash and a type it accepts", () => {
    expect(templates.confirmation.html).toContain("{{ .RedirectTo }}&amp;token_hash={{ .TokenHash }}&amp;type=signup");
    expect(templates.recovery.html).toContain("&amp;type=recovery");
    expect(templates.email_change.html).toContain("&amp;type=email_change");
    expect(templates.email_change.html).toContain("{{ .NewEmail }}");
    expect(templates.reauthentication.html).toContain("{{ .Token }}");
    expect(templates.reauthentication.html).not.toContain('href="{{');
  });

  it("say OneJur and never the previous products' names", () => {
    for (const kind of AUTH_EMAILS) {
      expect(templates[kind].subject).toContain("OneJur");
      expect(templates[kind].html).not.toMatch(/FlyeeClub|\bONE\b/u);
    }
  });
});
