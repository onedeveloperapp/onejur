/**
 * The Funil (docs/PLANO.md F12; parity MK-001 to MK-013, MK-065, MK-A13; ONE's lib/funnel/funnel.ts and the SQL of
 * 0336, 0385 and 0396, carried as the rule `funil-v1`). Each conversation about an area of the firm has a card on the
 * area's board. OneJur moves a card by what the conversation records (the triage of the area's script, a person of the
 * team called or holding the conversation, the case opened, the firm declining, the person saying "Agora não"), only
 * forward and only on a new fact: once a person moved a card, OneJur leaves it with them, and only the case opened
 * still ends it. A card opens with its origin, in one order of precedence for the card, the case and the person
 * (MK-A13): a client who came back, an agency, an ad, the firm's site, a referral by name, the direct search. Beside
 * it: what the AI's reading of the firm's own stages gives (task `atendimento.funil`), and the month's funnel drawn as
 * a funnel, each step at most the one before. Pure: the same facts give the same verdict.
 */

export const FUNNEL_RULE_VERSION = "funil-v1";

/** The AI's task that reads a conversation with the lines of the firm's own stages. */
export const FUNNEL_TASK = "atendimento.funil";

/** OneJur's own stages of an area with a script, in their order. */
export const FUNNEL_KEYS = ["novo_contato", "triagem", "com_pessoa", "proposta"] as const;
export type FunnelKey = (typeof FUNNEL_KEYS)[number];

/** Where a card came from, in the order of precedence. */
export const FUNNEL_ORIGINS = ["returning_client", "agency", "ads", "site", "referral", "organic", "other"] as const;
export type FunnelOrigin = (typeof FUNNEL_ORIGINS)[number];

/** The platform's reasons a person marks a card lost with, which every firm has beside its own (MK-002). */
export const PLATFORM_LOSS_REASONS = [
  "Contratou outro escritório",
  "Achou caro",
  "Não tem direito",
  "Sem resposta",
  "Outro motivo",
] as const;

/** How the triage of a subject ended, as OneJur's turn recorded it. */
export type SubjectEnd = "declined" | "not_now" | "team";

/** The reasons OneJur's record ends a card with. */
export const RECORD_LOSS: Record<Exclude<SubjectEnd, "team">, string> = {
  declined: "Não tem direito",
  not_now: "Desistiu",
};

/** The words the WhatsApp button of the firm's site starts a conversation with (MK-065), which the person may change. */
export const SITE_GREETING = "Olá, vim pelo site do escritório.";

/** Whether a message carries the site's greeting, whatever else the person wrote around it. */
export function isSiteGreeting(body: string): boolean {
  return body.normalize("NFC").toLocaleLowerCase("pt-BR").replace(/\s+/gu, " ").includes("vim pelo site");
}

/** A stage of the area as the rule reads it: OneJur's key or none (the firm's), and its place. */
export interface FunnelStageFact {
  id: string;
  key: FunnelKey | null;
  position: number;
}

/** The card of the conversation and area the rule follows: the open one, else the last that ended. */
export interface FunnelCardFact {
  id: string;
  stageId: string;
  ruleStageId: string | null;
  outcome: "won" | "lost" | null;
  closedAt: string | null;
  heldByPerson: boolean;
}

export interface FunnelOriginFacts {
  /** The person had a case of the firm opened before this subject began. */
  hadCaseBefore: boolean;
  /** The person came through an agency the firm works with (the module's partner, F13). */
  agency: boolean;
  /** The conversation began from an ad (the referral Meta sends). */
  ad: boolean;
  /** What the person wrote around the subject's start, for the site's greeting. */
  opening: string[];
  /** Who the person said referred them, by name. */
  referredBy: string | null;
}

/** What the conversation records of the subject, read by the worker (worker.funnel_facts). */
export interface FunnelFacts {
  area: { id: string; kind: "script" | "firm" };
  stages: FunnelStageFact[];
  subject: { at: string; end: SubjectEnd | null };
  /** The triage of this area under way: its step, and whether it already asked something. */
  intake: { step: "perguntas" | "nome" | "oferta" | "fim"; asked: boolean } | null;
  /** A person of the firm, or its phone, holds the conversation. */
  held: boolean;
  /** A case of the area opened for the conversation's person since the subject began. */
  caseOpened: string | null;
  origin: FunnelOriginFacts;
  card: FunnelCardFact | null;
}

export type FunnelEnd = { outcome: "won"; caseId: string } | { outcome: "lost"; reason: string };

/** What the rule says the worker does with the card. */
export type FunnelVerdict =
  | { act: "none"; why: "no_stages" | "ended" | "held" | "same" }
  | {
      act: "open";
      stageId: string;
      ruleStageId: string;
      origin: FunnelOrigin;
      originDetail: string | null;
      end: FunnelEnd | null;
    }
  | {
      act: "follow";
      cardId: string;
      /** The stage the card moves forward to, or null when it stays. */
      stageId: string | null;
      /** The stage the record places it at now, remembered so OneJur moves again only when it changes. */
      ruleStageId: string | null;
      end: FunnelEnd | null;
    };

/** The origin of a card, by the precedence of MK-A13. */
export function originOf(facts: FunnelOriginFacts): { origin: FunnelOrigin; detail: string | null } {
  if (facts.hadCaseBefore) return { origin: "returning_client", detail: null };
  if (facts.agency) return { origin: "agency", detail: null };
  if (facts.ad) return { origin: "ads", detail: null };
  if (facts.opening.some(isSiteGreeting)) return { origin: "site", detail: null };
  const referred = facts.referredBy?.replace(/\s+/gu, " ").trim() ?? "";
  if (referred) return { origin: "referral", detail: referred.slice(0, 120) };
  return { origin: "organic", detail: null };
}

/** How the subject ended, when the record ends the card: the case opened wins it; the firm or the person ends it. */
export function recordEnd(facts: Pick<FunnelFacts, "caseOpened" | "subject">): FunnelEnd | null {
  if (facts.caseOpened) return { outcome: "won", caseId: facts.caseOpened };
  const end = facts.subject.end;
  if (end === "declined" || end === "not_now") return { outcome: "lost", reason: RECORD_LOSS[end] };
  return null;
}

/**
 * Where the record places the card: the furthest of OneJur's stages the conversation shows, among those the area has
 * (a person of the team called or holding the conversation is "Com uma pessoa" in an area with a script; the triage
 * that asked something is "Triagem"; the offer made is "Proposta"), else the area's first stage.
 */
export function recordStage(facts: FunnelFacts): FunnelStageFact | null {
  const stages = [...facts.stages].sort((a, b) => a.position - b.position);
  if (stages.length === 0) return null;
  const shown = new Set<FunnelKey>(["novo_contato"]);
  const intake = facts.intake;
  if (intake && (intake.step === "perguntas" || intake.step === "nome") && intake.asked) shown.add("triagem");
  if (intake?.step === "oferta") shown.add("proposta");
  if (facts.area.kind === "script" && (facts.held || facts.subject.end === "team")) shown.add("com_pessoa");
  const furthest = stages.filter((stage) => stage.key !== null && shown.has(stage.key)).at(-1);
  return furthest ?? stages.find((stage) => stage.key === "novo_contato") ?? stages[0] ?? null;
}

/**
 * What OneJur does with the card of a conversation and area, by what the conversation records. A card that ended
 * stays ended, and a subject read after it ended opens another; an open card moves only forward and only when the
 * record's stage changed; a card a person moved is theirs, and only a case opened still ends it.
 */
export function funnelVerdict(facts: FunnelFacts): FunnelVerdict {
  const place = recordStage(facts);
  if (!place) return { act: "none", why: "no_stages" };
  const end = recordEnd(facts);
  const card = facts.card;
  const closedAt = card?.closedAt ?? null;
  const subjectAfter = closedAt !== null && Date.parse(facts.subject.at) > Date.parse(closedAt);
  if (!card || (card.outcome !== null && subjectAfter)) {
    const { origin, detail } = originOf(facts.origin);
    return { act: "open", stageId: place.id, ruleStageId: place.id, origin, originDetail: detail, end };
  }
  if (card.outcome !== null) return { act: "none", why: "ended" };
  if (end?.outcome === "won") return { act: "follow", cardId: card.id, stageId: null, ruleStageId: null, end };
  if (card.heldByPerson) return { act: "none", why: "held" };
  if (end) return { act: "follow", cardId: card.id, stageId: null, ruleStageId: null, end };
  if (place.id === card.ruleStageId) return { act: "none", why: "same" };
  const current = facts.stages.find((stage) => stage.id === card.stageId);
  const ahead = current === undefined || place.position > current.position;
  return { act: "follow", cardId: card.id, stageId: ahead ? place.id : null, ruleStageId: place.id, end: null };
}

const iso = (value: unknown): string | null =>
  typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value : null;
const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value : null);
const isKey = (value: unknown): value is FunnelKey =>
  typeof value === "string" && (FUNNEL_KEYS as readonly string[]).includes(value);

/** The facts as the worker reads them from the database, or null when they do not hold together. */
export function funnelFactsOf(raw: unknown): FunnelFacts | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const area = (r.area && typeof r.area === "object" ? r.area : {}) as Record<string, unknown>;
  const areaId = text(area.id);
  if (!areaId || (area.kind !== "script" && area.kind !== "firm")) return null;
  const stages: FunnelStageFact[] = [];
  for (const item of Array.isArray(r.stages) ? r.stages : []) {
    const s = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
    const id = text(s.id);
    if (!id || typeof s.position !== "number" || !Number.isFinite(s.position)) return null;
    if (s.key !== null && s.key !== undefined && !isKey(s.key)) return null;
    stages.push({ id, key: isKey(s.key) ? s.key : null, position: s.position });
  }
  const subject = (r.subject && typeof r.subject === "object" ? r.subject : {}) as Record<string, unknown>;
  const at = iso(subject.at);
  if (!at) return null;
  const end = subject.end === "declined" || subject.end === "not_now" || subject.end === "team" ? subject.end : null;
  const intakeRaw = r.intake && typeof r.intake === "object" ? (r.intake as Record<string, unknown>) : null;
  const step = intakeRaw?.step;
  const intake: FunnelFacts["intake"] =
    intakeRaw && (step === "perguntas" || step === "nome" || step === "oferta" || step === "fim")
      ? { step, asked: intakeRaw.asked === true }
      : null;
  const origin = (r.origin && typeof r.origin === "object" ? r.origin : {}) as Record<string, unknown>;
  const cardRaw = r.card && typeof r.card === "object" ? (r.card as Record<string, unknown>) : null;
  let card: FunnelCardFact | null = null;
  if (cardRaw) {
    const id = text(cardRaw.id);
    const stageId = text(cardRaw.stage_id);
    const outcome = cardRaw.outcome === "won" || cardRaw.outcome === "lost" ? cardRaw.outcome : null;
    const closedAt = iso(cardRaw.closed_at);
    if (!id || !stageId || (outcome === null) !== (closedAt === null)) return null;
    card = {
      id,
      stageId,
      ruleStageId: text(cardRaw.rule_stage_id),
      outcome,
      closedAt,
      heldByPerson: cardRaw.held_by_person === true,
    };
  }
  return {
    area: { id: areaId, kind: area.kind },
    stages,
    subject: { at, end },
    intake,
    held: r.held === true,
    caseOpened: text(r.case_opened),
    origin: {
      hadCaseBefore: origin.had_case_before === true,
      agency: origin.agency === true,
      ad: origin.ad === true,
      opening: (Array.isArray(origin.opening) ? origin.opening : []).filter(
        (body): body is string => typeof body === "string",
      ),
      referredBy: text(origin.referred_by),
    },
    card,
  };
}

/** The key the AI's task reads a candidate stage by: e1, e2 and so on, in the order given. */
export const candidateKey = (index: number): string => `e${index + 1}`;

/**
 * What the AI's reading of the firm's own stages gives: the stage it read, among the candidates given, with the words
 * of the conversation that show it; null when it read none, or answered what was not asked.
 */
export function readFunnelOutput(
  raw: unknown,
  candidates: readonly { id: string }[],
): { stageId: string; excerpt: string } | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const key = typeof row.etapa === "string" ? row.etapa.trim() : "";
  const excerpt = typeof row.trecho === "string" ? row.trecho.replace(/\s+/gu, " ").trim() : "";
  if (!key || !excerpt) return null;
  const match = /^e(\d{1,2})$/u.exec(key);
  if (!match) return null;
  const stage = candidates[Number(match[1]) - 1];
  return stage ? { stageId: stage.id, excerpt: excerpt.slice(0, 200) } : null;
}

/** How many of the month's leads reached each stage of the area, and how many became a case or were lost. */
export interface FunnelReach {
  stages: { id: string; name: string; reached: number }[];
  leads: number;
  won: number;
  lost: number;
}

export interface FunnelStep {
  /** The stage's id, or "won" for "Caso aberto". */
  key: string;
  name: string | null;
  value: number;
  /** The share of the month's leads, a whole percent. */
  share: number;
}

/**
 * The month drawn as a funnel (MK-007): a step per stage and the case opened last, each at most the one before (a
 * card the firm moved back still reached where it went, a case opened reached every stage); none with no lead.
 */
export function funnelSteps(reach: FunnelReach): FunnelStep[] {
  if (reach.leads === 0 || reach.stages.length === 0) return [];
  let ceiling = reach.leads;
  const step = (key: string, name: string | null, value: number): FunnelStep => {
    ceiling = Math.min(ceiling, Math.max(0, value));
    return { key, name, value: ceiling, share: Math.round((ceiling / reach.leads) * 100) };
  };
  return [...reach.stages.map((stage) => step(stage.id, stage.name, stage.reached)), step("won", null, reach.won)];
}

/** An origin's rate of cases is said only from this many leads: below it, a rate would mislead. */
export const ORIGIN_RATE_MIN = 5;

/** The share of an origin's leads of the month that became a case, or null below the minimum sample. */
export function originRate(origin: { leads: number; cases: number }): number | null {
  if (origin.leads < ORIGIN_RATE_MIN) return null;
  return Math.round((origin.cases / origin.leads) * 100);
}
