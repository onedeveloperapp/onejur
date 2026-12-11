// The AI layer's handlers (docs/PLANO.md 4.7): the provider's check, the retention of answers and the quota's lines.
import { aiProvider } from "../../../infra/ai.ts";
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
};
