export {
  checkMessage,
  MAX_RECIPIENTS,
  type EmailMessage,
  type EmailSender,
  type SendOutcome,
} from "@onejuri/email/types";
export { FakeEmailSender, type SentEmail } from "@onejuri/email/fake";
export { ResendEmailSender, type ResendOptions } from "@onejuri/email/providers/resend";
export { EMAIL_COLORS, escapeHtml, layout, type EmailContent } from "@onejuri/email/layout";
