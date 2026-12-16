import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  candidateKey,
  FUNNEL_RULE_VERSION,
  funnelFactsOf,
  funnelSteps,
  funnelVerdict,
  isSiteGreeting,
  originOf,
  originRate,
  readFunnelOutput,
  recordStage,
  SITE_GREETING,
  type FunnelFacts,
  type FunnelStageFact,
} from "./funil.ts";

const SCRIPT_STAGES: FunnelStageFact[] = [
  { id: "s-novo", key: "novo_contato", position: 10 },
  { id: "s-triagem", key: "triagem", position: 20 },
  { id: "s-pessoa", key: "com_pessoa", position: 30 },
  { id: "s-proposta", key: "proposta", position: 40 },
];
const FIRM_STAGES: FunnelStageFact[] = [
  { id: "f-novo", key: "novo_contato", position: 10 },
  { id: "f-qualificacao", key: null, position: 20 },
  { id: "f-reuniao", key: null, position: 30 },
];
const NO_ORIGIN = { hadCaseBefore: false, agency: false, ad: false, opening: [], referredBy: null };

function facts(over: Partial<FunnelFacts> = {}): FunnelFacts {
  return {
    area: { id: "area-1", kind: "script" },
    stages: SCRIPT_STAGES,
    subject: { at: "2026-12-16T12:00:00.000Z", end: null },
    intake: null,
    held: false,
    caseOpened: null,
    origin: NO_ORIGIN,
    card: null,
    ...over,
  };
}

const openCard = (stageId: string, ruleStageId: string | null = stageId, heldByPerson = false) => ({
  id: "card-1",
  stageId,
  ruleStageId,
  outcome: null,
  closedAt: null,
  heldByPerson,
});

describe("the rule's version", () => {
  it("is funil-v1", () => assert.equal(FUNNEL_RULE_VERSION, "funil-v1"));
});

describe("where the record places a card (recordStage)", () => {
  it("a subject just read stands at Novo contato", () => {
    assert.equal(recordStage(facts())?.id, "s-novo");
  });
  it("the triage that asked something is Triagem, the offer is Proposta", () => {
    assert.equal(recordStage(facts({ intake: { step: "perguntas", asked: true } }))?.id, "s-triagem");
    assert.equal(recordStage(facts({ intake: { step: "nome", asked: true } }))?.id, "s-triagem");
    assert.equal(recordStage(facts({ intake: { step: "perguntas", asked: false } }))?.id, "s-novo");
    assert.equal(recordStage(facts({ intake: { step: "oferta", asked: true } }))?.id, "s-proposta");
  });
  it("a person of the team called or holding the conversation is Com uma pessoa, in an area with a script", () => {
    assert.equal(recordStage(facts({ held: true }))?.id, "s-pessoa");
    assert.equal(recordStage(facts({ subject: { at: "2026-12-16T12:00:00.000Z", end: "team" } }))?.id, "s-pessoa");
    assert.equal(
      recordStage(facts({ held: true, intake: { step: "oferta", asked: true } }))?.id,
      "s-proposta",
      "the furthest the conversation shows",
    );
  });
  it("an area with no script has only Novo contato of OneJur's: the rest is the AI's reading", () => {
    const firm = facts({ area: { id: "area-2", kind: "firm" }, stages: FIRM_STAGES, held: true });
    assert.equal(recordStage(firm)?.id, "f-novo");
  });
  it("the firm's order of OneJur's stages is the one that counts", () => {
    const reordered = facts({
      stages: [
        { id: "s-novo", key: "novo_contato", position: 10 },
        { id: "s-proposta", key: "proposta", position: 20 },
        { id: "s-pessoa", key: "com_pessoa", position: 30 },
      ],
      held: true,
      intake: { step: "oferta", asked: true },
    });
    assert.equal(recordStage(reordered)?.id, "s-pessoa");
  });
  it("an area with no stages has no place", () => {
    assert.equal(recordStage(facts({ stages: [] })), null);
  });
});

describe("what OneJur does with the card (funnelVerdict)", () => {
  it("opens the card of a subject read, where the record places it, with its origin", () => {
    const verdict = funnelVerdict(facts({ intake: { step: "perguntas", asked: true } }));
    assert.deepEqual(verdict, {
      act: "open",
      stageId: "s-triagem",
      ruleStageId: "s-triagem",
      origin: "organic",
      originDetail: null,
      end: null,
    });
  });
  it("a case opened in the same turn opens the card and wins it", () => {
    const verdict = funnelVerdict(facts({ caseOpened: "case-1" }));
    assert.equal(verdict.act, "open");
    assert.deepEqual(verdict.act === "open" ? verdict.end : null, { outcome: "won", caseId: "case-1" });
  });
  it("moves forward when the record's stage changed", () => {
    const verdict = funnelVerdict(
      facts({ intake: { step: "oferta", asked: true }, card: openCard("s-triagem", "s-triagem") }),
    );
    assert.deepEqual(verdict, {
      act: "follow",
      cardId: "card-1",
      stageId: "s-proposta",
      ruleStageId: "s-proposta",
      end: null,
    });
  });
  it("never moves back: a record behind the card is only remembered", () => {
    const verdict = funnelVerdict(facts({ held: true, card: openCard("s-proposta", "s-proposta") }));
    assert.deepEqual(verdict, { act: "follow", cardId: "card-1", stageId: null, ruleStageId: "s-pessoa", end: null });
  });
  it("moves only on a new fact: the same record moves nothing", () => {
    const verdict = funnelVerdict(facts({ card: openCard("s-pessoa", "s-novo") }));
    assert.deepEqual(verdict, { act: "none", why: "same" });
  });
  it("a card a person moved stays with them; the case opened still ends it", () => {
    const held = openCard("s-triagem", "s-triagem", true);
    assert.deepEqual(funnelVerdict(facts({ intake: { step: "oferta", asked: true }, card: held })), {
      act: "none",
      why: "held",
    });
    assert.deepEqual(
      funnelVerdict(facts({ subject: { at: "2026-12-16T12:00:00.000Z", end: "not_now" }, card: held })),
      { act: "none", why: "held" },
      "a person who took a lost card back keeps it",
    );
    const won = funnelVerdict(facts({ caseOpened: "case-1", card: held }));
    assert.deepEqual(won, {
      act: "follow",
      cardId: "card-1",
      stageId: null,
      ruleStageId: null,
      end: { outcome: "won", caseId: "case-1" },
    });
  });
  it("the firm declining ends the card as Não tem direito, Agora não as Desistiu", () => {
    const declined = funnelVerdict(
      facts({ subject: { at: "2026-12-16T12:00:00.000Z", end: "declined" }, card: openCard("s-triagem") }),
    );
    assert.deepEqual(declined.act === "follow" ? declined.end : null, { outcome: "lost", reason: "Não tem direito" });
    const notNow = funnelVerdict(
      facts({ subject: { at: "2026-12-16T12:00:00.000Z", end: "not_now" }, card: openCard("s-proposta") }),
    );
    assert.deepEqual(notNow.act === "follow" ? notNow.end : null, { outcome: "lost", reason: "Desistiu" });
  });
  it("a card that ended stays ended; a subject read after it opens another", () => {
    const ended = { ...openCard("s-proposta"), outcome: "lost" as const, closedAt: "2026-12-16T13:00:00.000Z" };
    assert.deepEqual(funnelVerdict(facts({ card: ended })), { act: "none", why: "ended" });
    const again = funnelVerdict(facts({ subject: { at: "2026-12-20T09:00:00.000Z", end: null }, card: ended }));
    assert.equal(again.act, "open");
  });
  it("an area with no stages is left alone", () => {
    assert.deepEqual(funnelVerdict(facts({ stages: [] })), { act: "none", why: "no_stages" });
  });
});

describe("the origin of a card (MK-A13)", () => {
  it("takes the precedence: a client who came back, an agency, an ad, the site, a referral, the direct search", () => {
    const all = { hadCaseBefore: true, agency: true, ad: true, opening: [SITE_GREETING], referredBy: "Ana" };
    assert.equal(originOf(all).origin, "returning_client");
    assert.equal(originOf({ ...all, hadCaseBefore: false }).origin, "agency");
    assert.equal(originOf({ ...all, hadCaseBefore: false, agency: false }).origin, "ads");
    assert.equal(originOf({ ...all, hadCaseBefore: false, agency: false, ad: false }).origin, "site");
    assert.deepEqual(originOf({ ...NO_ORIGIN, referredBy: "  Ana   Lima " }), {
      origin: "referral",
      detail: "Ana Lima",
    });
    assert.deepEqual(originOf(NO_ORIGIN), { origin: "organic", detail: null });
  });
  it("an ad and a referral said: the ad", () => {
    assert.equal(originOf({ ...NO_ORIGIN, ad: true, referredBy: "Ana" }).origin, "ads");
  });
  it("reads the site's greeting whatever was written around it", () => {
    assert.equal(isSiteGreeting(SITE_GREETING), true);
    assert.equal(isSiteGreeting("Boa tarde, VIM PELO SITE e queria saber do meu caso"), true);
    assert.equal(isSiteGreeting("Olá, vim pela indicação de um amigo"), false);
  });
});

describe("the facts read from the database (funnelFactsOf)", () => {
  const raw = {
    area: { id: "area-1", kind: "script" },
    stages: [{ id: "s-novo", key: "novo_contato", position: 10 }],
    subject: { at: "2026-12-16T12:00:00.000Z", end: "team" },
    intake: { step: "nome", asked: true },
    held: false,
    case_opened: null,
    origin: { had_case_before: false, agency: false, ad: true, opening: ["oi", 3], referred_by: null },
    card: {
      id: "card-1",
      stage_id: "s-novo",
      rule_stage_id: null,
      outcome: null,
      closed_at: null,
      held_by_person: false,
    },
  };
  it("reads what holds together", () => {
    const read = funnelFactsOf(raw);
    assert.equal(read?.area.kind, "script");
    assert.equal(read?.subject.end, "team");
    assert.deepEqual(read?.intake, { step: "nome", asked: true });
    assert.deepEqual(read?.origin.opening, ["oi"]);
    assert.equal(read?.card?.stageId, "s-novo");
  });
  it("refuses what does not", () => {
    assert.equal(funnelFactsOf(null), null);
    assert.equal(funnelFactsOf({ ...raw, area: { id: "area-1", kind: "module" } }), null);
    assert.equal(funnelFactsOf({ ...raw, subject: { at: "ontem" } }), null);
    assert.equal(funnelFactsOf({ ...raw, stages: [{ id: "x", key: "qualificado", position: 1 }] }), null);
    assert.equal(funnelFactsOf({ ...raw, card: { ...raw.card, outcome: "won" } }), null, "won with no day");
  });
});

describe("the AI's reading of the firm's own stages", () => {
  const candidates = [{ id: "f-qualificacao" }, { id: "f-reuniao" }];
  it("names the stage by its key, with the excerpt", () => {
    assert.equal(candidateKey(0), "e1");
    assert.deepEqual(readFunnelOutput({ etapa: "e2", trecho: " marquei  para quinta " }, candidates), {
      stageId: "f-reuniao",
      excerpt: "marquei para quinta",
    });
  });
  it("reads nothing from an empty, unknown or excerptless answer", () => {
    assert.equal(readFunnelOutput({ etapa: "", trecho: "" }, candidates), null);
    assert.equal(readFunnelOutput({ etapa: "e3", trecho: "algo" }, candidates), null);
    assert.equal(readFunnelOutput({ etapa: "e1", trecho: "" }, candidates), null);
    assert.equal(readFunnelOutput({ etapa: "f-reuniao", trecho: "algo" }, candidates), null);
  });
});

describe("the month as a funnel (MK-007)", () => {
  it("is monotonic: each step at most the one before, the case opened last", () => {
    const steps = funnelSteps({
      stages: [
        { id: "a", name: "Novo contato", reached: 10 },
        { id: "b", name: "Triagem", reached: 6 },
        { id: "c", name: "Proposta", reached: 7 },
      ],
      leads: 10,
      won: 8,
      lost: 1,
    });
    assert.deepEqual(
      steps.map((step) => step.value),
      [10, 6, 6, 6],
    );
    assert.deepEqual(
      steps.map((step) => step.share),
      [100, 60, 60, 60],
    );
    assert.equal(steps.at(-1)?.key, "won");
  });
  it("has no step with no lead", () => {
    assert.deepEqual(
      funnelSteps({ stages: [{ id: "a", name: "Novo contato", reached: 0 }], leads: 0, won: 0, lost: 0 }),
      [],
    );
  });
});

describe("an origin's rate", () => {
  it("is said only from five leads", () => {
    assert.equal(originRate({ leads: 4, cases: 4 }), null);
    assert.equal(originRate({ leads: 5, cases: 2 }), 40);
  });
});
