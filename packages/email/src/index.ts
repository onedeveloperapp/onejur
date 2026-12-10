export {
  checkMessage,
  MAX_RECIPIENTS,
  type EmailMessage,
  type EmailSender,
  type SendOutcome,
} from "@onejur/email/types";
export { FakeEmailSender, type SentEmail } from "@onejur/email/fake";
export { ResendEmailSender, type ResendOptions } from "@onejur/email/providers/resend";
export { EMAIL_COLORS, escapeHtml, layout, type EmailContent } from "@onejur/email/layout";
