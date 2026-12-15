// The handlers of the tasks' and the POPs' work (docs/PLANO.md 4.5, F11): the case's opening, the days of a POP's run
// counted by the rule tarefa-v1, and the task proposed from a conversation.
import type { CourtCalendar, DeadlinePlace } from "@onejur/rules/deadlines";
import { popDays, TASK_PROPOSAL_TASK, TASK_RULE_VERSION, taskProposalOf, type PopStep } from "@onejur/rules/tarefa";
import { runForJob } from "../../../infra/ai.ts";
import type { Handler } from "../../../infra/worker/types.ts";

interface RunTarget {
  org_id: string;
  trigger: string;
  case_id: string | null;
  pop_ok: boolean;
  steps: PopStep[];
  starts_on: string;
  ends_on: string;
  today: string;
  place: DeadlinePlace;
  calendar: CourtCalendar;
}

/**
 * The days of a run's steps, by the rule: the event's day (the case opened, the admission, the exit), never before
 * today. Null when a step's day cannot be counted (the run ends as failed, said on the board's history).
 */
export function runDays(
  target: Pick<RunTarget, "steps" | "starts_on" | "ends_on" | "today" | "place" | "calendar">,
): string[] | null {
  const days = popDays(
    target.steps,
    { startsOn: target.starts_on, endsOn: target.ends_on, notBefore: target.today },
    target.calendar,
    target.place,
  );
  if (days.some((day) => day === null)) return null;
  return days.map((day) => day!.day);
}

interface ProposalTarget {
  org_id: string;
  escritorio: string;
  hoje: string;
  caso: Record<string, unknown> | null;
  mensagens: { de: string; texto: string }[];
  notas: string[];
  tarefas_abertas: string[];
}

export const handlers: Record<string, Handler> = {
  "work.pop_on_case_open":
    async ({ job, log }) =>
    async (tx) => {
      const [row] = await tx<{ n: number }[]>`select worker.pop_on_case_open(${job.key}::uuid) as n`;
      log("pop_on_case_open", { made: row?.n ?? 0 });
    },

  "work.pop_apply": async ({ job, sql, log }) => {
    const [row] = await sql<{ t: RunTarget | null }[]>`select worker.pop_run_target(${job.key}::uuid) as t`;
    const target = row?.t;
    if (!target) return;
    const days = target.pop_ok ? runDays(target) : null;
    const failure = !target.pop_ok ? "pop_gone" : days ? null : "days_failed";
    return async (tx) => {
      const [made] = await tx<{ n: number }[]>`
        select worker.pop_run_apply(${job.key}::uuid, ${days ? tx.json(days) : null}::jsonb, ${TASK_RULE_VERSION},
                                    ${failure}) as n`;
      log("pop_applied", { trigger: target.trigger, tasks: made?.n ?? 0, failure });
    };
  },

  // The proposal reads the conversation and the team's notes; what passes the rule (taskProposalOf) is kept for the
  // panel, which a person changes and applies. A run refused (the firm's ceiling, the quota) is said in the panel.
  "work.task_from_conversation": async (ctx) => {
    const id = ctx.job.key;
    const [row] = await ctx.sql<{ t: ProposalTarget | null }[]>`select worker.task_proposal_target(${id}::uuid) as t`;
    const target = row?.t;
    if (!target) return;
    const run = await runForJob(ctx, {
      orgId: target.org_id,
      task: TASK_PROPOSAL_TASK,
      input: {
        escritorio: target.escritorio,
        hoje: target.hoje,
        caso: target.caso,
        mensagens: target.mensagens,
        notas: target.notas,
        tarefas_abertas: target.tarefas_abertas,
      },
      subjectType: "task_proposal",
      subjectId: id,
      requestedBy: null,
    });
    const done = run.kind === "finished" || run.kind === "replayed";
    const output = done && !run.approval && !run.shadow ? run.output : null;
    const proposal = output ? taskProposalOf(output, target.hoje) : null;
    const runId = "runId" in run && run.runId ? run.runId : null;
    const code = proposal ? null : run.kind === "refused" ? `ai_${run.code}` : done ? "nothing_to_do" : "ai_failed";
    return async (tx) => {
      const [saved] = await tx<{ ok: boolean }[]>`
        select worker.task_proposal_done(${id}::uuid, ${proposal ? tx.json(proposal as never) : null}::jsonb, ${code},
                                         ${runId}::uuid) as ok`;
      ctx.log("task_proposal", { written: saved?.ok === true, proposed: proposal !== null, code });
    };
  },
};
