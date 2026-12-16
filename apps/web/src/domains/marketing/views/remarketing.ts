// The Remarketing's screen rules (docs/PLANO.md F12; parity MK-014, MK-017, MK-018): the line a card says of its
// remarketing ("Mensagem 1 de 2 · a próxima amanhã às 8h"), a stage's rule in words, the moment of a line in the
// person's day, and the page's address. Pure, read by the page and by its islands alike; the words are the catalog's.
import { amountOf, proposalOf, stageRule, type RemarketingRule } from "@onejur/rules/remarketing";
import type { RemarketingStageRead, RemarketingView } from "./types.ts";

const TIME_ZONE = "America/Sao_Paulo";
const DAY_KEY = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE });
const DAY = new Intl.DateTimeFormat("pt-BR", { timeZone: TIME_ZONE, day: "2-digit", month: "2-digit" });
const CLOCK = new Intl.DateTimeFormat("pt-BR", {
  timeZone: TIME_ZONE,
  hour: "numeric",
  minute: "2-digit",
  hourCycle: "h23",
});

/** A moment as a person says it in Brasília: today, tomorrow or a day, and the hour ("8h", "14h30"). */
export interface Moment {
  key: "when.today" | "when.tomorrow" | "when.day";
  day: string;
  hour: string;
}

export function momentOf(at: string, now: Date): Moment | null {
  const moment = new Date(at);
  if (Number.isNaN(moment.getTime())) return null;
  const [hours = "0", minutes = "00"] = CLOCK.format(moment).split(":");
  const hour = minutes === "00" ? `${Number(hours)}h` : `${Number(hours)}h${minutes}`;
  const day = DAY_KEY.format(moment);
  const today = DAY_KEY.format(now);
  const tomorrow = DAY_KEY.format(new Date(now.getTime() + 86_400_000));
  const key = day === today ? "when.today" : day === tomorrow ? "when.tomorrow" : "when.day";
  return { key, day: DAY.format(moment), hour };
}

/** The line of a card's remarketing, the most telling first; null when it has nothing to say. */
export type RemarketingLine =
  | { key: "line.next"; step: number; total: number; when: Moment }
  | { key: "line.first"; when: Moment }
  | { key: "line.ending"; step: number; total: number; when: Moment }
  | { key: "line.ending_none"; when: Moment }
  | { key: "line.stopped" }
  | { key: "line.lost"; step: number }
  | { key: "line.kept" }
  | null;

/**
 * Where a card's remarketing stands, in one line (MK-017, MK-018). On the board a card says it only once something
 * happened (a message went, the loss waits, a person stopped it, OneJur lost it); the list of who is in remarketing says
 * the first message too.
 */
export function remarketingLine(view: RemarketingView | null, now: Date, first = false): RemarketingLine {
  if (!view) return null;
  switch (view.state) {
    case "waiting": {
      const when = view.next_at ? momentOf(view.next_at, now) : null;
      if (!when) return null;
      if (view.step > 0) return { key: "line.next", step: view.step, total: view.total, when };
      return first ? { key: "line.first", when } : null;
    }
    case "ending": {
      const when = view.lose_at ? momentOf(view.lose_at, now) : null;
      if (!when) return null;
      return view.step > 0
        ? { key: "line.ending", step: view.step, total: view.total, when }
        : { key: "line.ending_none", when };
    }
    case "stopped":
      return { key: "line.stopped" };
    case "lost":
      return { key: "line.lost", step: view.step };
    case "kept":
      return { key: "line.kept" };
    default:
      return null;
  }
}

/** A line in words, its moment said as the catalog says a moment. */
export function lineWords(
  line: RemarketingLine,
  say: (key: string, values?: Record<string, string | number>) => string,
) {
  if (!line) return null;
  const when = "when" in line ? say(line.when.key, { day: line.when.day, hour: line.when.hour }) : "";
  switch (line.key) {
    case "line.next":
      return say(line.key, { step: line.step, total: line.total, when });
    case "line.ending":
      // No message goes after these, so the line says how many went, never "1 de 2".
      return say(line.step === 1 ? "line.ending_one" : line.key, { step: line.step, when });
    case "line.first":
    case "line.ending_none":
      return say(line.key, { when });
    case "line.lost":
      return say(line.step === 0 ? "line.lost_none" : line.step === 1 ? "line.lost_one" : line.key, {
        step: line.step,
      });
    default:
      return say(line.key);
  }
}

/** The rule a stage follows now: the firm's, the platform's proposal, or none. */
export function ruleOfStage(stage: RemarketingStageRead, proposal: unknown): RemarketingRule & { custom: boolean } {
  return stageRule({ key: stage.key, proposed: stage.proposed, saved: stage.saved }, proposalOf(proposal));
}

/** A while in words: "3 h", "1 dia", "3 dias". */
export function amountWords(minutes: number, say: (key: string, values?: Record<string, string | number>) => string) {
  const { amount, unit } = amountOf(minutes);
  if (unit === "hours") return say("amount.hours", { count: amount });
  return amount === 1 ? say("amount.day") : say("amount.days", { count: amount });
}

/** How long since a moment, as a card says it: "20 min", "3 h", "2 dias"; null for a moment to come or unread. */
export function sinceWords(
  at: string,
  now: Date,
  say: (key: string, values?: Record<string, string | number>) => string,
): string | null {
  const minutes = Math.floor((now.getTime() - new Date(at).getTime()) / 60_000);
  if (!Number.isFinite(minutes) || minutes < 0) return null;
  if (minutes < 60) return say("amount.minutes", { count: Math.max(minutes, 1) });
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return say("amount.hours", { count: hours });
  return say("amount.days", { count: Math.floor(hours / 24) });
}

/** The hours before each message, as a sentence lists them: "3 h e de 20 h", "1 h, de 3 h e de 1 dia". */
export function stepsWords(
  steps: readonly number[],
  say: (key: string, values?: Record<string, string | number>) => string,
) {
  const parts = steps.map((step) => amountWords(step, say));
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(say("list.comma"))}${say("list.and")}${parts.at(-1)}`;
}

/** What the Remarketing page's address holds: the area, the month (none for this one), a stage's panel. */
export interface RemarketingAddress {
  area: string | null;
  month: string | null;
  stage: string | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/u;
const one = (value: string | string[] | undefined): string | null =>
  typeof value === "string" ? value : Array.isArray(value) ? (value[0] ?? null) : null;

/** The address read from the page's search, anything malformed left out. */
export function remarketingAddressOf(
  params: Readonly<Record<string, string | string[] | undefined>>,
): RemarketingAddress {
  const area = one(params.area);
  const month = one(params.mes);
  const stage = one(params.etapa);
  return {
    area: area && UUID.test(area) ? area : null,
    month: month && MONTH.test(month) ? month : null,
    stage: stage && UUID.test(stage) ? stage : null,
  };
}

/** The page's address with a change: the same area and month unless said, and a stage's panel only when asked. */
export function remarketingHref(address: RemarketingAddress, change: Partial<RemarketingAddress> = {}): string {
  const next = { ...address, ...change };
  const params = new URLSearchParams();
  if (next.area) params.set("area", next.area);
  if (next.month) params.set("mes", next.month);
  if (next.stage) params.set("etapa", next.stage);
  const query = params.toString();
  return query ? `/marketing/remarketing?${query}` : "/marketing/remarketing";
}
