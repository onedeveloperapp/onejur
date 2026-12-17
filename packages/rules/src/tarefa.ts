/**
 * The firm's tasks and its procedures (POPs) (parity TR-030, TR-032, TR-033, TR-A03, TR-A08; ONE's
 * packages/rules/src/tasks.ts, carried as it was in the rule `tarefa-v1`, the owner's decisions of 2026-12-03). A POP's
 * task says when it falls relative to the event that pulled the POP: D+N days after it, D-N days before it, and with
 * "úteis" the days are the firm's working days at the lawsuit's place, read on the court's calendar the deadlines
 * already use (`courtDayOff`). The event has a first day and a last one: a confirmed deadline starts on the day its
 * term starts and ends on its fatal day, so "after" counts from the start and "before" counts back from the end; an
 * event of one day (a case opened, an admission, a departure) has both on the same day. Beside it: the limits of a
 * task, a column and a POP, declared once for the form, the command and the column (TR-A08); what a POP's steps may
 * say; and what OneJur's readings (a written procedure, a conversation) give a form, kept only as far as these checks
 * hold. Pure: the same input gives the same answer, whenever and wherever it is counted.
 */
import {
  courtDayOff,
  DEADLINE_FIRST_DAY,
  DEADLINE_LAST_DAY,
  type CourtCalendar,
  type DeadlinePlace,
} from "@onejur/rules/deadlines";
import { readDay } from "@onejur/rules/processo";

export const TASK_RULE_VERSION = "tarefa-v1";

/** The AI's tasks the tasks read with: a written procedure (TR-033) and a conversation (TR-A03). */
export const POP_READING_TASK = "tarefas.pop.leitura";
export const TASK_PROPOSAL_TASK = "tarefas.conversa.proposta";

/**
 * Every limit of the tasks and the POPs, written once (TR-A08): the zod schemas of the commands, the forms' maxLength
 * and the database's checks say these numbers, and a test holds the three together. A text over its limit is refused
 * where it is typed, never cut in silence.
 */
export const TASK_LIMITS = {
  /** A task's title, and a POP step's title. */
  title: 160,
  notes: 4000,
  checklistItem: 200,
  /** The items of one task's checklist. */
  checklistItems: 30,
  comment: 2000,
  /** The colleagues one comment names with @. */
  mentions: 10,
  columnName: 40,
  columns: 8,
  popName: 80,
  popSteps: 30,
  /** The items of one step's checklist. */
  stepChecklist: 20,
  /** What OneJur tells the client at a step "avisar o cliente" (TR-A04). */
  stepMessage: 700,
  /** Why a POP left use. */
  archiveReason: 300,
} as const;

/** The shortest a title, a column's name, a POP's name and a reason may be. */
export const TASK_MINIMUMS = { title: 2, columnName: 2, popName: 2, archiveReason: 3, stepMessage: 2 } as const;

export const TASK_STAGES = ["todo", "doing", "review", "done"] as const;
export type TaskStage = (typeof TASK_STAGES)[number];

export const TASK_ORIGINS = ["case", "conversation", "opportunity", "internal"] as const;
export type TaskOrigin = (typeof TASK_ORIGINS)[number];

export const POP_TRIGGERS = ["deadline", "case_opened", "admission", "exit", "manual"] as const;
export type PopTrigger = (typeof POP_TRIGGERS)[number];

/**
 * Whether a POP of this event may count a step's days back from an end: a deadline's end, the day of an admission or of
 * an exit, all ahead of the event. A case opened and a POP applied by hand have nothing ahead, so each step falls after.
 */
export function popCountsBefore(trigger: PopTrigger): boolean {
  return trigger === "deadline" || trigger === "admission" || trigger === "exit";
}

/** Who a step is of: who cares for the case, the lawsuit's lawyer, a function, a person, who applies it, or OneJur. */
export const POP_WHO = ["responsible", "case_lawyer", "function", "person", "applier", "one"] as const;
export type PopWho = (typeof POP_WHO)[number];

/** OneJur's own work a step may be: the piece of the deadline (TR-031), or telling the case's client (TR-A04). */
export const ONE_WORKS = ["piece", "notify_client"] as const;
export type OneWork = (typeof ONE_WORKS)[number];

export const FIRM_FUNCTIONS = ["socio", "advogado", "controladoria", "atendimento"] as const;
export type FirmFunction = (typeof FIRM_FUNCTIONS)[number];

export const POP_DIRECTIONS = ["after", "before"] as const;
export type PopDirection = (typeof POP_DIRECTIONS)[number];

export const POP_COUNTINGS = ["calendar", "business"] as const;
export type PopCounting = (typeof POP_COUNTINGS)[number];

/** No step of a procedure falls further than a year from its event. */
export const MAX_POP_DAYS = 365;

/** When a POP's task falls: D+2 is two days after, D-2u two working days before. */
export interface PopOffset {
  direction: PopDirection;
  days: number;
  counting: PopCounting;
}

/**
 * The event that pulled the POP: its first day and its last one, the same for an event of one day. `notBefore` is the
 * first day a task may fall on: for a deadline, the later of the term's start and the day the POP is applied (nobody
 * prepares a reply before the notice, nor in the past); for an admission, the day the POP is applied, its tasks before
 * the admission day being the point of them. None: no floor.
 */
export interface PopEvent {
  startsOn: string;
  endsOn: string;
  notBefore?: string | null;
}

export interface PopTaskDay {
  /** The task's day. */
  day: string;
  /** The holidays and the days the court was closed the count passed over, with their labels (weekends are not said). */
  passed: { day: string; label: string }[];
  /** An "after" task that falls past the event's last day (a task after a deadline's fatal day): the screen says so. */
  afterEnd: boolean;
  /** A task that would fall before `notBefore`: it is put on that day, and the screen says so. */
  moved: boolean;
}

export type PopTaskDayFailure = "invalid_offset" | "invalid_event";

const MS_PER_DAY = 86_400_000;

function dayNumber(day: string): number | null {
  if (day < DEADLINE_FIRST_DAY || day > DEADLINE_LAST_DAY) return null;
  const read = readDay(day);
  return read ? Date.UTC(read.year, read.month - 1, read.day) / MS_PER_DAY : null;
}

const dayText = (number: number): string => new Date(number * MS_PER_DAY).toISOString().slice(0, 10);

/** Whether an offset is one a POP may hold. */
export function isPopOffset(offset: PopOffset): boolean {
  return (
    (POP_DIRECTIONS as readonly string[]).includes(offset.direction) &&
    (POP_COUNTINGS as readonly string[]).includes(offset.counting) &&
    Number.isInteger(offset.days) &&
    offset.days >= 0 &&
    offset.days <= MAX_POP_DAYS
  );
}

/** The short code of an offset, as the firm writes it and the database keeps it: "D+2", "D-3u", "D+0". */
export function popOffsetCode(offset: PopOffset): string {
  return `D${offset.direction === "before" ? "-" : "+"}${offset.days}${offset.counting === "business" ? "u" : ""}`;
}

/** Reads a code ("D+2", "d-3u", "D + 1 u"); null when it is none. */
export function readPopOffset(code: string | null | undefined): PopOffset | null {
  const match = /^d\s*([+-])\s*(\d{1,3})\s*(u?)$/iu.exec((code ?? "").trim());
  if (!match) return null;
  const offset: PopOffset = {
    direction: match[1] === "-" ? "before" : "after",
    days: Number(match[2]),
    counting: match[3] ? "business" : "calendar",
  };
  return isPopOffset(offset) ? offset : null;
}

/**
 * The day of a POP's task. Calendar days count every day from the event's day; working days skip the weekends, the
 * national holidays and the days the court was closed at the place (the place of an internal task is none, and its
 * calendar empty: only weekends and national holidays). D+0u on a day off is the next working day, D-0u the one before.
 * No task falls before the event's `notBefore`: one that would (a deadline whose term is shorter than the POP thought,
 * a POP applied late) is put on that day and said so.
 */
export function popTaskDay(
  event: PopEvent,
  offset: PopOffset,
  calendar: CourtCalendar,
  place: DeadlinePlace,
): { ok: true; result: PopTaskDay } | { ok: false; code: PopTaskDayFailure } {
  if (!isPopOffset(offset)) return { ok: false, code: "invalid_offset" };
  const start = dayNumber(event.startsOn);
  const end = dayNumber(event.endsOn);
  const floor = event.notBefore ? dayNumber(event.notBefore) : null;
  if (start === null || end === null || end < start) return { ok: false, code: "invalid_event" };
  if (event.notBefore && floor === null) return { ok: false, code: "invalid_event" };

  const step = offset.direction === "after" ? 1 : -1;
  let number = offset.direction === "after" ? start : end;
  const passed: { day: string; label: string }[] = [];
  const offOn = (at: number): boolean => {
    const off = courtDayOff(dayText(at), calendar, place);
    if (off.off && off.label !== null) passed.push({ day: dayText(at), label: off.label });
    return off.off;
  };

  if (offset.counting === "calendar") {
    number += step * offset.days;
  } else {
    // The event's own day is day 0: a day off is first moved past, the way the task points.
    let guard = 0;
    while (offOn(number) && guard < MAX_POP_DAYS * 2) {
      number += step;
      guard += 1;
    }
    let counted = 0;
    while (counted < offset.days && guard < MAX_POP_DAYS * 4) {
      number += step;
      guard += 1;
      if (!offOn(number)) counted += 1;
    }
  }

  const moved = floor !== null && number < floor;
  const day = moved ? floor : number;
  return {
    ok: true,
    result: {
      day: dayText(day),
      passed,
      afterEnd: offset.direction === "after" && day > end,
      moved,
    },
  };
}

/** One step of a POP, as the database keeps it in `work.pops.steps`. */
export interface PopStep {
  title: string;
  /** "D+2u" */
  offset: string;
  who: PopWho;
  /** With who "function". */
  function?: FirmFunction | null;
  /** With who "person": a person of the firm. */
  user?: string | null;
  /** With who "one": what OneJur does. */
  one_work?: OneWork | null;
  /** With OneJur's work "notify_client": what the client is told, in the firm's words. */
  message?: string | null;
  checklist?: string[];
  /** The step (1 to the one before it) this one waits for. */
  after?: number | null;
}

export type PopStepProblem =
  | "steps_count"
  | "title"
  | "offset"
  | "before"
  | "who"
  | "function"
  | "person"
  | "one_work"
  | "message"
  | "checklist"
  | "after";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
// eslint-disable-next-line no-control-regex -- a title may hold no control character, as the database's check says.
const CONTROL = /[\u0000-\u001f\u007f]/u;

/** A text within its limits after its spaces are made single, with no control character. */
export function cleanLine(value: unknown, least: number, most: number): string | null {
  if (typeof value !== "string" || CONTROL.test(value)) return null;
  const clean = value.replace(/\s+/gu, " ").trim();
  return clean.length >= least && clean.length <= most ? clean : null;
}

/**
 * What is wrong with a POP's steps, by the first step that has it (1-based; 0 for the list itself), or null when every
 * step is one a POP may hold. A step of OneJur's piece is only for a deadline's POP; telling the client, only where
 * there is a case (a deadline, a case opened, by hand); a step counted back from an end, only where the event has one.
 */
export function popStepsProblem(
  steps: readonly PopStep[],
  trigger: PopTrigger,
): { step: number; code: PopStepProblem } | null {
  if (steps.length < 1 || steps.length > TASK_LIMITS.popSteps) return { step: 0, code: "steps_count" };
  for (const [index, step] of steps.entries()) {
    const at = index + 1;
    if (cleanLine(step.title, TASK_MINIMUMS.title, TASK_LIMITS.title) === null) return { step: at, code: "title" };
    if (readPopOffset(step.offset) === null || popOffsetCode(readPopOffset(step.offset)!) !== step.offset) {
      return { step: at, code: "offset" };
    }
    if (readPopOffset(step.offset)!.direction === "before" && !popCountsBefore(trigger)) {
      return { step: at, code: "before" };
    }
    if (!(POP_WHO as readonly string[]).includes(step.who)) return { step: at, code: "who" };
    if (step.who === "function" && !(FIRM_FUNCTIONS as readonly string[]).includes(step.function ?? "")) {
      return { step: at, code: "function" };
    }
    if (step.who === "person" && !UUID.test(step.user ?? "")) return { step: at, code: "person" };
    if (step.who === "one") {
      if (!(ONE_WORKS as readonly string[]).includes(step.one_work ?? "")) return { step: at, code: "one_work" };
      if (step.one_work === "piece" && trigger !== "deadline") return { step: at, code: "one_work" };
      if (step.one_work === "notify_client" && (trigger === "admission" || trigger === "exit")) {
        return { step: at, code: "one_work" };
      }
      if (
        step.one_work === "notify_client" &&
        cleanLine(step.message, TASK_MINIMUMS.stepMessage, TASK_LIMITS.stepMessage) === null
      ) {
        return { step: at, code: "message" };
      }
    }
    const checklist = step.checklist ?? [];
    if (
      checklist.length > TASK_LIMITS.stepChecklist ||
      checklist.some((item) => cleanLine(item, 1, TASK_LIMITS.checklistItem) === null)
    ) {
      return { step: at, code: "checklist" };
    }
    if (step.after !== null && step.after !== undefined) {
      if (!Number.isInteger(step.after) || step.after < 1 || step.after >= at) return { step: at, code: "after" };
    }
  }
  return null;
}

/** The day of each step of a POP for one event, in order: the step's day, or null when its offset cannot be counted. */
export function popDays(
  steps: readonly Pick<PopStep, "offset">[],
  event: PopEvent,
  calendar: CourtCalendar,
  place: DeadlinePlace,
): ({ day: string; moved: boolean; afterEnd: boolean } | null)[] {
  return steps.map((step) => {
    const offset = readPopOffset(step.offset);
    if (!offset) return null;
    const outcome = popTaskDay(event, offset, calendar, place);
    return outcome.ok
      ? { day: outcome.result.day, moved: outcome.result.moved, afterEnd: outcome.result.afterEnd }
      : null;
  });
}

type Raw = Record<string, unknown>;
const record = (value: unknown): Raw =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : {};
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const said = (value: unknown, most: number): string =>
  typeof value === "string" ? value.replace(/\s+/gu, " ").trim().slice(0, most) : "";
/** OneJur's own sentence: no dash and no exclamation mark reach a person (the rules of writing). */
const plain = (value: string): string =>
  value
    .replace(/\s*[—–]\s*/gu, ", ")
    .replace(/!/gu, ".")
    .trim();

/** A POP as OneJur read it from the firm's written procedure (TR-033): the panel fills itself from it. */
export interface PopReading {
  /** The document describes a procedure with steps, by the model's word. */
  isProcedure: boolean;
  name: string;
  trigger: PopTrigger;
  steps: PopStep[];
  /** What the person should check, in a sentence of OneJur's. */
  note: string;
}

const TRIGGER_OF: Record<string, PopTrigger> = {
  prazo: "deadline",
  caso_aberto: "case_opened",
  admissao: "admission",
  saida: "exit",
  manual: "manual",
};
const WHO_OF: Record<string, PopWho> = {
  responsavel: "responsible",
  advogado_do_caso: "case_lawyer",
  funcao: "function",
  quem_aplica: "applier",
};

/**
 * What the reading of a written procedure gives the panel of a new POP (task `tarefas.pop.leitura`): only what passes
 * the POP's own checks. A step whose title is no title is left out; a day count beyond a year is a year; a step of a
 * function the answer did not name is of who cares for the case; a step of a case's people in a POP of the team is of
 * who applies it. Never a person's name: the reading names none, and a step of one person is written by the person.
 */
export function popReadingOf(raw: unknown): PopReading {
  const answer = record(raw);
  const trigger = TRIGGER_OF[said(answer.gatilho, 20)] ?? "manual";
  const team = trigger === "admission" || trigger === "exit";
  const steps: PopStep[] = [];
  for (const item of list(answer.passos)) {
    if (steps.length >= TASK_LIMITS.popSteps) break;
    const step = record(item);
    const read = cleanLine(said(step.titulo, TASK_LIMITS.title), TASK_MINIMUMS.title, TASK_LIMITS.title);
    const title = read ? cleanLine(plain(read), TASK_MINIMUMS.title, TASK_LIMITS.title) : null;
    if (!title) continue;
    const days = Math.min(Math.max(Math.trunc(Number(step.dias) || 0), 0), MAX_POP_DAYS);
    const offset = popOffsetCode({
      direction: step.antes === true ? "before" : "after",
      days,
      counting: step.uteis === true ? "business" : "calendar",
    });
    let who: PopWho = WHO_OF[said(step.quem, 30)] ?? "responsible";
    const fn = said(step.funcao, 20);
    if (who === "function" && !(FIRM_FUNCTIONS as readonly string[]).includes(fn)) who = "responsible";
    if (team && (who === "responsible" || who === "case_lawyer")) who = "applier";
    const checklist = list(step.checklist)
      .map((entry) => cleanLine(said(entry, TASK_LIMITS.checklistItem), 1, TASK_LIMITS.checklistItem))
      .filter((entry): entry is string => entry !== null)
      .slice(0, TASK_LIMITS.stepChecklist);
    steps.push({
      title,
      offset,
      who,
      function: who === "function" ? (fn as FirmFunction) : null,
      checklist,
    });
  }
  return {
    isProcedure: answer.e_procedimento === true && steps.length > 0,
    name: cleanLine(said(answer.nome, TASK_LIMITS.popName), TASK_MINIMUMS.popName, TASK_LIMITS.popName) ?? "",
    trigger,
    steps,
    note: plain(said(answer.observacoes, 300)),
  };
}

/** A task as OneJur proposed it from a conversation (TR-A03): a person reads it, changes it and applies it. */
export interface TaskProposal {
  title: string;
  notes: string;
  /** Its day, never before today nor beyond a year; "" when the conversation says none. */
  dueOn: string;
  checklist: string[];
}

/**
 * What the proposal of a task from a conversation gives the panel (task `tarefas.conversa.proposta`): a title that is a
 * title (else none, and the panel stays blank for the person), notes within their limit, a day the conversation said
 * that is today or later and within a year, and up to ten checklist items. Never whose it is: a person chooses.
 */
export function taskProposalOf(raw: unknown, today: string): TaskProposal | null {
  const answer = record(raw);
  const title = cleanLine(said(answer.titulo, TASK_LIMITS.title), TASK_MINIMUMS.title, TASK_LIMITS.title);
  if (!title) return null;
  const notes = typeof answer.notas === "string" ? answer.notas.trim().slice(0, TASK_LIMITS.notes) : "";
  const asked = said(answer.dia, 10);
  const asDay = dayNumber(asked);
  const from = dayNumber(today);
  const dueOn = asDay !== null && from !== null && asDay >= from && asDay <= from + MAX_POP_DAYS ? asked : "";
  const checklist = list(answer.checklist)
    .map((entry) => cleanLine(said(entry, TASK_LIMITS.checklistItem), 1, TASK_LIMITS.checklistItem))
    .filter((entry): entry is string => entry !== null)
    .slice(0, 10);
  return { title: plain(title), notes: plain(notes), dueOn, checklist };
}
