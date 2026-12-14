// The class and the subject of a lawsuit of an area (parity TB-019): OneJur proposes them by the CNJ's tables
// (protocolo.classe) from the area, the type of case, the justice and the kind; a lawyer confirms them, and the next
// lawsuit of the kind takes them with no question.
import type { TransactionSql } from "postgres";
import { runForJob } from "../../../infra/ai.ts";
import type { Handler } from "../../../infra/worker/types.ts";

export const classHandler: Handler = async (ctx) => {
  const id = ctx.job.key;
  const [row] = await ctx.sql<{ t: { org_id: string; [key: string]: unknown } | null }[]>`
    select worker.class_target(${id}::uuid) as t`;
  const t = row?.t;
  if (!t) return;
  const { org_id: orgId, ...input } = t;
  const result = await runForJob(ctx, {
    orgId,
    task: "protocolo.classe",
    input: { processo: id },
    messages: [{ role: "user", content: JSON.stringify(input) }],
    subjectType: "lawsuit",
    subjectId: id,
    requestedBy: null,
  });
  const done = result.kind === "finished" || result.kind === "replayed";
  const output =
    done && !result.approval && !result.shadow ? (result.output as { classe?: string; assunto?: string }) : null;
  if (!output?.classe || !output.assunto) return;
  return async (tx: TransactionSql) => {
    const [saved] = await tx<{ s: string }[]>`
      select worker.class_saved(${id}::uuid, ${output.classe ?? null}, ${output.assunto ?? null}) as s`;
    ctx.log("class_proposed", { lawsuit: id, outcome: saved?.s });
  };
};
