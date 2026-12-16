// The handlers of marketing's work (docs/PLANO.md 4.5, F12): the Funil following a conversation into its card by the
// rule funil-v1 (parity MK-003), and the reading of a card's conversation with the firm's own stages
// (atendimento.funil). The rule decides in code; the database stores what it decided with the rule's version.
import { maskIdentifiers } from "@onejur/rules/modelo-de-documento";
import {
  FUNNEL_RULE_VERSION,
  FUNNEL_TASK,
  funnelFactsOf,
  funnelVerdict,
  readFunnelOutput,
  type FunnelVerdict,
} from "@onejur/rules/funil";
import type { TransactionSql } from "postgres";
import { runForJob } from "../../../infra/ai.ts";
import type { Handler, JobContext } from "../../../infra/worker/types.ts";
import { kinds } from "./kinds.ts";

type Json = Parameters<TransactionSql["json"]>[0];

/** What the follow reads of a conversation (worker.funnel_facts): the facts are null when nothing is followed. */
interface FollowTarget {
  org_id: string;
  due: string | null;
  facts: unknown;
}

/** What a reading reads (worker.funnel_read_target). */
interface ReadTarget {
  org_id: string;
  card_id: string;
  until: string;
  stage: string | null;
  candidates: { id: string; name: string; rule: string }[];
  messages: { who: "pessoa" | "onejur" | "escritorio"; body: string | null; kind: string }[];
}

/** The most of one message's words a reading takes. */
const MESSAGE_MOST = 1_500;

const tries = (kind: string) => kinds.find((k) => k.kind === kind)?.maxAttempts ?? 3;

/** The words of a message as the model may read them: documents, phones and e-mails masked; a file by its kind. */
export function messageForModel(message: ReadTarget["messages"][number]): { quem: string; texto: string } {
  const body = message.body?.trim() ? maskIdentifiers(message.body).slice(0, MESSAGE_MOST) : `[${message.kind}]`;
  return { quem: message.who, texto: body };
}

/** What the model is given: the card's stage, the stages it may go to (e1, e2...), and the last messages. */
export function readingInput(target: ReadTarget): Record<string, unknown> {
  return {
    etapa_atual: target.stage,
    etapas: target.candidates.map((stage, index) => ({ chave: `e${index + 1}`, nome: stage.name, quando: stage.rule })),
    mensagens: target.messages.map(messageForModel),
  };
}

async function follow(ctx: JobContext) {
  const id = ctx.job.key;
  const [row] = await ctx.sql<{ t: FollowTarget | null }[]>`select worker.funnel_facts(${id}::uuid) as t`;
  const target = row?.t;
  if (!target) return;
  const facts = target.facts === null ? null : funnelFactsOf(target.facts);
  if (target.facts !== null && !facts) ctx.log("funnel_facts_invalid", { conversation: id });
  const verdict: FunnelVerdict = facts ? funnelVerdict(facts) : { act: "none", why: "no_stages" };
  return async (tx: TransactionSql) => {
    const [done] = await tx<{ r: { done?: string; read?: boolean } | null }[]>`
      select worker.funnel_apply(${id}::uuid, ${tx.json(verdict as unknown as Json)}::jsonb, ${FUNNEL_RULE_VERSION},
                                 ${target.due}::timestamptz) as r`;
    ctx.log("funnel_follow", { conversation: id, act: verdict.act, done: done?.r?.done, read: done?.r?.read });
  };
}

async function read(ctx: JobContext) {
  const id = ctx.job.key;
  const [row] = await ctx.sql<{ t: ReadTarget | null }[]>`select worker.funnel_read_target(${id}::uuid) as t`;
  const target = row?.t;
  if (!target) return;
  const finish = (stage: string | null, excerpt: string | null) => async (tx: TransactionSql) => {
    const [done] = await tx<{ s: string }[]>`
      select worker.funnel_reading(${id}::uuid, ${stage}::uuid, ${excerpt}, ${target.until}::timestamptz) as s`;
    ctx.log("funnel_read", { card: id, outcome: done?.s });
  };
  const result = await runForJob(ctx, {
    orgId: target.org_id,
    task: FUNNEL_TASK,
    input: readingInput(target),
    subjectType: "funnel_card",
    subjectId: id,
    requestedBy: null,
  });
  if (result.kind === "failed") {
    if (result.retry && ctx.job.attempts < tries(ctx.job.kind)) throw new Error(`funnel_${result.code}`.slice(0, 60));
    return finish(null, null);
  }
  // A refusal, an answer held for a person or only watched moves nothing: OneJur read up to here and waits for more.
  if (result.kind === "refused" || result.approval || result.shadow) return finish(null, null);
  const reading = readFunnelOutput(result.output, target.candidates);
  return finish(reading?.stageId ?? null, reading?.excerpt ?? null);
}

export const handlers: Record<string, Handler> = {
  "mkt.funnel_follow": follow,
  "mkt.funnel_read": read,
};
