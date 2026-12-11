// The AI layer's handlers (docs/PLANO.md 4.7): the provider's check, the retention of answers, the quota's lines and
// the executor's check the operator asked for.
import { aiProvider, runForJob } from "../../../infra/ai.ts";
import { PermanentError, type Handler } from "../../../infra/worker/types.ts";

const PROVIDERS = new Set(["anthropic", "gemini"]);

export const handlers: Record<string, Handler> = {
  "ai.provider_check": async ({ job, sql, signal, log }) => {
    const name = job.key;
    if (!PROVIDERS.has(name)) throw new PermanentError("provider_unknown");
    const [row] = await sql<{ t: { down: boolean; model: string | null } }[]>`
      select worker.ai_provider_target(${name}) as t`;
    const target = row?.t;
    // Up already (another check answered first), or nothing in force to ask with: the mark comes down with no call.
    if (!target?.down) return;
    const provider = aiProvider(name as "anthropic" | "gemini");
    const answer = !target.model
      ? ({ ok: true } as const)
      : provider
        ? await provider.check(target.model, signal)
        : ({ ok: false, code: "provider_not_configured" } as const);
    return async (tx) => {
      const [state] = await tx<{ s: string }[]>`
        select worker.ai_provider_checked(${name}, ${answer.ok}, ${answer.ok ? null : answer.code}) as s`;
      log("ai_provider", { provider: name, state: state?.s, code: answer.ok ? null : answer.code });
    };
  },

  "ai.output_retention":
    async ({ log }) =>
    async (tx) => {
      const [row] = await tx<{ n: number }[]>`select worker.ai_output_retention() as n`;
      if (row?.n) log("ai_outputs_dropped", { count: row.n });
    },

  "ai.quota_lines":
    async ({ log }) =>
    async (tx) => {
      const [row] = await tx<{ n: number }[]>`select worker.ai_quota_lines() as n`;
      if (row?.n) log("ai_quota_lines_closed", { count: row.n });
    },

  // The whole path in the firm the row names, with a fixed phrase that carries the check's id (so it is never a replay
  // of the last one) and nothing of a client. A refusal or a failure is what came of the check, never a retry.
  "ai.check": async (ctx) => {
    const check = ctx.job.key;
    const [row] = await ctx.sql<{ t: { org_id: string; requested_by: string | null } | null }[]>`
      select worker.ai_check_target(${check}::uuid) as t`;
    const target = row?.t;
    if (!target) return;
    const result = await runForJob(ctx, {
      orgId: target.org_id,
      task: "plataforma.verificacao",
      input: { verificacao: check, pergunta: "Verificação técnica do executor do OneJur." },
      subjectType: "ai_check",
      subjectId: check,
      requestedBy: target.requested_by,
    });
    const ok = result.kind === "finished" || result.kind === "replayed";
    const runId = "runId" in result ? result.runId : null;
    const code = result.kind === "refused" || result.kind === "failed" ? result.code : null;
    return async (tx) => {
      await tx`select worker.ai_check_done(${check}::uuid, ${runId}::uuid, ${ok}, ${code})`;
      ctx.log("ai_check", { outcome: ok ? "done" : "failed", code });
    };
  },
};
