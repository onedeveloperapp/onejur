// OneJur's one reading of a publication (parity TB-024 to TB-027): the AI's answers to the platform's four tasks
// (publicacao.triagem, publicacao.prazo, publicacao.audiencia, publicacao.acao: the readings in force adapted to one
// work until the evaluation of F9, docs/PLANO.md 4.5, line 76), the deadline and the hearing taken only where the rule
// (@onejur/rules/publicacao) shows the text says them without doubt, and the whole kept at once. Nothing of the court's
// text reaches a log: ids, categories and codes only.
import { acceptDeadline, acceptHearing } from "@onejur/rules/publicacao";
import type { TransactionSql } from "postgres";
import { runForJob } from "../../../infra/ai.ts";
import type { Handler, JobContext } from "../../../infra/worker/types.ts";

interface ReadTarget {
  org_id: string;
  court: string;
  kind: string;
  document_type: string | null;
  class_name: string | null;
  body: string;
  category: string | null;
  has_lawsuit: boolean;
  available_on: string;
  /** What already passed of a lawsuit's history (D31): entered resolved, so no deadline nor hearing is read of it. */
  settled?: boolean;
  acts: { code: string; name: string; days: number | null }[];
}

type Answer = Record<string, unknown>;

/** Now on the courts' clock in Brasília, as "YYYY-MM-DDTHH:MM": a hearing at or before it is past. */
export function brasiliaNow(at: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

/** What every task reads: the DJEN's own words about the publication, and its text as published. */
export function publicationBriefing(t: ReadTarget, extra: string[] = []): string {
  return [
    `Tipo da comunicação: ${t.kind}`,
    `Tipo do documento: ${t.document_type ?? "não informado"}`,
    `Tribunal: ${t.court}`,
    `Classe do processo: ${t.class_name ?? "não informada"}`,
    ...extra,
    "",
    "Texto publicado:",
    t.body,
  ].join("\n");
}

async function ask(ctx: JobContext, t: ReadTarget, id: string, task: string, content: string, runs: string[]) {
  const result = await runForJob(ctx, {
    orgId: t.org_id,
    task,
    input: { publicacao: id, tarefa: task },
    messages: [{ role: "user", content }],
    subjectType: "publication",
    subjectId: id,
    requestedBy: null,
  });
  if (result.kind !== "finished" && result.kind !== "replayed") {
    if (ctx.job.attempts < 3) throw new Error(`publication_${result.code}`);
    return null;
  }
  if ("runId" in result && result.runId) runs.push(result.runId);
  if (result.approval || result.shadow) return null;
  return (result.output ?? null) as Answer | null;
}

export const readHandler: Handler = async (ctx) => {
  const id = ctx.job.key;
  const [row] = await ctx.sql<{ t: ReadTarget | null }[]>`select worker.publication_read_target(${id}::uuid) as t`;
  const t = row?.t;
  if (!t) return;
  const runs: string[] = [];
  const reading: Record<string, unknown> = { runs };
  let category = t.category;
  if (!category) {
    const triage = await ask(ctx, t, id, "publicacao.triagem", publicationBriefing(t), runs);
    reading.triage = triage;
    if (!triage) reading.failure = "triage_failed";
    else if (triage.certeza === "alta" && typeof triage.categoria === "string") category = triage.categoria;
  }
  if (category === "prazo" && !t.settled) {
    const acts = t.acts.map((act) => `${act.code}: ${act.name}${act.days ? ` (${act.days} dias)` : ""}`);
    const answer = await ask(
      ctx,
      t,
      id,
      "publicacao.prazo",
      publicationBriefing(t, ["", "Atos para os quais um prazo costuma ser marcado:", ...acts]),
      runs,
    );
    if (answer) {
      const accepted = acceptDeadline(
        answer,
        t.body,
        t.acts.map((act) => ({ code: act.code, name: act.name, days: act.days ?? 0 })),
      );
      reading.deadline = {
        answer,
        accepted: accepted.ok
          ? { days: accepted.days, counting: accepted.counting, act: accepted.act, quote: accepted.quote }
          : null,
        code: accepted.ok ? null : accepted.code,
      };
    } else reading.deadline = { answer: null, accepted: null, code: "not_read" };
  }
  if (category === "audiencia" && !t.settled) {
    const answer = await ask(ctx, t, id, "publicacao.audiencia", publicationBriefing(t), runs);
    if (answer) {
      const accepted = acceptHearing(answer, t.body, brasiliaNow());
      reading.hearing = { answer, accepted: accepted.ok ? accepted : null, code: accepted.ok ? null : accepted.code };
    } else reading.hearing = { answer: null, accepted: null, code: "not_read" };
  }
  if (category && t.has_lawsuit) {
    reading.action = await ask(
      ctx,
      t,
      id,
      "publicacao.acao",
      publicationBriefing(t, [`Categoria da triagem: ${category}`]),
      runs,
    );
  }
  return async (tx: TransactionSql) => {
    const [saved] = await tx<{ s: string }[]>`
      select worker.publication_read_save(${id}::uuid, ${tx.json(reading as never)}::jsonb) as s`;
    ctx.log("publication_read", { publication: id, outcome: saved?.s, category, runs: runs.length });
  };
};
