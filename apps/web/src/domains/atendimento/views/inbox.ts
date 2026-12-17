// The rules of what the attendance's list and conversation say (the review of 2026-12-17): where each row stands, in one
// rule with the view "Esperando você" (what the database says the conversation owes the reader, private.team_owes_why);
// what holds the field to write (a number switched off, the 24 hours past); the day of a time, as a list and a thread read
// it; who wrote the last message; and why a message did not go. Pure, so a test reads each.
import { LOCALE } from "@onejur/content";
import type { ConversationOwes, ConversationRow, ThreadMessage } from "../queries.ts";
import { has, t } from "./words.ts";

const ZONE = "America/Sao_Paulo";
const KEY = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" });
const HOUR = new Intl.DateTimeFormat(LOCALE, { timeZone: ZONE, timeStyle: "short" });
const DAY_MONTH = new Intl.DateTimeFormat(LOCALE, { timeZone: ZONE, day: "2-digit", month: "2-digit" });
const DAY = new Intl.DateTimeFormat(LOCALE, { timeZone: ZONE, dateStyle: "short" });

const asDate = (at: string | Date) => (typeof at === "string" ? new Date(at) : at);

/** An instant's day in Brasília, as "2026-12-17": two instants of one day have the same key. */
export function dayKey(at: string | Date): string {
  return KEY.format(asDate(at));
}

/** Which day an instant is from where the reader stands: today, yesterday, or before. */
function whichDay(at: string | Date, now: Date): "today" | "yesterday" | "before" {
  const key = dayKey(at);
  if (key === dayKey(now)) return "today";
  if (key === dayKey(new Date(now.getTime() - 86_400_000))) return "yesterday";
  return "before";
}

/**
 * The time of a row of the list: the hour for today, "ontem", the day and the month for this year, and the whole day
 * before it. A conversation still since last week never reads as one of today.
 */
export function rowTime(at: string | Date, now: Date): string {
  const which = whichDay(at, now);
  if (which === "today") return HOUR.format(asDate(at));
  if (which === "yesterday") return t("inbox.time.yesterday");
  return KEY.format(asDate(at)).slice(0, 4) === KEY.format(now).slice(0, 4)
    ? DAY_MONTH.format(asDate(at))
    : DAY.format(asDate(at));
}

/** The heading of a day of the thread: "Hoje", "Ontem" or "12/12/2026". */
export function dayHeading(at: string | Date, now: Date): string {
  const which = whichDay(at, now);
  if (which === "today") return t("inbox.day.today");
  if (which === "yesterday") return t("inbox.day.yesterday");
  return DAY.format(asDate(at));
}

/** Items of a thread split by day, in their order, each day with its heading. */
export function byDay<T extends { at: string }>(
  items: readonly T[],
  now: Date,
): { key: string; heading: string; items: T[] }[] {
  const days: { key: string; heading: string; items: T[] }[] = [];
  for (const item of items) {
    const key = dayKey(item.at);
    const last = days.at(-1);
    if (last && last.key === key) last.items.push(item);
    else days.push({ key, heading: dayHeading(item.at, now), items: [item] });
  }
  return days;
}

/** A client waiting with OneJur this long means OneJur's answer is late: the platform's failure, never the team's. */
export const ONEJUR_LATE_MINUTES = 10;
/** The long wait of the list's filter "Esperando há mais de 2 horas", past which any wait is said. */
export const LONG_WAIT_MINUTES = 120;

/** How long the client waits, in words: "Esperando há 3 h". */
export function waitWords(since: string, now: Date): string {
  const minutes = Math.max(1, Math.round((now.getTime() - Date.parse(since)) / 60_000));
  if (minutes < 60) return t("inbox.waits_minutes", { count: minutes });
  const hours = Math.round(minutes / 60);
  if (hours < 48) return t("inbox.waits_hours", { count: hours });
  return t("inbox.waits_days", { count: Math.round(hours / 24) });
}

/** What a conversation owes the reader, in words (the row, the conversation's head). */
export function owesWords(owes: ConversationOwes): string {
  return t(`inbox.owes.${owes}`);
}

/** Who holds a conversation, in words. */
export function holderWords(holder: ConversationRow["holder"], heldBy: string | null): string {
  if (holder === "person")
    return heldBy ? t("inbox.holder.person", { name: heldBy }) : t("inbox.holder.person_unknown");
  return t(`inbox.holder.${holder}`);
}

export interface RowState {
  /** The words of where the row stands. */
  text: string;
  /** Whose turn: the reader's (attention), OneJur at work, a failure of the platform, or information. */
  tone: "attention" | "working" | "failure" | "info";
  /** "Esperando há 3 h", only where a person can do something about it or the wait is long. */
  wait: string | null;
}

/**
 * Where a row of the list stands, by the rule "Esperando você" counts with: what it owes the reader first (OneJur called
 * a person, its answer waits for "Enviar", a meeting waits for how the case goes on); then OneJur answering, or late
 * past its turn, while the client waits on OneJur's side; else who holds it. How long the client waits is said only when
 * the turn is the team's or the wait is long: a wait OneJur is answering asks nothing of anybody.
 */
export function rowState(
  row: Pick<ConversationRow, "owes" | "holder" | "held_by" | "waits_since" | "wait_owner">,
  now: Date,
): RowState {
  const minutes = row.waits_since ? (now.getTime() - Date.parse(row.waits_since)) / 60_000 : 0;
  const waiting = row.waits_since !== null;
  if (row.owes) {
    return { text: owesWords(row.owes), tone: "attention", wait: waiting ? waitWords(row.waits_since!, now) : null };
  }
  if (row.holder === "onejur" && waiting && row.wait_owner !== "team") {
    return minutes < ONEJUR_LATE_MINUTES
      ? { text: t("inbox.onejur_answering"), tone: "working", wait: null }
      : { text: t("inbox.onejur_late"), tone: "failure", wait: null };
  }
  const teamTurn = row.holder !== "onejur" || row.wait_owner === "team";
  return {
    text: holderWords(row.holder, row.held_by),
    tone: "info",
    wait: waiting && (teamTurn || minutes >= LONG_WAIT_MINUTES) ? waitWords(row.waits_since!, now) : null,
  };
}

/** The last message of a row, with who wrote it when it was not the client: "Ana: Vou ver e te retorno." */
export function previewWords(
  row: Pick<ConversationRow, "last_preview" | "last_author" | "last_by" | "last_by_me">,
): string {
  const text = row.last_preview ?? "";
  if (!text) return "";
  switch (row.last_author) {
    case "onejur":
      return t("inbox.last.onejur", { text });
    case "phone":
      return t("inbox.last.phone", { text });
    case "person":
      if (row.last_by_me) return t("inbox.last.me", { text });
      return row.last_by ? t("inbox.last.person", { name: row.last_by, text }) : t("inbox.last.team", { text });
    default:
      return text;
  }
}

/**
 * What holds the field to write an answer, in one rule (the conversation's line and the disabled "Responder"): the firm's
 * number switched off first, which nothing in the conversation changes; then the 24 hours past since the client wrote.
 */
export function replyHold(thread: {
  number_active: boolean;
  window_until: string | null;
}): "number_off" | "window_closed" | null {
  if (!thread.number_active) return "number_off";
  if (thread.window_until === null) return "window_closed";
  return null;
}

/** Why a message did not go, from its code (the vendor's, or the platform's), in words. */
export function failedWords(code: string | null): string {
  const key = `inbox.failed.${code ?? ""}`;
  if (code && has(key)) return t(key);
  if (code?.startsWith("rejected")) return t("inbox.failed.rejected");
  return t("inbox.failed.platform");
}

/** What a message with no words is, in words: "Foto", "Documento", "Áudio"; never the code of its kind. */
export function kindWords(message: Pick<ThreadMessage, "kind">): string {
  const key = `inbox.kind.${message.kind}`;
  return has(key) ? t(key) : t("inbox.kind.other");
}
