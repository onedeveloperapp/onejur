import { describe, expect, it } from "vitest";
import messages from "../messages.pt-BR.json" with { type: "json" };
import {
  amountWords,
  lineWords,
  momentOf,
  remarketingAddressOf,
  remarketingHref,
  remarketingLine,
  ruleOfStage,
  sinceWords,
  stepsWords,
} from "./remarketing.ts";
import type { RemarketingStageRead, RemarketingView } from "./types.ts";

const AREA = "11111111-1111-4111-8111-111111111111";
const STAGE = "33333333-3333-4333-8333-333333333333";
// 2099-01-15, 09:00 in Brasília.
const NOW = new Date("2099-01-15T12:00:00Z");

const say = (key: string, values: Record<string, string | number> = {}) =>
  ((messages as Record<string, string>)[key] ?? key).replace(/\{(\w+)\}/gu, (_, name: string) =>
    String(values[name] ?? `{${name}}`),
  );

const view = (change: Partial<RemarketingView> = {}): RemarketingView => ({
  state: "waiting",
  step: 1,
  total: 2,
  next_at: "2099-01-16T11:00:00Z",
  lose_at: null,
  reason: null,
  undoable: false,
  ...change,
});

const stage = (change: Partial<RemarketingStageRead> = {}): RemarketingStageRead => ({
  id: STAGE,
  key: null,
  name: "Interessado",
  proposed: false,
  saved: null,
  by: null,
  at: null,
  live: 0,
  ...change,
});

describe("a moment said in Brasília", () => {
  it("says today, tomorrow or the day, and the hour with its minutes only when they are not zero", () => {
    expect(momentOf("2099-01-15T17:00:00Z", NOW)).toEqual({ key: "when.today", day: "15/01", hour: "14h" });
    expect(momentOf("2099-01-16T11:30:00Z", NOW)).toEqual({ key: "when.tomorrow", day: "16/01", hour: "8h30" });
    expect(momentOf("2099-01-20T23:00:00Z", NOW)).toEqual({ key: "when.day", day: "20/01", hour: "20h" });
  });

  it("reads the day by Brasília's clock, not the server's: 01:00 UTC is still the evening before", () => {
    expect(momentOf("2099-01-16T01:00:00Z", NOW)?.key).toBe("when.today");
  });

  it("says nothing of a moment it cannot read", () => {
    expect(momentOf("not a moment", NOW)).toBeNull();
  });
});

describe("the line of a card's remarketing", () => {
  it("says the message that went and when the next goes", () => {
    const line = remarketingLine(view(), NOW);
    expect(lineWords(line, say)).toBe("Mensagem 1 de 2 · a próxima amanhã às 8h");
  });

  it("says the first message only in the list of who is in remarketing, never on the board", () => {
    expect(remarketingLine(view({ step: 0 }), NOW)).toBeNull();
    expect(lineWords(remarketingLine(view({ step: 0 }), NOW, true), say)).toBe("A primeira mensagem amanhã às 8h");
  });

  it("says when a card is lost once every message went, or with none sent", () => {
    const ending = view({ state: "ending", step: 2, next_at: null, lose_at: "2099-01-15T20:00:00Z" });
    expect(lineWords(remarketingLine(ending, NOW), say)).toBe("2 mensagens enviadas · vai para Perdido hoje às 17h");
    // Past the 24 hours the second never goes: the line says what went, never "1 de 2".
    const one = view({ state: "ending", step: 1, next_at: null, lose_at: "2099-01-19T17:54:00Z" });
    expect(lineWords(remarketingLine(one, NOW), say)).toBe("1 mensagem enviada · vai para Perdido em 19/01 às 14h54");
    const none = view({ state: "ending", step: 0, next_at: null, lose_at: "2099-01-15T20:00:00Z" });
    expect(lineWords(remarketingLine(none, NOW), say)).toBe("Sem resposta · vai para Perdido hoje às 17h");
  });

  it("says a stop, a loss for the silence with how many went, and a loss undone", () => {
    expect(lineWords(remarketingLine(view({ state: "stopped" }), NOW), say)).toBe("Remarketing parado");
    expect(lineWords(remarketingLine(view({ state: "lost", step: 2 }), NOW), say)).toBe(
      "Perdido pelo silêncio depois de 2 mensagens",
    );
    expect(lineWords(remarketingLine(view({ state: "lost", step: 1 }), NOW), say)).toBe(
      "Perdido pelo silêncio depois de 1 mensagem",
    );
    // Past the 24 hours nothing goes, so a card may be lost with no message sent.
    expect(lineWords(remarketingLine(view({ state: "lost", step: 0 }), NOW), say)).toBe("Perdido pelo silêncio");
    expect(lineWords(remarketingLine(view({ state: "kept" }), NOW), say)).toBe("Perda pelo silêncio desfeita");
  });

  it("has nothing to say with no remarketing, nor in the states a person does not act on", () => {
    expect(remarketingLine(null, NOW)).toBeNull();
    for (const state of ["off", "team", "not_silent", "opted_out", "approval", "number", "done", "ended"] as const) {
      expect(remarketingLine(view({ state }), NOW)).toBeNull();
    }
    expect(remarketingLine(view({ next_at: null }), NOW)).toBeNull();
  });
});

describe("a stage's rule in words", () => {
  it("says a while in hours, a day or days", () => {
    expect(amountWords(180, say)).toBe("3 h");
    expect(amountWords(1440, say)).toBe("1 dia");
    expect(amountWords(4320, say)).toBe("3 dias");
  });

  it("says how long since a moment, and nothing of a moment to come", () => {
    expect(sinceWords("2099-01-15T11:40:00Z", NOW, say)).toBe("20 min");
    expect(sinceWords("2099-01-15T11:59:50Z", NOW, say)).toBe("1 min");
    expect(sinceWords("2099-01-15T09:00:00Z", NOW, say)).toBe("3 h");
    expect(sinceWords("2099-01-13T12:00:00Z", NOW, say)).toBe("2 dias");
    expect(sinceWords("2099-01-15T13:00:00Z", NOW, say)).toBeNull();
  });

  it("lists the whiles as a sentence does", () => {
    expect(stepsWords([180], say)).toBe("3 h");
    expect(stepsWords([180, 1200], say)).toBe("3 h e de 20 h");
    expect(stepsWords([60, 180, 1440], say)).toBe("1 h, de 3 h e de 1 dia");
  });

  it("gives OneJur's own stage of an area with a script the platform's proposal until the firm saves its own", () => {
    const proposal = { hours: [3, 20], lose_hours: 72, lose_reason: "Sem resposta" };
    const proposed = ruleOfStage(stage({ key: "triagem", proposed: true }), proposal);
    expect(proposed).toMatchObject({ enabled: true, steps: [180, 1200], loseAfter: 4320, custom: false });
    const saved = ruleOfStage(
      stage({
        key: "triagem",
        proposed: true,
        saved: { enabled: false, steps: [], loseAfter: null, loseReason: null },
      }),
      proposal,
    );
    expect(saved).toMatchObject({ enabled: false, custom: true });
  });

  it("keeps the firm's own stage off until the firm turns it on", () => {
    expect(ruleOfStage(stage(), null)).toMatchObject({ enabled: false, custom: false });
  });
});

describe("the Remarketing's address", () => {
  it("reads the area, the month and a stage's panel, leaving out what is malformed", () => {
    expect(remarketingAddressOf({ area: AREA, mes: "2099-01", etapa: STAGE })).toEqual({
      area: AREA,
      month: "2099-01",
      stage: STAGE,
    });
    expect(remarketingAddressOf({ area: "x", mes: "2099-13", etapa: ["y"] })).toEqual({
      area: null,
      month: null,
      stage: null,
    });
  });

  it("writes the address with a change, the panel closed unless asked", () => {
    const here = { area: AREA, month: "2099-01", stage: null };
    expect(remarketingHref(here)).toBe(`/marketing/remarketing?area=${AREA}&mes=2099-01`);
    expect(remarketingHref(here, { stage: STAGE })).toBe(
      `/marketing/remarketing?area=${AREA}&mes=2099-01&etapa=${STAGE}`,
    );
    expect(remarketingHref({ area: null, month: null, stage: null })).toBe("/marketing/remarketing");
  });
});
