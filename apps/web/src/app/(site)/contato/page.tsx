// The contact (parity SP-002; D5: "Falar com a equipe" is the site's main action): name, e-mail and message, kept and
// told to OneJur's team, answered by e-mail. Static: only the form's action runs per visitor.
import type { Metadata } from "next";
import {
  BreadcrumbJsonLd,
  CONTACT_LIMITS,
  pageMetadata,
  Section,
  SectionHeader,
  siteWords as t,
} from "../../../domains/site/index.ts";
import { ContactForm } from "./contact-form.tsx";

export const metadata: Metadata = pageMetadata({
  path: "/contato",
  title: t("contact.meta_title"),
  description: t("contact.meta_description"),
});

export default function ContactPage() {
  return (
    <Section decor="glow">
      <BreadcrumbJsonLd items={[{ name: t("nav.contact"), path: "/contato" }]} />
      <div className="mx-auto grid max-w-5xl gap-10 md:grid-cols-[1fr_1.2fr]">
        <SectionHeader as="h1" align="start" title={t("contact.title")} subtitle={t("contact.subtitle")} />
        <div className="border-grey-100 bg-background-paper relative rounded-2xl border p-6 shadow-sm md:p-8">
          <ContactForm
            limits={CONTACT_LIMITS}
            words={{
              name: t("contact.name"),
              email: t("contact.email"),
              message: t("contact.message"),
              send: t("contact.send"),
              sending: t("contact.sending"),
              sent: t("contact.sent"),
              tooMany: t("contact.too_many"),
              failed: t("contact.failed"),
              invalid: {
                name: t("contact.invalid_name"),
                email: t("contact.invalid_email"),
                message: t("contact.invalid_message"),
              },
            }}
          />
        </div>
      </div>
    </Section>
  );
}
