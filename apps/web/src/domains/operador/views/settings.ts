// The platform's configuration the operator changes by the console (parity OP-025; rule 4): each number with its
// range, in the groups the page shows. A key out of this list changes by a migration, beside the code that reads it.

export const SETTING_GROUPS = ["invitations", "support", "people", "billing", "ai", "copias", "alerts"] as const;
export type SettingGroup = (typeof SETTING_GROUPS)[number];

export interface NumberSetting {
  key: string;
  group: SettingGroup;
  min: number;
  max: number;
}

export const NUMBER_SETTINGS = [
  { key: "invitation_days", group: "invitations", min: 1, max: 60 },
  { key: "founding_invitation_days", group: "invitations", min: 1, max: 120 },
  { key: "invitations_per_day", group: "invitations", min: 1, max: 500 },
  { key: "support_visit_minutes", group: "support", min: 5, max: 480 },
  { key: "support_access_max_hours", group: "support", min: 1, max: 168 },
  { key: "person_request_days", group: "people", min: 4, max: 15 },
  { key: "billing_grace_days", group: "billing", min: 0, max: 60 },
  { key: "checkout_hours", group: "billing", min: 1, max: 168 },
  { key: "ai_output_days", group: "ai", min: 1, max: 365 },
  { key: "document_reads_per_day", group: "ai", min: 1, max: 5000 },
  { key: "alert_app_failure", group: "alerts", min: 1, max: 1000 },
  { key: "alert_job_dead", group: "alerts", min: 1, max: 1000 },
  { key: "alert_work_reconciled", group: "alerts", min: 1, max: 1000 },
  { key: "alert_attention_reconciled", group: "alerts", min: 1, max: 1000 },
  { key: "alert_deletion_asked", group: "alerts", min: 1, max: 1000 },
  { key: "alert_deletion_due", group: "alerts", min: 1, max: 1000 },
  { key: "alert_billing", group: "alerts", min: 1, max: 1000 },
  { key: "alert_backup_failed", group: "alerts", min: 1, max: 1000 },
  { key: "alert_drill_failed", group: "alerts", min: 1, max: 1000 },
  { key: "backup_keep_nights", group: "copias", min: 7, max: 90 },
  { key: "drill_memory_mb", group: "copias", min: 128, max: 8192 },
] as const satisfies readonly NumberSetting[];

export type NumberSettingKey = (typeof NUMBER_SETTINGS)[number]["key"];

/** The range of a number of the list, or null for a key that is not in it. */
export function settingRange(key: string): { min: number; max: number } | null {
  return NUMBER_SETTINGS.find((one) => one.key === key) ?? null;
}

/** A WhatsApp number as typed ("(62) 99999-9999") with the country's code, "" when blank, null when it is none. */
export function supportNumber(typed: string): string | null {
  const digits = typed.replace(/\D/gu, "");
  if (digits === "") return "";
  const full = digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
  return /^55[1-9]\d\d{8,9}$/u.test(full) ? full : null;
}
