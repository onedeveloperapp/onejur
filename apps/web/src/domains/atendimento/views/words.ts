// The words of the attendance's screens (the firm's WhatsApp, its conversations, the simulator), from the domain's
// catalog, said on the server.
import { LOCALE } from "@onejur/content";
import { fill } from "../../../infra/catalog.ts";
import messages from "../messages.pt-BR.json" with { type: "json" };

export type AtendimentoKey = keyof typeof messages;

export function t(key: AtendimentoKey, values?: Readonly<Record<string, string | number>>): string {
  return fill(messages[key], values);
}

/** Whether the catalog has words for a key built from data. */
export function has(key: string): key is AtendimentoKey {
  return key in messages;
}

/**
 * Who speaks for the firm (parity AT-025): its virtual assistant by the name the firm gave it, or by none; it always
 * says it is the assistant and never speaks as a person of the team.
 */
export function assistantWho(firm: string, attendant: string | null): string {
  const name = (attendant ?? "").trim();
  return name ? t("turn.who_named", { name, firm }) : t("turn.who", { firm });
}

/**
 * Where a meeting with a lawyer stands, in one line for the conversation and the case (parity AT-032): offered and
 * waiting for the client's choice, a person agreeing on the time, or set for a moment with whom and how.
 */
export function meetingLine(meeting: {
  status: string;
  lawyer: string | null;
  starts_at: string | null;
  mode: "call" | "video" | "office" | null;
  offered: unknown[];
}): string {
  const lawyer = meeting.lawyer || t("meeting.lawyer_none");
  if (meeting.status === "offered") return t("meeting.line_offered", { count: meeting.offered.length, lawyer });
  if (meeting.status === "to_person") return t("meeting.line_to_person");
  if (meeting.starts_at) {
    return t("meeting.line_set", {
      when: when(meeting.starts_at),
      lawyer,
      how: t(`meeting.mode.${meeting.mode ?? "call"}`),
    });
  }
  return t("meeting.line_to_person");
}

/** The words of a refusal's code, or the general ones when the code has none. */
export function refusal(code: string): string {
  const key = `error.${code}` as AtendimentoKey;
  return key in messages ? t(key) : t("error.failed");
}

const ANY_COMMAND = [
  "in_visit",
  "not_in_visit",
  "no_session",
  "no_firm",
  "invalid",
  "not_allowed",
  "factor_due",
] as const;

/** The words of the codes a screen's acts may be refused with, the ones every command may answer included. */
export function refusals(codes: readonly string[] = []): Record<string, string> {
  return Object.fromEntries([...ANY_COMMAND, ...codes].map((code) => [code, refusal(code)]));
}

const WHEN = new Intl.DateTimeFormat(LOCALE, { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
const HOUR = new Intl.DateTimeFormat(LOCALE, { timeZone: "America/Sao_Paulo", timeStyle: "short" });

/** An instant as Brasília writes it: "11/12/2026, 14:05". */
const DAY = new Intl.DateTimeFormat(LOCALE, { timeZone: "America/Sao_Paulo", dateStyle: "short" });

/** An instant's day in Brasília: "12/12/2026". */
export function day(at: string | Date): string {
  return DAY.format(typeof at === "string" ? new Date(at) : at);
}

export function when(at: string | Date): string {
  return WHEN.format(typeof at === "string" ? new Date(at) : at);
}

/** An instant's hour in Brasília: "14:05". */
export function hour(at: string | Date): string {
  return HOUR.format(typeof at === "string" ? new Date(at) : at);
}

/** A WhatsApp number as people read it: "+55 (62) 99999-0000". */
export function phone(digits: string): string {
  const d = digits.replace(/\D/gu, "");
  const local = d.startsWith("55") && d.length >= 12 ? d.slice(2) : d;
  if (local.length === 11) return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  if (local.length === 10) return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  return `+${d}`;
}
