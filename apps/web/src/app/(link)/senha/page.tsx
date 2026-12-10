// Asking for the link to a new password (parity ID-006): the same answer whether the address has an account or not.
import type { Metadata } from "next";
import { identityWords as t } from "../../../domains/identidade/index.ts";
import { Logo } from "../../../ui/logo.tsx";
import { SendLinkForm } from "./password-forms.tsx";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function PasswordPage() {
  return (
    <div className="flex flex-col gap-6 py-10">
      <Logo />
      <div className="flex flex-col gap-2">
        <h1 className="text-text-primary-dark text-2xl font-extrabold">{t("password.title")}</h1>
        <p className="text-text-secondary-dark">{t("password.lead")}</p>
      </div>
      <SendLinkForm
        words={{
          email: t("field.email"),
          send: t("password.send"),
          sending: t("password.sending"),
          sent: t("password.sent"),
          errors: { rate_limited: t("error.rate_limited"), unavailable: t("error.unavailable") },
          failed: t("error.failed"),
        }}
      />
    </div>
  );
}
