// The trail of what was done, as the operator reads it (parity OP-021): every value the database keeps becomes a word.
// What an action means already comes from ref.audit_actions; the kind of thing it touched is said by its name, and what
// the event kept is said key by key, each known key with its label and its value in the form people write it (a day as
// dd/mm/aaaa, an amount in reais, a yes or a no). A key the console has no label for, and a value that is a structure,
// stay out of the line: the whole record is one click away, as the database wrote it.
import { t, type OperadorKey } from "./words.ts";
import messages from "../messages.pt-BR.json" with { type: "json" };
import { LOCALE } from "@onejur/content";

const ZONE = "America/Sao_Paulo";
const DAY = new Intl.DateTimeFormat(LOCALE, { timeZone: ZONE, day: "2-digit", month: "2-digit", year: "numeric" });
const TIME = new Intl.DateTimeFormat(LOCALE, { timeZone: ZONE, hour: "2-digit", minute: "2-digit" });
const MONEY = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "BRL" });
const COUNT = new Intl.NumberFormat(LOCALE);
const CALENDAR_DAY = /^\d{4}-\d{2}-\d{2}$/u;
const MOMENT = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/u;
const VALUE_MAX = 160;
const LIST_MAX = 5;

/** The name of the kind of thing an event touched ("Caso", "Escritório"), or its own key while the console has none. */
export function entityWord(type: string): string {
  const key = `trails.type.${type}`;
  return key in messages ? t(key as OperadorKey) : type;
}

function short(text: string): string {
  return text.length > VALUE_MAX ? `${text.slice(0, VALUE_MAX - 1)}…` : text;
}

function scalar(key: string, value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "boolean") return value ? t("trails.yes") : t("trails.no");
  if (typeof value === "number") {
    return /(?:^|_)cents$/u.test(key) ? MONEY.format(value / 100) : COUNT.format(value);
  }
  if (typeof value !== "string") return null;
  if (CALENDAR_DAY.test(value)) return DAY.format(new Date(`${value}T12:00:00Z`));
  if (MOMENT.test(value)) {
    const at = new Date(value);
    if (!Number.isNaN(at.getTime())) return t("trails.when", { day: DAY.format(at), time: TIME.format(at) });
  }
  return short(value.trim());
}

function said(key: string, value: unknown): string | null {
  if (!Array.isArray(value)) return scalar(key, value);
  const items = value.map((item) => scalar(key, item));
  if (items.some((item) => item === null)) return null;
  if (items.length === 0) return null;
  const shown = items.slice(0, LIST_MAX).join(", ");
  return items.length > LIST_MAX ? t("trails.list_more", { items: shown, count: items.length - LIST_MAX }) : shown;
}

/** What an event kept, as labelled facts: only the keys the console names, each value in people's form. */
export function keptFacts(metadata: Record<string, unknown>): { key: string; label: string; value: string }[] {
  return Object.entries(metadata).flatMap(([key, value]) => {
    const label = `trails.kept.${key}`;
    if (!(label in messages)) return [];
    const text = said(key, value);
    return text === null ? [] : [{ key, label: t(label as OperadorKey), value: text }];
  });
}
