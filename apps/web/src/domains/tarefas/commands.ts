// What a person of the firm changes on the tasks and the POPs (docs/PLANO.md F11; TR-027 to TR-039, TR-A03, TR-A08):
// each a command of the database (api.task_*, api.pop_*), which checks who may again. The limits are the rule's
// (TASK_LIMITS, declared once): the schemas below, the forms' maxLength and the columns' checks say the same numbers,
// and a text over them is refused where it is typed, never cut. A POP's days are counted here by the rule tarefa-v1,
// in the same transaction that applies it, so what is applied is what was counted.
import {
  FIRM_FUNCTIONS,
  ONE_WORKS,
  POP_TRIGGERS,
  POP_WHO,
  popDays,
  popStepsProblem,
  TASK_LIMITS,
  TASK_MINIMUMS,
  TASK_RULE_VERSION,
  TASK_STAGES,
  type PopStep,
} from "@onejur/rules/tarefa";
import { z } from "zod";
import { action } from "../../infra/action.ts";
import { DatabaseRefusal } from "../../infra/db.ts";
import type { PopPlace } from "./views/types.ts";

const id = z.string().uuid();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/u);

/** The fields of a task, as the panel sends them: every limit TASK_LIMITS' (TR-A08). */
export const TASK_FIELDS = z.object({
  title: z.string().trim().min(TASK_MINIMUMS.title).max(TASK_LIMITS.title).optional(),
  notes: z.string().max(TASK_LIMITS.notes).nullable().optional(),
  owner_id: id.nullable().optional(),
  due_on: day.nullable().optional(),
  column_id: id.optional(),
  origin: z.enum(["case", "conversation", "internal"]).optional(),
  case_id: id.optional(),
  conversation_id: id.optional(),
  checklist: z
    .array(z.string().trim().min(1).max(TASK_LIMITS.checklistItem))
    .max(TASK_LIMITS.checklistItems)
    .optional(),
});

/** A new task, or a change of one (TR-030): answers the task. */
export const saveTask = action(z.object({ task: id.nullable(), fields: TASK_FIELDS }), async (input, { tx }) => {
  const [row] = await tx<{ id: string }[]>`
    select api.task_save(${input.task}::uuid, ${tx.json(input.fields as never)}::jsonb) as id`;
  return { task: row?.id ?? null };
});

/** A task moved to a column, before another or at its end (TR-027, TR-029): answers the column's stage. */
export const moveTask = action(z.object({ task: id, column: id, before: id.nullable() }), async (input, { tx }) => {
  const [row] = await tx<{ s: string }[]>`
      select api.task_move(${input.task}::uuid, ${input.column}::uuid, ${input.before}::uuid) as s`;
  return { stage: row?.s ?? null };
});

/** A task marked done, or open again (TR-030). */
export const markTaskDone = action(z.object({ task: id, done: z.boolean() }), async (input, { tx }) => {
  const [row] = await tx<{ d: boolean }[]>`select api.task_done(${input.task}::uuid, ${input.done}) as d`;
  return { done: row?.d === true };
});

/** A task leaves the board, by who wrote it or who decides for the firm (TR-030). */
export const deleteTask = action(z.object({ task: id }), async (input, { tx }) => {
  const [row] = await tx<{ d: boolean }[]>`select api.task_delete(${input.task}::uuid) as d`;
  return { deleted: row?.d === true };
});

/** An item of a task's checklist written, checked or removed (TR-030). */
export const saveChecklistItem = action(
  z.object({
    task: id,
    item: id.nullable(),
    text: z.string().trim().min(1).max(TASK_LIMITS.checklistItem).nullable(),
    done: z.boolean().nullable(),
    remove: z.boolean(),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string | null }[]>`
      select api.task_checklist_save(${input.task}::uuid, ${input.item}::uuid, ${input.text}, ${input.done},
                                     ${input.remove}) as id`;
    return { item: row?.id ?? null };
  },
);

/** A comment on a task, naming colleagues with @, each told on their bell (TR-030). */
export const addTaskComment = action(
  z.object({
    task: id,
    body: z.string().trim().min(1).max(TASK_LIMITS.comment),
    mentions: z.array(id).max(TASK_LIMITS.mentions),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string }[]>`
      select api.task_comment_add(${input.task}::uuid, ${input.body}, ${input.mentions}::uuid[]) as id`;
    return { comment: row?.id ?? null };
  },
);

/** The board's columns named and ordered by who decides for the firm (TR-028). */
export const saveTaskColumns = action(
  z.object({
    columns: z
      .array(
        z.object({
          id: id.nullable(),
          name: z.string().trim().min(TASK_MINIMUMS.columnName).max(TASK_LIMITS.columnName),
          stage: z.enum(TASK_STAGES),
        }),
      )
      .min(1)
      .max(TASK_LIMITS.columns),
  }),
  async (input, { tx }) => {
    const [row] = await tx<
      { n: number }[]
    >`select api.task_columns_save(${tx.json(input.columns as never)}::jsonb) as n`;
    return { columns: row?.n ?? 0 };
  },
);

/** A POP's step, as the editor sends it: what the rule's popStepsProblem then checks whole. */
export const POP_STEP = z.object({
  title: z.string().trim().min(TASK_MINIMUMS.title).max(TASK_LIMITS.title),
  offset: z.string().max(8),
  who: z.enum(POP_WHO),
  function: z.enum(FIRM_FUNCTIONS).nullable().optional(),
  user: id.nullable().optional(),
  one_work: z.enum(ONE_WORKS).nullable().optional(),
  message: z.string().trim().max(TASK_LIMITS.stepMessage).nullable().optional(),
  checklist: z.array(z.string().trim().min(1).max(TASK_LIMITS.checklistItem)).max(TASK_LIMITS.stepChecklist),
  after: z.number().int().min(1).max(TASK_LIMITS.popSteps).nullable().optional(),
});

/** Only what a step of its kind keeps: a function's step no person, OneJur's no checklist owner, and so on. */
function stepKept(step: z.infer<typeof POP_STEP>): PopStep {
  return {
    title: step.title.replace(/\s+/gu, " ").trim(),
    offset: step.offset,
    who: step.who,
    ...(step.who === "function" ? { function: step.function ?? null } : {}),
    ...(step.who === "person" ? { user: step.user ?? null } : {}),
    ...(step.who === "one" ? { one_work: step.one_work ?? null } : {}),
    ...(step.who === "one" && step.one_work === "notify_client" ? { message: step.message?.trim() ?? null } : {}),
    checklist: step.checklist.map((item) => item.replace(/\s+/gu, " ").trim()),
    ...(step.after ? { after: step.after } : {}),
  };
}

/**
 * A POP written by who decides for the firm or the controladoria (TR-032, TR-033): the rule checks its steps first and
 * the database again; one that started from the firm's written procedure names the reading. Answers the POP.
 */
export const savePop = action(
  z.object({
    pop: id.nullable(),
    name: z.string().trim().min(TASK_MINIMUMS.popName).max(TASK_LIMITS.popName),
    trigger: z.enum(POP_TRIGGERS),
    acts: z.array(z.string().max(60)).max(40),
    steps: z.array(POP_STEP).min(1).max(TASK_LIMITS.popSteps),
    reading: id.nullable(),
  }),
  async (input, { tx }) => {
    const steps = input.steps.map(stepKept);
    const problem = popStepsProblem(steps, input.trigger);
    if (problem) throw new DatabaseRefusal(`step_${problem.code}`);
    const [row] = await tx<{ id: string }[]>`
      select api.pop_save(${input.pop}::uuid, ${input.name}, ${input.trigger},
                          ${input.trigger === "deadline" ? input.acts : []}::text[], ${tx.json(steps as never)}::jsonb,
                          ${input.reading}::uuid) as id`;
    return { pop: row?.id ?? null };
  },
);

/** A POP leaves use, archived with its reason, never deleted (TR-032). */
export const archivePop = action(
  z.object({
    pop: id,
    reason: z.string().trim().min(TASK_MINIMUMS.archiveReason).max(TASK_LIMITS.archiveReason),
  }),
  async (input, { tx }) => {
    await tx`select api.pop_archive(${input.pop}::uuid, ${input.reason})`;
    return {};
  },
);

interface ApplyTarget extends PopPlace {
  steps: PopStep[];
  starts_on: string;
  ends_on: string;
  today: string;
}

/** The days of each step, by the rule, for applying a POP (never before today, never before the term's start). */
export function applyDays(target: ApplyTarget): (string | null)[] {
  const floor = target.starts_on > target.today ? target.starts_on : target.today;
  return popDays(
    target.steps,
    { startsOn: target.starts_on, endsOn: target.ends_on, notBefore: floor },
    target.calendar,
    target.place,
  ).map((counted) => counted?.day ?? null);
}

/**
 * A person applies a POP (TR-034, TR-037): to a confirmed deadline, or by hand to a case or to nothing. The days are
 * counted by the rule tarefa-v1 over what the database answers in this same transaction, then applied with its
 * version. Answers how many tasks it made.
 */
export const applyPop = action(
  z.object({ pop: id, case: id.nullable(), deadline: id.nullable() }),
  async (input, { tx }) => {
    const [target] = await tx<{ t: ApplyTarget | null }[]>`
      select api.pop_apply_target(${input.pop}::uuid, ${input.case}::uuid, ${input.deadline}::uuid) as t`;
    if (!target?.t) throw new DatabaseRefusal("pop_not_found");
    const days = applyDays(target.t);
    const [row] = await tx<{ r: { run: string; tasks: number } }[]>`
      select api.pop_apply(${input.pop}::uuid, ${input.case}::uuid, ${input.deadline}::uuid, ${tx.json(days)}::jsonb,
                           ${TASK_RULE_VERSION}) as r`;
    return { tasks: row?.r.tasks ?? 0 };
  },
);

/** "Não usar POP neste prazo" (TR-034): one answer per deadline. */
export const declinePop = action(z.object({ deadline: id }), async (input, { tx }) => {
  const [row] = await tx<{ d: boolean }[]>`select api.pop_decline(${input.deadline}::uuid) as d`;
  return { declined: row?.d === true };
});

/** The firm's written procedure sent for OneJur to read a POP from (TR-033): answers the reading. */
export const requestPopReading = action(z.object({ file: id }), async (input, { tx }) => {
  const [row] = await tx<{ id: string }[]>`select api.pop_read(${input.file}::uuid) as id`;
  return { reading: row?.id ?? null };
});

/** The written procedure goes back at once, once read (TR-033). */
export const forgetPopFile = action(z.object({ file: id }), async (input, { tx }) => {
  const [row] = await tx<{ f: boolean }[]>`select api.pop_file_forget(${input.file}::uuid) as f`;
  return { forgotten: row?.f === true };
});

/** Who cares for a case, chosen on its Tasks card (TR-037). */
export const setCaseResponsible = action(z.object({ case: id, person: id.nullable() }), async (input, { tx }) => {
  await tx`select api.case_responsible_set(${input.case}::uuid, ${input.person}::uuid)`;
  return {};
});

/** "Criar tarefa" in a conversation asks OneJur to propose it (TR-A03): answers the proposal the panel waits for. */
export const proposeTask = action(z.object({ conversation: id }), async (input, { tx }) => {
  const [row] = await tx<{ id: string }[]>`select api.task_propose(${input.conversation}::uuid) as id`;
  return { proposal: row?.id ?? null };
});
