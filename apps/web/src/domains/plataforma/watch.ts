// The Vercel's watch (docs/PLANO.md 4.5, "A batida"; parity OP-052, OP-A13): every ten minutes a scheduled route asks
// the database for the worker's last beat. What the worker cannot tell of itself, its own silence and a database that
// does not answer, goes from here to the operators by e-mail, at most once per condition and hour: the key of each
// e-mail names the condition and the hour, and the provider keeps a key for a day, so the next ask of the same hour
// sends nothing. No personal data: the condition and the hour.
import { BRAND, LOCALE } from "@onejur/content";
import { layout } from "@onejur/email";
import { fill } from "../../infra/catalog.ts";
import { emailLogo, emailSender, operatorAddresses } from "../../infra/email.ts";
import messages from "./messages.pt-BR.json" with { type: "json" };
import { readWorkerBeat } from "./queries.ts";

/** Minutes with no beat before the worker counts as silent; the worker's own processes alert after the same 15. */
export const WATCH_SILENT_MINUTES = 15;
/** Seconds the watch waits for the database. */
export const WATCH_DATABASE_SECONDS = 8;

export type WatchCondition = "worker_silent" | "db_down";

export interface WatchResult {
  database: "ok" | "down";
  workerAt: string | null;
  conditions: WatchCondition[];
  told: WatchCondition[];
}

const clock = new Intl.DateTimeFormat(LOCALE, {
  timeZone: "America/Sao_Paulo",
  hour: "2-digit",
  minute: "2-digit",
  day: "numeric",
  month: "long",
});

const words = messages as Record<string, string>;
const say = (key: string, values: Readonly<Record<string, string | number>> = {}) => {
  const value = words[key];
  if (value === undefined) throw new Error(`catalog_key_missing:${key}`);
  return fill(value, { brand: BRAND.name, ...values });
};

/** What the watch sees, from the beat it read (or none, when the database did not answer). Pure. */
export function watchConditions(
  read: { database: "ok" | "down"; workerAt: string | null },
  now: Date,
): WatchCondition[] {
  if (read.database === "down") return ["db_down"];
  if (read.workerAt === null) return ["worker_silent"];
  const silentFor = now.getTime() - new Date(read.workerAt).getTime();
  return silentFor > WATCH_SILENT_MINUTES * 60_000 ? ["worker_silent"] : [];
}

/** The e-mail's key: the condition and the hour in UTC, so a second ask of the same hour is the same send. Pure. */
export function watchKey(condition: WatchCondition, now: Date): string {
  return `watch-${condition}-${now.toISOString().slice(0, 13)}`;
}

function message(condition: WatchCondition, read: { workerAt: string | null }, now: Date) {
  const body =
    condition === "db_down"
      ? say("email.watch.db_down.body", { since: clock.format(now), seconds: WATCH_DATABASE_SECONDS })
      : read.workerAt
        ? say("email.watch.worker_silent.body", { since: clock.format(new Date(read.workerAt)) })
        : say("email.watch.worker_silent.never");
  return {
    subject: say(`email.watch.${condition}.subject`),
    content: {
      preview: say(`email.watch.${condition}.heading`),
      heading: say(`email.watch.${condition}.heading`),
      paragraphs: [body, say(`email.watch.${condition}.hint`)],
      notes: [say("email.watch.note")],
    },
  };
}

async function withinSeconds<T>(work: Promise<T>, seconds: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error("watch_timeout")), seconds * 1000);
  });
  work.catch(() => {});
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}

/** One look: the beat read, the conditions found, and each told to the operators once per hour. */
export async function watchPlatform(now: Date = new Date()): Promise<WatchResult> {
  let read: { database: "ok" | "down"; workerAt: string | null };
  try {
    const beat = await withinSeconds(readWorkerBeat(), WATCH_DATABASE_SECONDS);
    read = { database: "ok", workerAt: beat.workerAt };
  } catch {
    read = { database: "down", workerAt: null };
  }
  const conditions = watchConditions(read, now);
  const to = operatorAddresses();
  const told: WatchCondition[] = [];
  for (const condition of conditions) {
    if (to.length === 0) break;
    const written = message(condition, read, now);
    const { html, text } = layout(written.content, { logo: emailLogo() });
    const outcome = await emailSender().send({
      to,
      subject: written.subject,
      html,
      text,
      tags: [{ name: "kind", value: `watch_${condition}` }],
      idempotencyKey: watchKey(condition, now),
    });
    if (outcome.kind === "sent" || outcome.kind === "seen") told.push(condition);
  }
  return { ...read, conditions, told };
}
