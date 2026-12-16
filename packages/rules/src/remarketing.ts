/**
 * The Remarketing (docs/PLANO.md F12; parity MK-014 to MK-018; the owner's canvas "Retomadas, antes e depois" agreed on
 * 2026-12-05, named Remarketing on 2026-12-16; ONE's 0356 `followup_state` and lib/funnel/followups.ts, carried as the
 * rule `remarketing-v1`). When a person stops answering, OneJur writes again by the stage their card stands at in the
 * Funil: up to three messages, each after a while with no answer since the firm's last message, and, with no answer to
 * the last, the card lost with the stage's reason after a while, or kept. OneJur's own stages start on by the
 * platform's proposal; the firm's own start off; "Com uma pessoa" has none, since OneJur never writes where a person of
 * the firm holds the conversation. Within the 24 hours of WhatsApp a message goes as text; past them only by the firm's
 * approved template, and with none the remarketing ends at the 24 hours. Only within the notices' hours.
 *
 * Pure: the state is recomputed from the conversation and the marks of each silence, never kept as a count; the worker
 * stores what this rule says on the card (its state, its step and its next instant) and wakes at that instant. A card
 * stored as `lost` is the rule's word that it comes back when the person writes again, unless another card of its area
 * opened: the database brings it back on that message, before OneJur's turn reads it.
 */

import { checkMessage } from "@onejur/rules/publicity";
import { cleanReply } from "@onejur/rules/reply";

export const REMARKETING_RULE_VERSION = "remarketing-v1";

/** The AI's task that writes a message of remarketing from the conversation. */
export const REMARKETING_TASK = "atendimento.retomada";

/** At most three messages a stage, each after an hour to 30 days; the loss after an hour to 90 days. */
export const REMARKETING_MOST = 3;
export const STEP_MINUTES = { min: 60, max: 43_200 } as const;
export const LOSE_MINUTES = { min: 60, max: 129_600 } as const;

/** What the platform proposes for OneJur's own stages, in minutes. */
export interface RemarketingProposal {
  steps: readonly number[];
  loseAfter: number | null;
  loseReason: string | null;
}

/** The platform's proposal for OneJur's stages: two messages, in 3 h and 20 h, and Perdido 72 h after the last. */
export const PROPOSAL: RemarketingProposal = { steps: [180, 1200], loseAfter: 4320, loseReason: "Sem resposta" };

/**
 * The proposal as the platform's settings write it (ref.settings remarketing: `hours`, `lose_hours`, `lose_reason`), in
 * minutes; the rule's own when the settings say nothing that holds.
 */
export function proposalOf(raw: unknown): RemarketingProposal {
  if (!raw || typeof raw !== "object") return PROPOSAL;
  const r = raw as Record<string, unknown>;
  const hours = Array.isArray(r.hours) ? r.hours : null;
  const steps = hours?.map((hour) => (Number.isInteger(hour) ? (hour as number) * 60 : Number.NaN)) ?? [];
  const loseHours = r.lose_hours;
  const loseAfter = loseHours === null ? null : Number.isInteger(loseHours) ? (loseHours as number) * 60 : Number.NaN;
  const reason = typeof r.lose_reason === "string" && r.lose_reason.trim() ? r.lose_reason.trim() : PROPOSAL.loseReason;
  const proposal = { steps, loseAfter, loseReason: loseAfter === null ? null : reason };
  return ruleProblem({ enabled: true, ...proposal, steps: [...steps] }, reason ? [reason] : []) === null
    ? proposal
    : PROPOSAL;
}

/** The stage where a person of the firm holds the conversation: OneJur never writes there. */
export const TEAM_STAGE_KEY = "com_pessoa";

/** Brazil's legal time, which the notices' hours are read in. */
export const TIME_ZONE = "America/Sao_Paulo";

export type RemarketingStateName =
  /** The stage has none. */
  | "off"
  /** A person of the firm holds the conversation, or it closed. */
  | "team"
  /** A person of the firm stopped them for this silence. */
  | "stopped"
  /** The person wrote last, or never wrote since the card opened. */
  | "not_silent"
  /** The person answered SAIR. */
  | "opted_out"
  /** OneJur waits for the person to choose a meeting's time, or a meeting that stops the rest waits for the lawyer. */
  | "meeting"
  /** OneJur's replies wait for a person's approval: none goes on its own. */
  | "approval"
  /** The number is not active. */
  | "number"
  /** The next goes at `nextAt` (`byTemplate` past the 24 hours). */
  | "waiting"
  /** None is left (or none can go past the 24 hours): lost at `loseAt`. */
  | "ending"
  /** None is left and the stage keeps the card. */
  | "done"
  /** A person took back the loss of this silence. */
  | "kept"
  /** OneJur ended the card for this silence. */
  | "lost"
  /** The card ended otherwise. */
  | "ended";

/** A stage's rule: on or off, the minutes before each message, and what follows the last. */
export interface RemarketingRule {
  enabled: boolean;
  /** Minutes with no answer before each message, counted from the firm's last message. */
  steps: number[];
  /** Minutes after the last with no answer before the card is lost; null keeps it in the stage. */
  loseAfter: number | null;
  loseReason: string | null;
}

/** A stage as the rule reads it: OneJur's key or none (the firm's own), and the firm's saved rule, if any. */
export interface RemarketingStage {
  key: string | null;
  /** Whether OneJur proposes this stage's rule: a stage of OneJur's own in an area of a script or a module. */
  proposed: boolean;
  saved: RemarketingRule | null;
}

const OFF: RemarketingRule = { enabled: false, steps: [], loseAfter: null, loseReason: null };

/**
 * The rule a stage follows: the firm's where it changed it; else the platform's proposal for OneJur's own stages but
 * "Com uma pessoa", and nothing for the firm's own. `custom` says which.
 */
export function stageRule(
  stage: RemarketingStage,
  proposal: RemarketingProposal = PROPOSAL,
): RemarketingRule & { custom: boolean } {
  if (stage.key === TEAM_STAGE_KEY) return { ...OFF, custom: false };
  if (stage.saved) return { ...stage.saved, custom: true };
  if (stage.key === null || !stage.proposed) return { ...OFF, custom: false };
  return {
    enabled: true,
    steps: [...proposal.steps],
    loseAfter: proposal.loseAfter,
    loseReason: proposal.loseReason,
    custom: false,
  };
}

/** A mark of what happened in a conversation's silences, as the worker recorded it. */
export interface RemarketingMark {
  kind: "sent" | "lost" | "undone" | "stopped" | "restarted";
  at: string;
  reason?: string | null;
}

/** What the rule reads of one card, its conversation and the firm. */
export interface RemarketingFacts {
  now: string;
  rule: RemarketingRule;
  card: { outcome: "won" | "lost" | null; openedAt: string };
  conversation: {
    /** Open, and with OneJur: no person of the firm holds it. */
    withOneJur: boolean;
    lastInboundAt: string | null;
    lastMessageAt: string | null;
    /** Whether the last message was the firm's (OneJur's or a person's), not the contact's. */
    lastFromFirm: boolean;
  };
  /** The conversation's marks, any order. */
  marks: RemarketingMark[];
  /** The latest moment a person of the firm acted on the card (moved it, lost it), which keeps a loss of OneJur's. */
  personActedAt: string | null;
  holds: { optedOut: boolean; meeting: boolean; approval: boolean; numberActive: boolean };
  /** When the 24 hours of WhatsApp close, and whether the firm has an approved template on an official number. */
  window: { closesAt: string | null; templateUsable: boolean };
  /** The notices' hours, in Brasília: from (inclusive) and until (exclusive). */
  hours: { from: number; until: number };
}

export interface RemarketingState {
  state: RemarketingStateName;
  /** How many went in this silence. */
  step: number;
  /** How many the stage has. */
  total: number;
  nextAt: string | null;
  loseAt: string | null;
  byTemplate: boolean;
  reason: string | null;
  /** Where the silence counts from: the person's last message, or a person's restart after it. */
  silenceFrom: string | null;
}

const time = (iso: string | null | undefined): number => (iso ? new Date(iso).getTime() : Number.NEGATIVE_INFINITY);
const iso = (ms: number): string => new Date(ms).toISOString();

/** The hour and the day of a moment in a time zone, and the moment the day began there. */
function localParts(at: number, timeZone: string): { hour: number; dayStart: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  })
    .formatToParts(new Date(at))
    .reduce<Record<string, number>>((all, part) => ({ ...all, [part.type]: Number(part.value) }), {});
  const asUtc = Date.UTC(parts.year!, parts.month! - 1, parts.day!, parts.hour!, parts.minute!, parts.second!);
  const offset = asUtc - Math.floor(at / 1000) * 1000;
  return { hour: parts.hour!, dayStart: Date.UTC(parts.year!, parts.month! - 1, parts.day!) - offset };
}

/** The moment itself when it falls within the notices' hours, else the start of the next ones, in Brasília. */
export function inNoticeHours(moment: string, hours: { from: number; until: number }, timeZone = TIME_ZONE): string {
  const at = time(moment);
  const from = Math.min(Math.max(hours.from, 0), 23);
  const until = Math.min(Math.max(hours.until, 1), 24);
  const { hour, dayStart } = localParts(at, timeZone);
  if (hour < from) return iso(dayStart + from * 3_600_000);
  if (hour >= until) return iso(dayStart + 86_400_000 + from * 3_600_000);
  return iso(at);
}

/** Whether a loss OneJur recorded was taken back: a person undid it, or acted on the card after it. */
function lossKept(lostAt: number, marks: RemarketingMark[], personActedAt: string | null): boolean {
  return marks.some((mark) => mark.kind === "undone" && time(mark.at) >= lostAt) || time(personActedAt) >= lostAt;
}

/** Where a card's remarketing stands, recomputed from the conversation and the marks of the current silence. */
export function remarketingState(facts: RemarketingFacts): RemarketingState {
  const { rule, card, conversation: c, holds } = facts;
  const now = time(facts.now);
  const total = rule.enabled ? rule.steps.length : 0;
  const inbound = time(c.lastInboundAt);
  const restartedAt = Math.max(
    Number.NEGATIVE_INFINITY,
    ...facts.marks.filter((mark) => mark.kind === "restarted" && time(mark.at) > inbound).map((mark) => time(mark.at)),
  );
  const silenceFrom = Number.isFinite(restartedAt) ? restartedAt : inbound;
  // A restart counts the stage's while from itself, so a long silence does not end the card at once.
  const countedFrom = Math.max(time(c.lastMessageAt), restartedAt);
  const ofSilence = facts.marks.filter((mark) => time(mark.at) > silenceFrom);
  const step = ofSilence.filter((mark) => mark.kind === "sent").length;
  const stopped = ofSilence.some((mark) => mark.kind === "stopped");
  const lost = ofSilence.filter((mark) => mark.kind === "lost").sort((a, b) => time(b.at) - time(a.at))[0];
  const kept = lost ? lossKept(time(lost.at), facts.marks, facts.personActedAt) : false;
  const base = {
    step,
    total,
    nextAt: null,
    loseAt: null,
    byTemplate: false,
    reason: rule.loseReason,
    silenceFrom: Number.isFinite(silenceFrom) ? iso(silenceFrom) : null,
  };
  const say = (state: RemarketingStateName, more: Partial<RemarketingState> = {}): RemarketingState => ({
    ...base,
    state,
    ...more,
  });

  if (card.outcome !== null) return say(lost && !kept ? "lost" : "ended", lost ? { reason: lost.reason ?? null } : {});
  if (lost) return kept ? say("kept") : say("lost", { reason: lost.reason ?? null });
  if (!rule.enabled || total === 0) return say("off");
  if (!c.withOneJur) return say("team");
  if (stopped) return say("stopped");
  // The person wrote last, or the card opened on an old conversation the person never wrote in again.
  if (!c.lastFromFirm || c.lastInboundAt === null || inbound < time(card.openedAt) - 5 * 60_000)
    return say("not_silent");
  if (holds.optedOut) return say("opted_out");
  if (holds.meeting) return say("meeting");
  if (holds.approval) return say("approval");
  if (!holds.numberActive) return say("number");

  const windowEnds = time(facts.window.closesAt);
  if (step < total) {
    const nextAt = time(inNoticeHours(iso(countedFrom + rule.steps[step]! * 60_000), facts.hours));
    const goesAt = Math.max(nextAt, now);
    // In the 24 hours as text, while they last when it falls due; past them, only by the firm's template.
    if (goesAt < windowEnds || facts.window.templateUsable) {
      return say("waiting", { nextAt: iso(nextAt), byTemplate: goesAt >= windowEnds });
    }
  }
  if (rule.loseAfter === null) return say("done");
  return say("ending", { loseAt: iso(countedFrom + rule.loseAfter * 60_000) });
}

/** Whether the state owes a message now: waiting, and its moment came. */
export const owesNow = (state: RemarketingState, now: string): boolean =>
  state.state === "waiting" && state.nextAt !== null && time(state.nextAt) <= time(now);

/** Whether the state settles the card now: no message left, and the while before the loss passed. */
export const losesNow = (state: RemarketingState, now: string): boolean =>
  state.state === "ending" && state.loseAt !== null && time(state.loseAt) <= time(now);

/** The instant the state changes by itself (the next message, the loss), which the worker wakes at; null when none. */
export const nextChangeAt = (state: RemarketingState): string | null =>
  state.state === "waiting" ? state.nextAt : state.state === "ending" ? state.loseAt : null;

// ---------- What the worker reads ----------

/** What the worker reads of a card (worker.followup_facts), resolved: the rule its stage follows, and the facts. */
export interface RemarketingRead {
  orgId: string;
  cardId: string;
  conversationId: string;
  /** The instant something the rule reads changed, as the card holds it: the store clears it unless it moved since. */
  due: string | null;
  rule: RemarketingRule & { custom: boolean };
  facts: RemarketingFacts;
}

const isoOf = (value: unknown): string | null =>
  typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value : null;
const textOf = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value : null);
const objectOf = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const MARK_KINDS: readonly RemarketingMark["kind"][] = ["sent", "lost", "undone", "stopped", "restarted"];

/** A rule the firm saved, as the database keeps it; null when there is none or it does not hold together. */
function savedOf(raw: unknown): RemarketingRule | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.enabled !== "boolean" || !Array.isArray(r.steps)) return null;
  const steps = r.steps.filter((step): step is number => Number.isInteger(step));
  if (steps.length !== r.steps.length) return null;
  const loseAfter = Number.isInteger(r.loseAfter) ? (r.loseAfter as number) : null;
  return { enabled: r.enabled, steps, loseAfter, loseReason: loseAfter === null ? null : textOf(r.loseReason) };
}

/**
 * The facts as the worker reads them from the database, with the rule the card's stage follows: only the card of its
 * conversation's subject is followed, so a conversation never has two remarketings at once. Null when they do not
 * hold together.
 */
export function remarketingReadOf(raw: unknown): RemarketingRead | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const orgId = textOf(r.org_id);
  const cardId = textOf(r.card_id);
  const conversationId = textOf(r.conversation_id);
  const now = isoOf(r.now);
  const stageRaw = objectOf(r.stage);
  const cardRaw = objectOf(r.card);
  const c = objectOf(r.conversation);
  const holds = objectOf(r.holds);
  const window = objectOf(r.window);
  const hours = objectOf(r.hours);
  const openedAt = isoOf(cardRaw.openedAt);
  if (!orgId || !cardId || !conversationId || !now || !openedAt) return null;
  const outcome = cardRaw.outcome === "won" || cardRaw.outcome === "lost" ? cardRaw.outcome : null;
  const stage: RemarketingStage = {
    key: textOf(stageRaw.key),
    proposed: stageRaw.proposed === true,
    saved: savedOf(stageRaw.saved),
  };
  const rule = cardRaw.current === true ? stageRule(stage, proposalOf(r.proposal)) : { ...OFF, custom: false };
  const marks: RemarketingMark[] = [];
  for (const item of Array.isArray(r.marks) ? r.marks : []) {
    const mark = objectOf(item);
    const at = isoOf(mark.at);
    const kind = MARK_KINDS.find((known) => known === mark.kind);
    if (!kind || !at) return null;
    marks.push({ kind, at, reason: textOf(mark.reason) });
  }
  const from = Number.isInteger(hours.from) ? (hours.from as number) : 8;
  const until = Number.isInteger(hours.until) ? (hours.until as number) : 20;
  return {
    orgId,
    cardId,
    conversationId,
    due: isoOf(r.due),
    rule,
    facts: {
      now,
      rule,
      card: { outcome, openedAt },
      conversation: {
        withOneJur: c.withOneJur === true,
        lastInboundAt: isoOf(c.lastInboundAt),
        lastMessageAt: isoOf(c.lastMessageAt),
        lastFromFirm: c.lastFromFirm === true,
      },
      marks,
      personActedAt: isoOf(r.personActedAt),
      holds: {
        optedOut: holds.optedOut === true,
        meeting: holds.meeting === true,
        approval: holds.approval === true,
        numberActive: holds.numberActive === true,
      },
      window: { closesAt: isoOf(window.closesAt), templateUsable: window.templateUsable === true },
      hours: { from, until },
    },
  };
}

// ---------- The rule a person writes ----------

export type Unit = "hours" | "days";

/** Minutes as the panel writes them: in days when they are whole days, else in hours. */
export function amountOf(value: number): { amount: number; unit: Unit } {
  return value % 1440 === 0
    ? { amount: value / 1440, unit: "days" }
    : { amount: Math.round(value / 60), unit: "hours" };
}

/** What the panel wrote, in minutes; null when it is not a whole positive amount. */
export function minutesOf(amount: number, unit: Unit): number | null {
  if (!Number.isInteger(amount) || amount <= 0) return null;
  return unit === "days" ? amount * 1440 : amount * 60;
}

export type RuleProblem = "steps_none" | "steps_many" | "step_range" | "lose_range" | "reason";

/** What is wrong with a rule before it is saved (the database checks the shape again); null when nothing is. */
export function ruleProblem(rule: RemarketingRule, reasons: readonly string[]): RuleProblem | null {
  if (rule.steps.length > REMARKETING_MOST) return "steps_many";
  if (rule.enabled && rule.steps.length === 0) return "steps_none";
  if (rule.steps.some((step) => !Number.isInteger(step) || step < STEP_MINUTES.min || step > STEP_MINUTES.max))
    return "step_range";
  if (rule.loseAfter !== null && (rule.loseAfter < LOSE_MINUTES.min || rule.loseAfter > LOSE_MINUTES.max))
    return "lose_range";
  if (rule.loseAfter !== null && (!rule.loseReason || !reasons.includes(rule.loseReason))) return "reason";
  return null;
}

// ---------- The words of a message ----------

export const MESSAGE_MAX = 600;
export const SAIR_LINE = "Se preferir não receber mais mensagens, responda SAIR.";

/** With the SAIR line on the last one, unless it says it already. */
export function withSair(body: string, last: boolean): string {
  return last && !/\bSAIR\b/u.test(body) ? `${body} ${SAIR_LINE}` : body;
}

/** The task's answer, read; null when it is not one. */
export function readRemarketingOutput(raw: unknown): string | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const value = (raw as Record<string, unknown>).texto;
  return typeof value === "string" && value.trim() ? value : null;
}

/**
 * What the task wrote, as it may go: cleaned to the rules of writing, refused when it promises, prices or presses, or
 * when it is too long once the SAIR line is on it. Null when it may not go.
 */
export function remarketingTextOf(written: string | null, last: boolean): string | null {
  const cleaned = cleanReply(written, MESSAGE_MAX);
  if (!cleaned || checkMessage(cleaned).length > 0) return null;
  const body = withSair(cleaned, last);
  return body.length <= MESSAGE_MAX + SAIR_LINE.length + 1 ? body : null;
}

/** "Maria", from "maria da silva"; null when there is no name or it holds a digit. */
export function firstNameOf(name: string | null | undefined): string | null {
  const first = (name ?? "").trim().split(/\s+/u)[0] ?? "";
  if (!first || /\d/u.test(first)) return null;
  return first.charAt(0).toLocaleUpperCase("pt-BR") + first.slice(1).toLocaleLowerCase("pt-BR");
}

/** OneJur's own words, when what the task wrote may not go: a plain word that it is still there. */
export function fallbackMessage(input: {
  step: number;
  total: number;
  name: string | null;
  missing: string | null;
}): string {
  const first = firstNameOf(input.name);
  const opening =
    input.step <= 1
      ? `Oi${first ? `, ${first}` : ""}. Sigo por aqui para continuarmos a nossa conversa.`
      : `${first ? `${first}, s` : "S"}igo à disposição para continuar.`;
  return withSair(
    `${opening} ${input.missing ?? "Quando puder, é só me responder por aqui."}`,
    input.step >= input.total,
  );
}
