// The guide of a hearing for who goes (parity TB-051): two business days before, the AI (audiencia.preparo) reads what
// the case has and writes the case in a few lines, its strong points, the defences the other side may raise with the
// answers, the questions to the client, the points of attention and the settlement talk; kept and rung on the bell as
// OneJur's work, which may err. A reading that failed leaves the hearing with no guide, said so.
import type { TransactionSql } from "postgres";
import { runForJob } from "../../../infra/ai.ts";
import type { Handler } from "../../../infra/worker/types.ts";

interface BriefTarget {
  org_id: string;
  case_id: string;
  starts_at: string;
  [key: string]: unknown;
}

export const briefHandler: Handler = async (ctx) => {
  const id = ctx.job.key;
  const [row] = await ctx.sql<{ t: BriefTarget | null }[]>`select worker.hearing_brief_target(${id}::uuid) as t`;
  const t = row?.t;
  if (!t) return;
  const { org_id: orgId, case_id: _case, starts_at: _starts, ...input } = t;
  const result = await runForJob(ctx, {
    orgId,
    task: "audiencia.preparo",
    input: { audiencia: id },
    messages: [{ role: "user", content: JSON.stringify(input) }],
    subjectType: "hearing",
    subjectId: id,
    requestedBy: null,
  });
  const done = result.kind === "finished" || result.kind === "replayed";
  const output = done && !result.approval && !result.shadow ? (result.output as Record<string, unknown> | null) : null;
  const runId = "runId" in result && result.runId ? result.runId : null;
  const failure = output ? null : done ? "not_written" : `ai_${result.kind}`;
  return async (tx: TransactionSql) => {
    const [saved] = await tx<{ s: string }[]>`
      select worker.hearing_brief_saved(${id}::uuid, ${output ? tx.json(output as never) : null}::jsonb,
        ${runId}::uuid, ${failure}) as s`;
    ctx.log("hearing_brief", { hearing: id, outcome: saved?.s });
  };
};
