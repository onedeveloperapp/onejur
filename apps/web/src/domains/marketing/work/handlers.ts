// The handlers of marketing's work (docs/PLANO.md 4.5, F12): the Funil following a conversation into its card by the
// rule funil-v1 (parity MK-003), the reading of a card's conversation with the firm's own stages (atendimento.funil),
// and the Remarketing by the rule remarketing-v1 (parity MK-015, MK-016): a card looked at again, lost for a silence,
// and a message written and sent; and the Conteúdo by the rule conteudo-v1 (parity MK-040 to MK-044): the firm's weeks
// planned, an area's questions read, a pauta written, checked by the OAB's rule, measured against the art, and taken
// to the lawyer on its day; and the firm's site (site-work.ts, parity MK-055 to MK-061). The rule decides in code; the
// database stores what it decided with the rule's version.
import {
  CONTENT_PAUTA_TASK,
  CONTENT_READING_TASK,
  CONTENT_RULE,
  CONTENT_TOPICS_TASK,
  checkPauta,
  type ContentNetwork,
  type ContentPauta,
  type ContentSlide,
  pautaOf,
  planWeek,
  readingPointsOf,
  recordedPauta,
  themesOf,
} from "@onejur/rules/conteudo";
import { maskIdentifiers } from "@onejur/rules/modelo-de-documento";
import {
  fallbackMessage,
  firstNameOf,
  losesNow,
  owesNow,
  readRemarketingOutput,
  REMARKETING_RULE_VERSION,
  REMARKETING_TASK,
  remarketingReadOf,
  remarketingState,
  remarketingTextOf,
  type RemarketingRead,
  type RemarketingState,
} from "@onejur/rules/remarketing";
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
import type { Measure } from "../views/art-layout.ts";
import { t } from "../views/words.ts";
import { artDrawJob } from "./art-draw.ts";
import { artWidths } from "./art-widths.ts";
import { artOverLines, fitFrame, fitLines, slidesOver } from "./content-fit.ts";
import {
  correctExtra,
  firstExtra,
  nothingToRead,
  PAUTA_MODES,
  type PautaMode,
  pautaRequest,
  readingRequest,
  shortenExtra,
  slidesNow,
  topicsRequest,
  type TopicsTarget,
  type WriteTarget as PieceTarget,
} from "./conteudo.ts";
import {
  COST_CHANNEL_TASK,
  costChannelInput,
  costChannelMessage,
  costChannelOf,
  type CostChannel,
  type CostTarget,
} from "./custos.ts";
import { kinds } from "./kinds.ts";
import { radarRead } from "./radar-read.ts";
import { siteHandlers } from "./site-work.ts";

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

// ---------- The Remarketing ----------

/** What OneJur reads to write a message of remarketing (worker.followup_write_target). */
interface WriteTarget {
  org_id: string;
  firm: string | null;
  attendant: string | null;
  profile: unknown;
  stage: string | null;
  name: string | null;
  messages: ReadTarget["messages"];
}

/** What the rule reads of a card, resolved; null when the card is gone or its facts do not hold together. */
async function remarketingRead(sql: JobContext["sql"] | TransactionSql, id: string): Promise<RemarketingRead | null> {
  const [row] = await sql<{ f: unknown }[]>`select worker.followup_facts(${id}::uuid) as f`;
  return row?.f ? remarketingReadOf(row.f) : null;
}

/** Stores what the rule says of the card, the instant it was due as the worker read it. */
async function store(tx: TransactionSql, id: string, state: RemarketingState, due: string | null): Promise<string> {
  const [row] = await tx<{ s: string }[]>`
    select worker.followup_store(${id}::uuid, ${tx.json(state as unknown as Json)}::jsonb, ${REMARKETING_RULE_VERSION},
                                 ${due}::timestamptz) as s`;
  return row?.s ?? "gone";
}

/** Who writes, as the person reads it: the attendant by name, of the firm, or the firm's virtual assistant. */
export function remarketingWho(firm: string, attendant: string | null): string {
  const name = (attendant ?? "").trim();
  return name ? t("remarketing.who_named", { name, firm }) : t("remarketing.who", { firm });
}

/** What the task is given: who writes, the firm, its profile, the stage, which message this is, and the last messages. */
export function remarketingInput(target: WriteTarget, step: number, total: number): Record<string, unknown> {
  const first = firstNameOf(target.name);
  const profile = target.profile && typeof target.profile === "object" ? target.profile : null;
  return {
    escritorio: target.firm ?? "",
    atendente: remarketingWho(target.firm ?? "", target.attendant),
    ...(profile ? { perfil: profile } : {}),
    etapa: target.stage ?? "",
    retomada: step,
    total,
    ultima: step >= total,
    ...(first ? { primeiro_nome: first } : {}),
    mensagens: target.messages.map(messageForModel),
  };
}

/**
 * The card looked at again in one transaction, held while it is: lost when the rule says the while after the last
 * message passed, and its state stored with the instant it changes by itself.
 */
function settleCard(ctx: JobContext, id: string) {
  return async (tx: TransactionSql) => {
    const [held] = await tx<{ h: boolean }[]>`select worker.followup_hold(${id}::uuid) as h`;
    if (!held?.h) return;
    let read = await remarketingRead(tx, id);
    if (!read) {
      ctx.log("followup_facts_invalid", { card: id });
      return;
    }
    let state = remarketingState(read.facts);
    if (losesNow(state, read.facts.now)) {
      const [lost] = await tx<{ r: string }[]>`
        select worker.followup_lose(${id}::uuid, ${state.reason}, ${state.step}) as r`;
      ctx.log("followup_lost", { card: id, done: lost?.r });
      read = (await remarketingRead(tx, id)) ?? read;
      state = remarketingState(read.facts);
    }
    const stored = await store(tx, id, state, read.due);
    ctx.log("followup_settled", { card: id, state: stored });
  };
}

async function settle(ctx: JobContext) {
  return settleCard(ctx, ctx.job.key);
}

/**
 * The words of a message: what the task wrote from the conversation, checked before it goes; OneJur's own when the
 * task's may not go (refused, only watched, held for a person, or failed for good).
 */
async function wordsOf(
  ctx: JobContext,
  id: string,
  read: RemarketingRead,
  step: number,
  total: number,
): Promise<{ body: string; by: "ai" | "onejur" }> {
  const [row] = await ctx.sql<{ t: WriteTarget | null }[]>`select worker.followup_write_target(${id}::uuid) as t`;
  const target = row?.t ?? null;
  const own = {
    body: fallbackMessage({ step, total, name: target?.name ?? null, missing: null }),
    by: "onejur" as const,
  };
  if (!target || target.messages.length === 0) return own;
  const result = await runForJob(ctx, {
    orgId: read.orgId,
    task: REMARKETING_TASK,
    input: remarketingInput(target, step, total),
    subjectType: "funnel_card",
    subjectId: id,
    requestedBy: null,
  });
  if (result.kind === "failed") {
    if (result.retry && ctx.job.attempts < tries(ctx.job.kind)) throw new Error(`followup_${result.code}`.slice(0, 60));
    return own;
  }
  if (result.kind === "refused" || result.approval || result.shadow) return own;
  const body = remarketingTextOf(readRemarketingOutput(result.output), step >= total);
  return body ? { body, by: "ai" } : own;
}

async function send(ctx: JobContext) {
  const id = ctx.job.key;
  const read = await remarketingRead(ctx.sql, id);
  const before = read ? remarketingState(read.facts) : null;
  // Nothing owed now (the person answered, a person took it, its moment moved): the card is only looked at again.
  if (!read || !before || !owesNow(before, read.facts.now)) return settleCard(ctx, id);
  const step = before.step + 1;
  const words = await wordsOf(ctx, id, read, step, before.total);
  return async (tx: TransactionSql) => {
    const [held] = await tx<{ h: boolean }[]>`select worker.followup_hold(${id}::uuid) as h`;
    if (!held?.h) return;
    const fresh = await remarketingRead(tx, id);
    if (!fresh) return;
    const now = remarketingState(fresh.facts);
    // Only the message the words were written for, of the same silence: anything else waits for the next look.
    if (owesNow(now, fresh.facts.now) && now.step + 1 === step && now.silenceFrom === before.silenceFrom) {
      const [sent] = await tx<{ r: string }[]>`
        select worker.followup_send(${id}::uuid, ${step}, ${now.total}, ${now.silenceFrom}::timestamptz, ${words.body},
                                    ${words.by}, ${REMARKETING_RULE_VERSION}) as r`;
      ctx.log("followup_sent", { card: id, step, total: now.total, by: words.by, done: sent?.r });
      // The database refused what the rule owed: a disagreement to see, never a message written again at once.
      if (sent?.r !== "sent") throw new Error(`followup_${sent?.r ?? "refused"}`.slice(0, 60));
    }
    const after = (await remarketingRead(tx, id)) ?? fresh;
    await store(tx, id, remarketingState(after.facts), after.due);
  };
}

/**
 * The channel of one cost of marketing proposed (parity MK-037): by the firm's history or the vendors' list when
 * either gives one, else by the AI; a reading that gave nothing is one of three tries, and with the AI not available
 * now the cost waits a day, no try spent. The database keeps it in the job's last transaction.
 */
async function costChannel(ctx: JobContext) {
  const key = ctx.job.key;
  const [row] = await ctx.sql<{ t: CostTarget | null }[]>`select worker.cost_channel_target(${key}) as t`;
  const target = row?.t;
  if (!target) return;
  let channel: CostChannel | null = null;
  let by: "history" | "vendor" | "ai" | null = null;
  let reason: string | null = null;
  let held = false;
  if (target.rule) {
    channel = target.rule.channel;
    by = target.rule.by;
    reason = target.rule.reason ?? null;
  } else {
    const input = costChannelInput(target);
    const result = await runForJob(ctx, {
      orgId: target.org_id,
      task: COST_CHANNEL_TASK,
      input,
      messages: [{ role: "user", content: costChannelMessage(input) }],
      subjectType: "marketing_cost",
      subjectId: key,
      requestedBy: null,
    });
    if (result.kind === "failed") {
      if (result.retry && ctx.job.attempts < tries(ctx.job.kind)) throw new Error(`cost_${result.code}`.slice(0, 60));
    } else if (result.kind === "refused") {
      held = true;
    } else if (!result.approval && !result.shadow) {
      const read = costChannelOf(result.output);
      if (read) {
        channel = read.channel;
        by = "ai";
        reason = read.reason;
      }
    }
  }
  return async (tx: TransactionSql) => {
    const [done] = await tx<{ r: string }[]>`
      select worker.cost_channel_proposed(${key}, ${channel}, ${by}, ${reason}, ${held}) as r`;
    ctx.log("cost_channel_proposed", { cost: key, by, outcome: done?.r });
  };
}

// ---------- The Conteúdo ----------

/** What the rule reads to plan a firm's weeks (worker.content_plan_target). */
interface PlanTarget {
  org_id: string;
  today: string;
  per_week: number;
  networks: ContentNetwork[];
  taken: string[];
  ideas: { id: string }[];
}

/**
 * The firm's weeks planned in the job's last transaction (parity MK-040, MK-041): the week's readings of its areas
 * opened, then the rule conteudo-v1 fills the free days of the next two weeks with the ideas most asked.
 */
async function contentPlan(ctx: JobContext) {
  const firm = ctx.job.key;
  return async (tx: TransactionSql) => {
    const [opened] = await tx<{ n: number }[]>`select worker.content_readings_open(${firm}::uuid) as n`;
    const [row] = await tx<{ t: PlanTarget | null }[]>`select worker.content_plan_target(${firm}::uuid) as t`;
    const target = row?.t;
    if (!target) return;
    const slots = planWeek({
      today: target.today,
      perWeek: target.per_week,
      networks: target.networks,
      taken: target.taken,
      ideas: target.ideas,
    });
    const [planned] = await tx<{ n: number }[]>`
      select worker.content_planned(${firm}::uuid, ${tx.json(slots as unknown as Json)}::jsonb, ${CONTENT_RULE}) as n`;
    ctx.log("content_plan", { firm, opened: opened?.n, planned: planned?.n });
  };
}

/**
 * The week's reading of an area (parity MK-040; conteudo.temas): with nothing to read, recorded with no AI; else the
 * subjects the AI found, kept within the copy rules. The AI not available to the firm now waits a day; an answer that
 * never came is one of three tries, the last said on the board.
 */
async function topicsRead(ctx: JobContext) {
  const id = ctx.job.key;
  const [row] = await ctx.sql<{ t: TopicsTarget | null }[]>`select worker.topics_target(${id}::uuid) as t`;
  const target = row?.t;
  if (!target) return;
  const finish =
    (outcome: "read" | "empty" | "held" | "failed", output: Record<string, unknown> | null) =>
    async (tx: TransactionSql) => {
      const json = output === null ? null : tx.json(output as Json);
      const [done] = await tx<{ r: string }[]>`select worker.topics_read(${id}::uuid, ${json}::jsonb, ${outcome}) as r`;
      ctx.log("topics_read", { reading: id, outcome: done?.r });
    };
  if (nothingToRead(target)) return finish("empty", { conversas: target.conversations, mensagens: 0 });
  const request = topicsRequest(target);
  const result = await runForJob(ctx, {
    orgId: target.org_id,
    task: CONTENT_TOPICS_TASK,
    input: { ...request.input, tentativa: ctx.job.attempts },
    messages: [{ role: "user", content: request.content }],
    subjectType: "asked_topics",
    subjectId: id,
    requestedBy: null,
  });
  if (result.kind === "refused" || (result.kind !== "failed" && (result.approval || result.shadow))) {
    return finish("held", null);
  }
  const themes = result.kind === "failed" ? null : themesOf(result.output);
  if (!themes) {
    if (ctx.job.attempts < tries(ctx.job.kind)) throw new Error("topics_not_read");
    return finish("failed", null);
  }
  return finish("read", { temas: themes, conversas: target.conversations, mensagens: request.input.mensagens });
}

/** The art's letter measured on OneJur's server, read once the first piece is measured. */
let measure: Measure | null = null;
const artMeasure = (): Measure => (measure ??= artWidths());

/**
 * A piece's pauta (parity MK-042 to MK-044; conteudo.pauta, conteudo.leitura_oab), for what it owes: written,
 * rewritten as a person asked, or shortened; then what the OAB's rule finds is rewritten (twice at most, each swap kept
 * for the lawyer), what the art would not fit is shortened (twice at most, kept only when the rule finds nothing in
 * it), and the AI reads it as a lawyer would, only pointing. A piece a person asked for in a format takes only a pauta
 * in it (MK-082). Kept for the work it was asked, in the job's last transaction; a pauta never written is one of three
 * tries, the last said on the board and asked again in six hours.
 */
async function contentWrite(ctx: JobContext) {
  const id = ctx.job.key;
  const [row] = await ctx.sql<{ t: PieceTarget | null }[]>`select worker.content_write_target(${id}::uuid) as t`;
  const target = row?.t;
  if (!target) return;
  const finish = (output: Record<string, unknown> | null) => async (tx: TransactionSql) => {
    const json = output === null ? null : tx.json(output as Json);
    const [done] = await tx<{ r: string }[]>`
      select worker.content_written(${id}::uuid, ${target.work_at}::timestamptz, ${json}::jsonb) as r`;
    ctx.log("content_written", { piece: id, work: target.work, outcome: done?.r });
  };
  const lastTry = ctx.job.attempts >= tries(ctx.job.kind);
  const ask = async (mode: PautaMode, extra: string[], step: string): Promise<ContentPauta | null> => {
    const request = pautaRequest(target, mode, extra, `${ctx.job.attempts}:${step}`);
    const result = await runForJob(ctx, {
      orgId: target.org_id,
      task: CONTENT_PAUTA_TASK,
      input: request.input,
      messages: [{ role: "user", content: request.content }],
      subjectType: "content_piece",
      subjectId: id,
      requestedBy: null,
    });
    if (result.kind === "failed") {
      if (result.retry && !lastTry) throw new Error(`content_${result.code}`.slice(0, 60));
      return null;
    }
    if (result.kind === "refused" || result.approval || result.shadow) return null;
    return pautaOf(result.output, target.network, target.format_asked);
  };
  /** What of these slides the art would not fit, measured with its own layout and letter. */
  const missesOf = (format: string | null, slides: ContentSlide[]) => {
    const frame = target.firm ? fitFrame(format, target.network, target.firm, target.has_logo) : null;
    return frame ? slidesOver(slides, frame, artMeasure()) : [];
  };

  const measured =
    target.work === "shorten" ? artOverLines(target.shorten, missesOf(target.format, slidesNow(target))) : [];
  let pauta = await ask(PAUTA_MODES[target.work], firstExtra(target, measured), "1");
  if (!pauta) {
    if (!lastTry) throw new Error("content_not_written");
    return finish(null);
  }

  const swapped: { de: string; para: string }[] = [];
  for (let round = 1; round <= 2; round += 1) {
    const findings = checkPauta(pauta);
    if (findings.length === 0) break;
    const fixed = await ask(PAUTA_MODES.correct, correctExtra(findings, pauta), `corrigir:${round}`);
    if (!fixed) break;
    swapped.push(...fixed.trocas);
    pauta = fixed;
  }

  for (let round = 1; round <= 2; round += 1) {
    const misses = missesOf(pauta.formato, pauta.slides);
    if (misses.length === 0) break;
    const shorter = await ask(PAUTA_MODES.shorten, shortenExtra(fitLines(misses), pauta), `caber:${round}`);
    if (!shorter || checkPauta(shorter).length > 0) break;
    pauta = shorter;
  }

  const reading = readingRequest(target, pauta);
  const read = await runForJob(ctx, {
    orgId: target.org_id,
    task: CONTENT_READING_TASK,
    input: reading.input,
    messages: [{ role: "user", content: reading.content }],
    subjectType: "content_piece",
    subjectId: id,
    requestedBy: null,
  });
  const points =
    read.kind === "failed" || read.kind === "refused" || read.approval || read.shadow
      ? null
      : readingPointsOf(read.output);
  return finish(recordedPauta(pauta, swapped, points));
}

/** A written piece's day is five days away: OneJur asks its art (parity MK-041). */
async function artAsk(ctx: JobContext) {
  const id = ctx.job.key;
  return async (tx: TransactionSql) => {
    const [done] = await tx<{ s: string | null }[]>`select worker.content_advance(${id}::uuid) as s`;
    ctx.log("content_advanced", { piece: id, status: done?.s });
  };
}

export const handlers: Record<string, Handler> = {
  "mkt.funnel_follow": follow,
  "mkt.funnel_read": read,
  "mkt.followup_settle": settle,
  "mkt.followup_send": send,
  "mkt.cost_channel_propose": costChannel,
  "mkt.content_plan": contentPlan,
  "mkt.topics_read": topicsRead,
  "mkt.content_write": contentWrite,
  "mkt.content_rewrite": contentWrite,
  "mkt.art_ask": artAsk,
  "mkt.art_draw": (ctx) => artDrawJob(ctx, tries("mkt.art_draw")),
  "mkt.art_timeout": async (ctx) => async (tx) => {
    const [done] = await tx<{ r: string }[]>`select worker.art_timeout(${ctx.job.key}::uuid) as r`;
    ctx.log("art_timeout", { art: ctx.job.key, outcome: done?.r });
  },
  "ref.radar_read": radarRead,
  ...siteHandlers,
};
