// What a court's screen asks (parity TB-090, TB-099): read by the AI (protocolo.tela), from the screen's structure and
// the facts' names alone, for a firm on the real vendors, in production and outside it alike (the user, 2026-12-16);
// by the stand-in court's own planner for a firm on its simulators, whose every screen is the stand-in's. The robot's
// own code types the values. For OneJur's browser and the lawyer's extension alike.
import { runForJob } from "../../../infra/ai.ts";
import { firmSimulated } from "../../../infra/stand-in.ts";
import type { Handler, JobContext } from "../../../infra/worker/types.ts";
import { filingFactsOf, type ToSend } from "../robot/facts.ts";
import type { DoneAction, PathStep } from "../robot/plan.ts";
import { readPlan, screenForAi, type ScreenPlan } from "../robot/plan.ts";
import type { MappedScreen } from "../robot/capture.ts";
import type { PlanInput } from "../robot/runner.ts";
import { standInPlan } from "../robot/stand-in-court.ts";

export async function planOf(
  ctx: JobContext,
  orgId: string,
  filing: string,
  input: PlanInput,
): Promise<ScreenPlan | null> {
  if (await firmSimulated(ctx.sql, orgId)) return standInPlan(input);
  const result = await runForJob(ctx, {
    orgId,
    task: "protocolo.tela",
    input: { envio: filing, sistema: input.sistema },
    messages: [{ role: "user", content: JSON.stringify({ ...input, tela: screenForAi(input.tela) }) }],
    subjectType: "submission",
    subjectId: filing,
    requestedBy: null,
  });
  if (result.kind !== "finished" && result.kind !== "replayed") return null;
  return readPlan(result.output);
}

interface PlanTarget {
  org_id: string;
  submission: string;
  screen: MappedScreen[];
  done: DoneAction[];
  path: PathStep[];
  learning: boolean;
  system: string;
  to_send: ToSend;
}

/** A screen the lawyer's extension asked OneJur to read: answered for the extension's call to take. */
export const screenPlanHandler: Handler = async (ctx) => {
  const id = ctx.job.key;
  const [row] = await ctx.sql<{ t: PlanTarget | null }[]>`select worker.screen_plan_target(${id}::uuid) as t`;
  const t = row?.t;
  if (!t) return;
  const facts = filingFactsOf(t.to_send, null, {
    freeJustice: null,
    injunction: null,
    today: new Date().toISOString().slice(0, 10),
  });
  const plan = await planOf(ctx, t.org_id, t.submission, {
    sistema: t.system,
    aprendendo: t.learning,
    fatos: facts.fatos,
    partes: facts.partes,
    arquivos: facts.arquivos,
    tela: t.screen,
    feito: t.done,
    percurso: t.path,
  });
  return async (tx) => {
    await tx`select worker.screen_plan_saved(${id}::uuid, ${plan ? tx.json(plan as never) : null}::jsonb,
      ${plan ? null : "no_plan"})`;
    ctx.log("screen_planned", { plan: id, answered: plan !== null, actions: plan?.acoes.length ?? 0 });
  };
};
