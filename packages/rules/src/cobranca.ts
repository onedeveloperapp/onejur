/**
 * The reminders of payment of a bill to receive (cobranca-v1; docs/PLANO.md 4.8, F10; parity FI-035 to FI-038, the
 * owner's decision of 2026-12-03): three days before the due day and on it, to the client the bill is of, in the firm's
 * name, with the firm's own way to pay; seven days after, nothing more to the client, and who decides for the firm is
 * told. The rule says which step a bill owes on a day and the day the next one falls on; the database keeps each step
 * once (ops.outbound_notices, the occurrence the step) and checks, when one goes, what only it knows (the client's
 * WhatsApp, SAIR, the hours and the day's ceiling of the notices, the firm's number). Pure: no clock of its own, the
 * day is given (Brasília's).
 *
 * The line a bill says of its reminders is read back from the steps kept, in the order a person reads what matters.
 */

export const COBRANCA_RULE = "cobranca-v1";

export const REMINDER_STEPS = ["before", "due", "after"] as const;
export type ReminderStep = (typeof REMINDER_STEPS)[number];

/** How a step stands as the database keeps it (the states of ops.outbound_notices). */
export type KeptState = "reserved" | "sending" | "sent" | "skipped" | "failed" | "unconfirmed";

export interface KeptStep {
  step: ReminderStep;
  state: KeptState;
  /** Why it did not go (skipped or failed), as the database said it; null otherwise. */
  reason: string | null;
  /** When it was kept, as an ISO instant. */
  at: string;
}

/** What the rule needs of a bill. */
export interface ReminderBill {
  direction: "pay" | "receive";
  status: string;
  dueOn: string;
  /** What is still owed, in cents. */
  restCents: number;
  /** A person said this bill is not to be reminded. */
  off: boolean;
}

const DAY_MS = 86_400_000;

/** A day moved by whole days, as YYYY-MM-DD. */
export function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T12:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** The day each step falls on, for a bill due on a day: three before, the day itself, seven after. */
export function reminderDays(dueOn: string): Record<ReminderStep, string> {
  return { before: addDays(dueOn, -3), due: dueOn, after: addDays(dueOn, 7) };
}

/** Whether a kept step went to the client, or may have gone (its fate unknown): never sent twice, counted as said. */
export const stepWent = (step: Pick<KeptStep, "state">): boolean =>
  step.state === "sent" || step.state === "sending" || step.state === "reserved" || step.state === "unconfirmed";

/** Whether a bill is reminded at all: to receive, open, something still owed, not set aside, the firm's switch on. */
export function remindable(bill: ReminderBill, on: boolean): boolean {
  return on && bill.direction === "receive" && bill.status === "open" && bill.restCents > 0 && !bill.off;
}

export interface ReminderPlan {
  /** The step the bill owes now, or none. */
  now: ReminderStep | null;
  /** The day the next step falls on after this one, or none when the ladder ends. */
  nextDay: string | null;
}

/**
 * Which step a bill owes on a day and the day of the next. "before" from three days to one before its due day,
 * "due" on it, "after" from the seventh day after: the end of the ladder, which is always kept once (so a bill whose
 * days passed, brought late or reminded with nothing sent, ends too) and owes nothing more. A step already kept is
 * never owed again; a bill that is not reminded owes nothing.
 */
export function reminderPlan(
  bill: ReminderBill,
  steps: readonly Pick<KeptStep, "step">[],
  today: string,
  on: boolean,
): ReminderPlan {
  if (!remindable(bill, on)) return { now: null, nextDay: null };
  const kept = new Set(steps.map((step) => step.step));
  if (kept.has("after")) return { now: null, nextDay: null };
  const days = reminderDays(bill.dueOn);
  if (today >= days.after) return { now: "after", nextDay: null };
  const owed = (step: ReminderStep) => !kept.has(step);
  let now: ReminderStep | null = null;
  if (today === days.due && owed("due")) now = "due";
  else if (today >= days.before && today < days.due && owed("before")) now = "before";
  // The next one: a step to the client still ahead of today, else the end of the ladder.
  const ahead = (["before", "due"] as const).find(
    (step) => step !== now && owed(step) && days[step] > today && (step !== "before" || today < days.due),
  );
  return { now, nextDay: ahead ? days[ahead] : days.after };
}

/** How the end of the ladder goes: told to who decides when something went to the client, else ended in silence. */
export function afterOutcome(steps: readonly Pick<KeptStep, "step" | "state">[]): "told" | "quiet" {
  return steps.some((step) => step.step !== "after" && stepWent(step)) ? "told" : "quiet";
}

/**
 * How a step of a bill stands on a day: went (sent or on its way), skipped with why, to come on its day, to come on
 * its day only once the bill has a client, or not owed.
 */
export type StepState =
  | { kind: "sent"; at: string }
  | { kind: "told"; at: string }
  | { kind: "skipped"; reason: string; at: string }
  | { kind: "coming"; day: string }
  | { kind: "waits_client"; day: string }
  | { kind: "none" };

const keptOf = (steps: readonly KeptStep[], step: ReminderStep) => steps.find((item) => item.step === step);

export function stepStates(
  bill: ReminderBill,
  steps: readonly KeptStep[],
  today: string,
  on: boolean,
  hasClient: boolean,
): Record<ReminderStep, StepState> {
  const days = reminderDays(bill.dueOn);
  const open = remindable(bill, on);
  const state = (step: ReminderStep): StepState => {
    const kept = keptOf(steps, step);
    if (kept) {
      if (step === "after") {
        return kept.state === "sent" ? { kind: "told", at: kept.at } : { kind: "none" };
      }
      if (stepWent(kept)) return { kind: "sent", at: kept.at };
      return { kind: "skipped", reason: kept.state === "failed" ? "failed" : (kept.reason ?? "failed"), at: kept.at };
    }
    if (!open || (step !== "after" && days[step] < today) || (step === "before" && today >= days.due)) {
      return { kind: "none" };
    }
    if (step === "after") return { kind: "coming", day: days.after };
    // A step to the client goes only once the bill has one: said as such, never as a reminder that will go.
    if (!hasClient) return { kind: "waits_client", day: days[step] };
    return { kind: "coming", day: days[step] };
  };
  return { before: state("before"), due: state("due"), after: state("after") };
}

/** The one line a bill to receive says of its reminders, or none (a bill to pay, or the firm's reminders off). */
export type ReminderLine =
  | { kind: "off"; reason: string }
  | { kind: "no_client" }
  | { kind: "stopped_by_payment" }
  | { kind: "ended"; at: string; told: boolean }
  | { kind: "skipped"; reason: string; next: ReminderStep | null; nextDay: string | null }
  | { kind: "sent"; at: string; next: ReminderStep | null; nextDay: string | null }
  | { kind: "first"; day: string }
  | null;

/**
 * The line: not to be reminded (with why), with no client, stopped by its payment, ended, the last one that did not
 * go (with the next, when one is to come), the last one sent with the next, or when the first goes. A step that did
 * not go for want of a client says nothing once the bill has one: the line then says what comes next.
 */
export function reminderLine(
  bill: ReminderBill & { offReason: string | null },
  steps: readonly KeptStep[],
  today: string,
  on: boolean,
  hasClient: boolean,
): ReminderLine {
  if (bill.direction !== "receive" || !on) return null;
  const toClient = steps.filter((step) => step.step !== "after");
  const went = toClient.filter(stepWent);
  if (bill.status !== "open" || bill.restCents <= 0) return went.length > 0 ? { kind: "stopped_by_payment" } : null;
  if (bill.off) return { kind: "off", reason: bill.offReason ?? "" };
  const end = keptOf(steps, "after");
  if (end) return { kind: "ended", at: end.at, told: end.state === "sent" };
  if (!hasClient) return { kind: "no_client" };
  const states = stepStates(bill, steps, today, on, hasClient);
  const next = REMINDER_STEPS.find((step) => states[step].kind === "coming") ?? null;
  const nextState = next ? states[next] : null;
  const nextDay = nextState?.kind === "coming" ? nextState.day : null;
  const last = [...toClient].sort((a, b) => a.at.localeCompare(b.at)).at(-1);
  if (last && !stepWent(last) && last.reason !== "no_client") {
    return { kind: "skipped", reason: last.state === "failed" ? "failed" : (last.reason ?? "failed"), next, nextDay };
  }
  if (went.length > 0) return { kind: "sent", at: went[went.length - 1]?.at ?? "", next, nextDay };
  return nextDay ? { kind: "first", day: nextDay } : null;
}

/** The reasons a step did not go, as the database keeps them; the screens say each in their words. */
export const SKIP_REASONS = [
  "no_client",
  "no_phone",
  "stopped",
  "no_way_to_pay",
  "no_template",
  "no_official_number",
  "test_case",
  "invalid_values",
  "failed",
  "nothing_sent",
] as const;
export type SkipReason = (typeof SKIP_REASONS)[number];

/** A reason the screens know, or "failed" for one they do not: a step never reads as gone when it did not. */
export const skipReasonOf = (reason: string | null | undefined): SkipReason =>
  (SKIP_REASONS as readonly string[]).includes(reason ?? "") ? (reason as SkipReason) : "failed";
