// The suggested answer (parity AT-037): "Sugerir" in a conversation, written by the firm's AI from the conversation
// and the team's notes, checked by the rules on advertising; the person reads it, changes it and sends it. Nothing
// goes out by itself: only the suggestion's own row is written.
import { checkMessage } from "@onejur/rules/publicity";
import { runForJob } from "../../../infra/ai.ts";
import type { Handler } from "../../../infra/worker/types.ts";

export const SUGGEST_TASK = "atendimento.sugestao";

interface SuggestTarget {
  org_id: string;
  escritorio: string;
  primeiro_nome: string;
  caso: { numero: number; etapa: string; problema: string | null } | null;
  mensagens: { de: "cliente" | "escritorio" | "onejur"; texto: string }[];
  notas: string[];
}

export const suggest: Handler = async (ctx) => {
  const id = ctx.job.key;
  const [row] = await ctx.sql<{ t: SuggestTarget | null }[]>`select worker.suggest_target(${id}::uuid) as t`;
  const target = row?.t;
  if (!target) return;
  const run = await runForJob(ctx, {
    orgId: target.org_id,
    task: SUGGEST_TASK,
    input: {
      escritorio: target.escritorio,
      primeiro_nome: target.primeiro_nome || null,
      caso: target.caso,
      mensagens: target.mensagens,
      notas: target.notas,
    },
    subjectType: "suggestion",
    subjectId: id,
    requestedBy: null,
  });
  const ok = run.kind === "finished" || run.kind === "replayed";
  const body = ok && typeof run.output.resposta === "string" ? run.output.resposta.trim() : "";
  const flagged = body ? checkMessage(body).length > 0 : false;
  const code = ok ? (body ? null : "empty") : "ai_failed";
  return async (tx) => {
    const [done] = await tx<{ ok: boolean }[]>`
      select worker.suggest_done(${id}::uuid, ${body || null}, ${flagged}, ${code}) as ok`;
    ctx.log("suggest", { written: done?.ok === true, flagged, failed: code !== null });
  };
};
