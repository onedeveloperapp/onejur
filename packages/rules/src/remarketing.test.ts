import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  amountOf,
  fallbackMessage,
  firstNameOf,
  inNoticeHours,
  losesNow,
  minutesOf,
  nextChangeAt,
  owesNow,
  PROPOSAL,
  proposalOf,
  readRemarketingOutput,
  remarketingReadOf,
  remarketingState,
  remarketingTextOf,
  ruleProblem,
  SAIR_LINE,
  stageRule,
  withSair,
  type RemarketingFacts,
} from "./remarketing.ts";

// 16/12/2099, a Wednesday, in Brasília (UTC-3): the firm wrote at 10:00 after the person's 09:50.
const AT = (hhmm: string, day = 16) => `2099-12-${String(day).padStart(2, "0")}T${hhmm}:00-03:00`;
const iso = (value: string) => new Date(value).toISOString();
const HOURS = { from: 8, until: 20 };

function facts(over: Partial<RemarketingFacts> = {}): RemarketingFacts {
  return {
    now: iso(AT("10:30")),
    rule: { enabled: true, steps: [...PROPOSAL.steps], loseAfter: PROPOSAL.loseAfter, loseReason: "Sem resposta" },
    card: { outcome: null, openedAt: iso(AT("09:00")) },
    conversation: {
      withOneJur: true,
      lastInboundAt: iso(AT("09:50")),
      lastMessageAt: iso(AT("10:00")),
      lastFromFirm: true,
    },
    marks: [],
    personActedAt: null,
    holds: { optedOut: false, meeting: false, approval: false, numberActive: true },
    window: { closesAt: iso(AT("09:50", 17)), templateUsable: false },
    hours: HOURS,
    ...over,
  };
}

describe("the rule a stage follows", () => {
  it("OneJur's own stages take the platform's proposal, the firm's own start off, and Com uma pessoa has none", () => {
    assert.deepEqual(stageRule({ key: "novo_contato", proposed: true, saved: null }), {
      enabled: true,
      steps: [180, 1200],
      loseAfter: 4320,
      loseReason: "Sem resposta",
      custom: false,
    });
    assert.equal(stageRule({ key: null, proposed: false, saved: null }).enabled, false);
    const saved = { enabled: true, steps: [60], loseAfter: null, loseReason: null };
    assert.equal(stageRule({ key: "com_pessoa", proposed: true, saved }).enabled, false);
    assert.deepEqual(stageRule({ key: null, proposed: false, saved }), { ...saved, custom: true });
  });
});

describe("the notices' hours", () => {
  it("a moment inside them goes as it is, one before waits for 8h, one after waits for the next day's 8h", () => {
    assert.equal(inNoticeHours(iso(AT("13:00")), HOURS), iso(AT("13:00")));
    assert.equal(inNoticeHours(iso(AT("06:15")), HOURS), iso(AT("08:00")));
    assert.equal(inNoticeHours(iso(AT("20:00")), HOURS), iso(AT("08:00", 17)));
    assert.equal(inNoticeHours(iso(AT("23:59")), HOURS), iso(AT("08:00", 17)));
  });
});

describe("where a card's remarketing stands", () => {
  it("the first message waits three hours from the firm's last message", () => {
    const state = remarketingState(facts());
    assert.equal(state.state, "waiting");
    assert.equal(state.nextAt, iso(AT("13:00")));
    assert.equal(state.step, 0);
    assert.equal(state.total, 2);
    assert.equal(state.byTemplate, false);
    assert.equal(owesNow(state, iso(AT("12:59"))), false);
    assert.equal(owesNow(state, iso(AT("13:00"))), true);
    assert.equal(nextChangeAt(state), iso(AT("13:00")));
  });

  it("the second counts from the first one sent, and a moment past 20h waits for the next morning", () => {
    const state = remarketingState(
      facts({
        now: iso(AT("13:05")),
        conversation: {
          withOneJur: true,
          lastInboundAt: iso(AT("09:50")),
          lastMessageAt: iso(AT("13:00")),
          lastFromFirm: true,
        },
        marks: [{ kind: "sent", at: iso(AT("13:00")) }],
      }),
    );
    // 13:00 plus 20 h is 09:00 of the next day, inside the hours; the window closes at 09:50 of the next day.
    assert.equal(state.state, "waiting");
    assert.equal(state.step, 1);
    assert.equal(state.nextAt, iso(AT("09:00", 17)));
  });

  it("past the 24 hours a message goes only by the firm's template, else the card waits to be lost", () => {
    const late = facts({
      now: iso(AT("13:05")),
      conversation: {
        withOneJur: true,
        lastInboundAt: iso(AT("09:50")),
        lastMessageAt: iso(AT("17:00")),
        lastFromFirm: true,
      },
      marks: [{ kind: "sent", at: iso(AT("17:00")) }],
    });
    // 17:00 plus 20 h is 13:00 of the next day, after the window closed at 09:50.
    const none = remarketingState(late);
    assert.equal(none.state, "ending");
    assert.equal(none.loseAt, iso(AT("17:00", 19)));
    assert.equal(losesNow(none, iso(AT("16:59", 19))), false);
    assert.equal(losesNow(none, iso(AT("17:00", 19))), true);
    const templated = remarketingState({ ...late, window: { ...late.window, templateUsable: true } });
    assert.equal(templated.state, "waiting");
    assert.equal(templated.byTemplate, true);
  });

  it("after the last one the card is lost after the stage's while, or kept when the stage keeps it", () => {
    const marks = [
      { kind: "sent" as const, at: iso(AT("13:00")) },
      { kind: "sent" as const, at: iso(AT("09:00", 17)) },
    ];
    const conversation = {
      withOneJur: true,
      lastInboundAt: iso(AT("09:50")),
      lastMessageAt: iso(AT("09:00", 17)),
      lastFromFirm: true,
    };
    const ending = remarketingState(facts({ now: iso(AT("10:00", 17)), conversation, marks }));
    assert.equal(ending.state, "ending");
    assert.equal(ending.step, 2);
    assert.equal(ending.loseAt, iso(AT("09:00", 20)));
    const kept = remarketingState(
      facts({
        now: iso(AT("10:00", 17)),
        conversation,
        marks,
        rule: { ...facts().rule, loseAfter: null, loseReason: null },
      }),
    );
    assert.equal(kept.state, "done");
    assert.equal(nextChangeAt(kept), null);
  });

  it("the person's answer starts a new silence: what went before no longer counts", () => {
    const state = remarketingState(
      facts({
        now: iso(AT("15:00")),
        conversation: {
          withOneJur: true,
          lastInboundAt: iso(AT("14:00")),
          lastMessageAt: iso(AT("14:01")),
          lastFromFirm: true,
        },
        marks: [{ kind: "sent", at: iso(AT("13:00")) }],
      }),
    );
    assert.equal(state.state, "waiting");
    assert.equal(state.step, 0);
    assert.equal(state.nextAt, iso(AT("17:01")));
  });

  it("nothing goes while the person wrote last, a person holds the conversation or something holds it back", () => {
    assert.equal(
      remarketingState(
        facts({ conversation: { ...facts().conversation, lastFromFirm: false, lastMessageAt: iso(AT("09:50")) } }),
      ).state,
      "not_silent",
    );
    assert.equal(
      remarketingState(facts({ conversation: { ...facts().conversation, withOneJur: false } })).state,
      "team",
    );
    const holds = facts().holds;
    assert.equal(remarketingState(facts({ holds: { ...holds, optedOut: true } })).state, "opted_out");
    assert.equal(remarketingState(facts({ holds: { ...holds, meeting: true } })).state, "meeting");
    assert.equal(remarketingState(facts({ holds: { ...holds, approval: true } })).state, "approval");
    assert.equal(remarketingState(facts({ holds: { ...holds, numberActive: false } })).state, "number");
    assert.equal(
      remarketingState(facts({ rule: { enabled: false, steps: [], loseAfter: null, loseReason: null } })).state,
      "off",
    );
  });

  it("a card opened on a conversation the person never wrote in again is not silent", () => {
    const state = remarketingState(
      facts({
        card: { outcome: null, openedAt: iso(AT("09:00", 18)) },
        conversation: { ...facts().conversation },
      }),
    );
    assert.equal(state.state, "not_silent");
  });

  it("a stop holds this silence only, and a restart counts the stage's while from itself", () => {
    const stopped = remarketingState(facts({ marks: [{ kind: "stopped", at: iso(AT("10:10")) }] }));
    assert.equal(stopped.state, "stopped");
    const restarted = remarketingState(
      facts({
        now: iso(AT("11:00")),
        marks: [
          { kind: "stopped", at: iso(AT("10:10")) },
          { kind: "restarted", at: iso(AT("10:40")) },
        ],
      }),
    );
    assert.equal(restarted.state, "waiting");
    assert.equal(restarted.nextAt, iso(AT("13:40")));
    assert.equal(restarted.silenceFrom, iso(AT("10:40")));
  });

  it("a loss of OneJur's is lost until a person undoes it or acts on the card, and then it is kept", () => {
    const lost = { kind: "lost" as const, at: iso(AT("10:20")), reason: "Sem resposta" };
    assert.equal(
      remarketingState(facts({ card: { outcome: "lost", openedAt: iso(AT("09:00")) }, marks: [lost] })).state,
      "lost",
    );
    assert.equal(remarketingState(facts({ marks: [lost, { kind: "undone", at: iso(AT("10:25")) }] })).state, "kept");
    assert.equal(remarketingState(facts({ marks: [lost], personActedAt: iso(AT("10:21")) })).state, "kept");
    assert.equal(remarketingState(facts({ card: { outcome: "won", openedAt: iso(AT("09:00")) } })).state, "ended");
  });
});

describe("the rule a person writes", () => {
  it("minutes read as whole days or hours, and back", () => {
    assert.deepEqual(amountOf(4320), { amount: 3, unit: "days" });
    assert.deepEqual(amountOf(180), { amount: 3, unit: "hours" });
    assert.equal(minutesOf(2, "days"), 2880);
    assert.equal(minutesOf(0, "hours"), null);
    assert.equal(minutesOf(1.5, "hours"), null);
  });

  it("refuses more than three, none while on, a while out of range and a reason the firm does not have", () => {
    const reasons = ["Sem resposta", "Achou caro"];
    assert.equal(
      ruleProblem({ enabled: true, steps: [60, 60, 60, 60], loseAfter: null, loseReason: null }, reasons),
      "steps_many",
    );
    assert.equal(ruleProblem({ enabled: true, steps: [], loseAfter: null, loseReason: null }, reasons), "steps_none");
    assert.equal(ruleProblem({ enabled: true, steps: [30], loseAfter: null, loseReason: null }, reasons), "step_range");
    assert.equal(
      ruleProblem({ enabled: true, steps: [60], loseAfter: 200_000, loseReason: "Sem resposta" }, reasons),
      "lose_range",
    );
    assert.equal(ruleProblem({ enabled: true, steps: [60], loseAfter: 600, loseReason: "Outro" }, reasons), "reason");
    assert.equal(ruleProblem({ enabled: false, steps: [], loseAfter: null, loseReason: null }, reasons), null);
  });
});

describe("the words of a message", () => {
  it("the last one says the person may answer SAIR, once", () => {
    assert.equal(withSair("Oi.", true), `Oi. ${SAIR_LINE}`);
    assert.equal(withSair("Oi. Responda SAIR para parar.", true), "Oi. Responda SAIR para parar.");
    assert.equal(withSair("Oi.", false), "Oi.");
  });

  it("the first name, and OneJur's own words when the task's may not go", () => {
    assert.equal(firstNameOf("mARIA da silva"), "Maria");
    assert.equal(firstNameOf("5511999990000"), null);
    assert.equal(
      fallbackMessage({ step: 1, total: 2, name: "Ana Lima", missing: null }),
      "Oi, Ana. Sigo por aqui para continuarmos a nossa conversa. Quando puder, é só me responder por aqui.",
    );
    assert.equal(
      fallbackMessage({ step: 2, total: 2, name: null, missing: "Qual foi a data do voo?" }),
      `Sigo à disposição para continuar. Qual foi a data do voo? ${SAIR_LINE}`,
    );
  });
});

describe("the platform's proposal", () => {
  it("reads the settings' hours as minutes, and keeps its own when they do not hold", () => {
    assert.deepEqual(proposalOf({ hours: [3, 20], lose_hours: 72 }), PROPOSAL);
    assert.deepEqual(proposalOf({ hours: [2], lose_hours: null }), { steps: [120], loseAfter: null, loseReason: null });
    assert.deepEqual(proposalOf({ hours: [1, 2, 3, 4], lose_hours: 72 }), PROPOSAL);
    assert.deepEqual(proposalOf({ hours: [0.5], lose_hours: 72 }), PROPOSAL);
    assert.deepEqual(proposalOf(null), PROPOSAL);
    const rule = stageRule({ key: "triagem", proposed: true, saved: null }, proposalOf({ hours: [5], lose_hours: 24 }));
    assert.deepEqual(rule, { enabled: true, steps: [300], loseAfter: 1440, loseReason: "Sem resposta", custom: false });
  });
});

describe("what the worker reads", () => {
  const raw = (over: Record<string, unknown> = {}) => ({
    org_id: "o1",
    card_id: "c1",
    conversation_id: "v1",
    due: "2099-12-16T13:00:00+00:00",
    now: "2099-12-16T13:30:00.5+00:00",
    stage: { key: "novo_contato", proposed: true, saved: null },
    proposal: { hours: [3, 20], lose_hours: 72 },
    card: { outcome: null, openedAt: "2099-12-16T12:00:00+00:00", closedAt: null, current: true },
    conversation: {
      withOneJur: true,
      lastInboundAt: "2099-12-16T12:50:00+00:00",
      lastMessageAt: "2099-12-16T13:00:00+00:00",
      lastFromFirm: true,
    },
    marks: [{ kind: "sent", at: "2099-12-16T13:05:00+00:00", reason: null }],
    personActedAt: null,
    holds: { optedOut: false, meeting: false, approval: false, numberActive: true },
    window: { closesAt: "2099-12-17T12:50:00+00:00", templateUsable: false },
    hours: { from: 8, until: 20 },
    ...over,
  });

  it("resolves the stage's rule and the facts the rule reads", () => {
    const read = remarketingReadOf(raw());
    assert.ok(read);
    assert.equal(read.rule.enabled, true);
    assert.deepEqual(read.facts.rule.steps, [180, 1200]);
    assert.equal(read.facts.marks.length, 1);
    assert.equal(read.due, "2099-12-16T13:00:00+00:00");
    assert.equal(remarketingState(read.facts).state, "waiting");
  });

  it("follows only the card of the conversation's subject, and the firm's saved rule over the proposal", () => {
    const other = remarketingReadOf(raw({ card: { outcome: null, openedAt: "2099-12-16T12:00:00Z", current: false } }));
    assert.equal(other?.rule.enabled, false);
    assert.equal(remarketingState(other!.facts).state, "off");
    const saved = { enabled: false, steps: [60], loseAfter: null, loseReason: null };
    const read = remarketingReadOf(raw({ stage: { key: "novo_contato", proposed: true, saved } }));
    assert.equal(read?.rule.custom, true);
    assert.equal(read?.rule.enabled, false);
  });

  it("refuses facts that do not hold together", () => {
    assert.equal(remarketingReadOf(raw({ card_id: null })), null);
    assert.equal(remarketingReadOf(raw({ marks: [{ kind: "sent", at: "ontem" }] })), null);
    assert.equal(remarketingReadOf(raw({ marks: [{ kind: "called", at: "2099-12-16T13:05:00Z" }] })), null);
    assert.equal(remarketingReadOf("x"), null);
  });
});

describe("what the task wrote", () => {
  it("goes cleaned, refuses a promise or a price, and the last one carries the SAIR line", () => {
    assert.equal(readRemarketingOutput({ texto: " Oi " }), " Oi ");
    assert.equal(readRemarketingOutput({ texto: "" }), null);
    assert.equal(readRemarketingOutput(["x"]), null);
    assert.equal(remarketingTextOf("Oi, Maria! Sigo por aqui.", false), "Oi, Maria. Sigo por aqui.");
    assert.equal(remarketingTextOf("Oi, Maria. Sigo por aqui.", true), `Oi, Maria. Sigo por aqui. ${SAIR_LINE}`);
    assert.equal(remarketingTextOf("Garantimos que você vai ganhar a causa.", false), null);
    assert.equal(remarketingTextOf(null, false), null);
  });
});
