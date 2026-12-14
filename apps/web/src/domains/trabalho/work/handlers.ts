// The work of the firm's day (docs/PLANO.md 4.5; F7): the month's summary of OneJur's work, in one statement.
import type { TransactionSql } from "postgres";
import { runForJob } from "../../../infra/ai.ts";
import type { Handler } from "../../../infra/worker/types.ts";

/**
 * The night's summary (parity TR-002): the numbers the system counted go to the model as data, never a text of a client
 * or a publication; its paragraphs are kept as written, at most four. A run refused (the firm's ceiling, the quota)
 * says why on the Hoje.
 */
const nightSummary: Handler = async (ctx) => {
  const id = ctx.job.key;
  const [row] = await ctx.sql<{ t: { org_id: string; numbers: Record<string, unknown> } | null }[]>`
    select worker.night_summary_target(${id}::uuid) as t`;
  const target = row?.t;
  if (!target) return;
  const result = await runForJob(ctx, {
    orgId: target.org_id,
    task: "inicio.resumo_noite",
    input: { resumo: id },
    messages: [{ role: "user", content: JSON.stringify(target.numbers) }],
    subjectType: "night_summary",
    subjectId: id,
    requestedBy: null,
  });
  const done = result.kind === "finished" || result.kind === "replayed";
  const output = done && !result.approval && !result.shadow ? (result.output as { paragrafos?: unknown } | null) : null;
  const paragraphs = Array.isArray(output?.paragrafos) ? output.paragrafos.filter((p) => typeof p === "string") : null;
  const runId = "runId" in result && result.runId ? result.runId : null;
  const failure = paragraphs?.length
    ? null
    : result.kind === "refused"
      ? `ai_${result.code}`.slice(0, 40).replace(/[^a-z_]/gu, "_")
      : done
        ? "not_written"
        : `ai_${result.kind}`;
  return async (tx: TransactionSql) => {
    const [saved] = await tx<{ s: string }[]>`
      select worker.night_summary_saved(${id}::uuid, ${tx.json(target.numbers as never)}::jsonb,
        ${paragraphs ? tx.json(paragraphs as never) : null}::jsonb, ${runId}::uuid, ${failure}) as s`;
    ctx.log("night_summary", { summary: id, outcome: saved?.s, failure });
  };
};

export const handlers: Record<string, Handler> = {
  "work.night_summary": nightSummary,
  "ops.work_rollup":
    async ({ log }) =>
    async (tx) => {
      const [row] = await tx<{ lines: number }[]>`select worker.work_rollup() as lines`;
      if (row) log("work_rolled_up", { lines: row.lines });
    },
};
