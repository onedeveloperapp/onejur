// The platform's e-mails: the alert to the operators (docs/PLANO.md 4.5), reserved by the tick when a condition passes
// its limit in ref.settings, with its numbers on the notice (params). In Portuguese like the operator's console.
import { fill } from "../../../infra/catalog.ts";
import { operatorAddresses } from "../../../infra/email.ts";
import type { EmailRenderer } from "../../../infra/notices.ts";
import messages from "../messages.pt-BR.json" with { type: "json" };
import { LOCALE } from "@onejur/content";

const ALERTS = [
  "app_failure",
  "job_dead",
  "work_reconciled",
  "attention_reconciled",
  "finance_reconciled",
  "ai_provider_down",
  "ai_provider_up",
  "deletion_asked",
  "deletion_due",
  "queue_deep",
  "schedule_late",
  "job_failing",
  "process_silent",
  "djen_late",
  "ai_spend",
  "backup_failed",
  "drill_failed",
  "db_swap",
  "db_memory",
  "db_connections",
  "pool_waiting",
  "platform_whatsapp",
  "calendar_missing",
] as const;
type AlertKind = (typeof ALERTS)[number];

const time = new Intl.DateTimeFormat(LOCALE, { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
const day = new Intl.DateTimeFormat(LOCALE, { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" });

const text = (key: string): string => {
  const value = (messages as Record<string, string>)[key];
  if (value === undefined) throw new Error(`catalog_key_missing:${key}`);
  return value;
};

export const emails: Record<string, EmailRenderer> = {
  "ops.alert": async ({ notice }) => {
    const params = notice.params;
    const alert = String(params.alert ?? "") as AlertKind;
    if (!ALERTS.includes(alert)) return null;
    const to = operatorAddresses();
    if (to.length === 0) return null;
    const startedAt = new Date(String(params.window_start));
    const count = Number(params.count ?? 0);
    const values = {
      where: String(params.key ?? ""),
      count,
      code: typeof params.code === "string" && params.code ? params.code : text("email.alert.no_code"),
      since: fill(text("email.alert.since"), { time: time.format(startedAt), day: day.format(startedAt) }),
    };
    return {
      to,
      subject: fill(text(`email.alert.${alert}.subject`), values),
      content: {
        preview: fill(text("email.alert.preview"), values),
        heading: fill(text(`email.alert.${alert}.heading`), values),
        paragraphs: [
          fill(text(`email.alert.${alert}.${count === 1 ? "body_one" : "body_many"}`), values),
          fill(text(`email.alert.${alert}.hint`), values),
        ],
        notes: [fill(text("email.alert.note"))],
      },
    };
  },
};
