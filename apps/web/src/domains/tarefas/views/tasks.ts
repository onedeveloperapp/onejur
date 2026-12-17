// What the tasks' screens compute from what the database answered (docs/PLANO.md F11): the board's address and its
// views, a day said short, whose a task is, where it came from, the days a POP's proposal would give each step (by the
// rule tarefa-v1, the same count the command makes when it is applied), and a line of a task's history. Pure.
import { popDays, readPopOffset } from "@onejur/rules/tarefa";
import { TASK_VIEWS, type PopProposal, type TaskCard, type TaskView } from "./types.ts";

export const isTaskView = (value: unknown): value is TaskView =>
  typeof value === "string" && (TASK_VIEWS as readonly string[]).includes(value);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
export const isTaskId = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

/** The board's state in its address: the view, one person (or "ninguem"), the load, the done ones, the open task. */
export interface BoardAddress {
  view: TaskView;
  person: string | null;
  load: boolean;
  done: number | null;
  task: string | null;
}

export function boardAddressOf(params: Readonly<Record<string, string | string[] | undefined>>): BoardAddress {
  const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";
  const view = one(params.ver);
  const person = one(params.pessoa);
  const done = Number.parseInt(one(params.feitas), 10);
  return {
    view: isTaskView(view) ? view : "all",
    person: person === "ninguem" || isTaskId(person) ? person : null,
    load: one(params.como) === "carga",
    done: Number.isInteger(done) && done >= 0 && done <= 100_000 ? done : null,
    task: isTaskId(one(params.tarefa)) ? one(params.tarefa) : null,
  };
}

/** The board's address with a change: a value of null leaves it out. */
export function boardHref(current: BoardAddress, change: Partial<Record<keyof BoardAddress, string | number | null>>) {
  const merged: Record<string, string | number | null> = {
    ver: current.view === "all" ? null : current.view,
    pessoa: current.person,
    como: current.load ? "carga" : null,
    feitas: current.done,
    tarefa: current.task,
  };
  const keys: Record<keyof BoardAddress, string> = {
    view: "ver",
    person: "pessoa",
    load: "como",
    done: "feitas",
    task: "tarefa",
  };
  for (const [key, value] of Object.entries(change) as [keyof BoardAddress, string | number | null][]) {
    merged[keys[key]] = key === "view" && value === "all" ? null : value;
  }
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries(merged)) if (value !== null && value !== "") next.set(key, String(value));
  const text = next.toString();
  return text ? `/tarefas?${text}` : "/tarefas";
}

const SHORT = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "UTC" });

/** A day of the calendar (YYYY-MM-DD) as "dd/mm". */
export function shortDay(day: string): string {
  return SHORT.format(new Date(`${day}T12:00:00Z`));
}

/** Where a task's day stands against today: past it, today, or ahead. */
export function dueState(card: Pick<TaskCard, "due_on" | "done_at">, today: string): "late" | "today" | "ahead" | null {
  if (!card.due_on || card.done_at) return null;
  if (card.due_on < today) return "late";
  return card.due_on === today ? "today" : "ahead";
}

/** One step of a POP as a deadline's card proposes it: its day by the rule, its title, and whose it would be. */
export interface ProposedStep {
  title: string;
  day: string | null;
  owner: string | null;
  byOne: boolean;
  oneWork: string | null;
  moved: boolean;
}

/** The steps a proposal would make, each dated by the rule over the deadline's term and the court's calendar. */
export function proposedSteps(proposal: PopProposal): ProposedStep[] {
  const floor = proposal.starts_on > proposal.today ? proposal.starts_on : proposal.today;
  const days = popDays(
    proposal.pop.steps,
    { startsOn: proposal.starts_on, endsOn: proposal.ends_on, notBefore: floor },
    proposal.calendar,
    proposal.place,
  );
  return proposal.pop.steps.map((step, index) => ({
    title: step.title,
    day: days[index]?.day ?? null,
    owner: proposal.owners[index]?.name ?? null,
    byOne: proposal.owners[index]?.by_one === true,
    oneWork: proposal.owners[index]?.one_work ?? null,
    moved: days[index]?.moved === true,
  }));
}

/** A step's offset said for people ("D+2u" as a code, kept): the days and whether they are working ones. */
export function offsetParts(code: string): { direction: "after" | "before"; days: number; business: boolean } {
  const read = readPopOffset(code);
  return read
    ? { direction: read.direction, days: read.days, business: read.counting === "business" }
    : { direction: "after", days: 0, business: false };
}

/** The words a step's day is said in, from the catalog ("panel.offset.*"), with {count} and {span} left to fill. */
export interface OffsetWords {
  /** "No dia do evento" */
  same: string;
  /** "No fim" */
  end: string;
  day: string;
  days: string;
  businessDay: string;
  businessDays: string;
  /** "{span} depois do evento" */
  after: string;
  /** "{span} antes do fim" */
  before: string;
}

/** The catalog's words of a step's day, picked from an island's words by their keys. */
export function offsetWordsOf(words: Readonly<Record<string, string>>): OffsetWords {
  const say = (key: string) => words[`panel.offset.${key}`] ?? "";
  return {
    same: say("same"),
    end: say("end"),
    day: say("day"),
    days: say("days"),
    businessDay: say("business_day"),
    businessDays: say("business_days"),
    after: say("after"),
    before: say("before"),
  };
}

/**
 * A step's day as people read it, the same words the POP's editor uses ("Depois do evento", "Antes do fim", "Dias
 * úteis"): "2 dias úteis depois do evento", "1 dia antes do fim", "No dia do evento". The code ("D+2u") never shows.
 */
export function offsetSaid(code: string | null, words: OffsetWords): string {
  if (!code || !readPopOffset(code)) return "";
  const { direction, days, business } = offsetParts(code);
  if (days === 0) return direction === "before" ? words.end : words.same;
  const span = (
    days === 1 ? (business ? words.businessDay : words.day) : business ? words.businessDays : words.days
  ).replace("{count}", String(days));
  return (direction === "before" ? words.before : words.after).replace("{span}", span);
}
