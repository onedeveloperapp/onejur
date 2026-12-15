// The e-mail sender of this process (docs/PLANO.md 4.5, the lane send): Resend when its key and its sender are set,
// else the provider in memory, which stands where Resend stands in development and sends nothing to anyone.
import { BRAND } from "@onejur/content";
import { FakeEmailSender, ResendEmailSender, type EmailLogo, type EmailSender } from "@onejur/email";

/**
 * The logo at the top of every e-mail: the light lockup that `npm run brand:assets` derives at three times this size
 * (apps/web/public/brand/email-logo.png), served by the app; its proportion is the master's, which email.test.ts holds.
 */
export const EMAIL_LOGO = { path: "/brand/email-logo.png", width: 146, height: 32 } as const;

/** The logo with the app's address (APP_ORIGIN); with none, the e-mails go with no logo, since a mail program reads no relative address. */
export function emailLogo(): EmailLogo | null {
  const origin = process.env.APP_ORIGIN?.trim().replace(/\/+$/u, "");
  if (!origin) return null;
  return { src: `${origin}${EMAIL_LOGO.path}`, alt: BRAND.name, width: EMAIL_LOGO.width, height: EMAIL_LOGO.height };
}

let current: EmailSender | null = null;

export function emailSender(): EmailSender {
  if (current) return current;
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  current = apiKey && from ? new ResendEmailSender({ apiKey, from }) : new FakeEmailSender();
  return current;
}

/** True when the sender is the provider in memory: what it "sends" reaches nobody, and a notice says so. */
export function emailSimulated(): boolean {
  return emailSender() instanceof FakeEmailSender;
}

/** Only the seam tests replace the sender; null goes back to the environment's. */
export function replaceEmailSender(next: EmailSender | null): void {
  current = next;
}

/** Who receives the platform's alerts: ALERT_EMAIL_TO, comma separated, in the worker's own environment only. */
export function operatorAddresses(): string[] {
  return (process.env.ALERT_EMAIL_TO ?? "")
    .split(",")
    .map((address) => address.trim())
    .filter(Boolean);
}
