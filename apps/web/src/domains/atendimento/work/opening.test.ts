// The first answer to whoever OneJur never spoke to says who speaks for the firm (the review of 2026-12-17,
// atendimento-31), on every path of the turn: the call of a person, a referral, a refusal.
import { describe, expect, it } from "vitest";
import { assistantWho, t } from "../views/words.ts";
import { withOpening } from "./turn.ts";

const target = { firm: "Escritório Exemplo", attendant: "Clara", messages: [], onejur_spoke: false };
const opening = t("triage.opening", { who: assistantWho("Escritório Exemplo", "Clara") });

describe("the opening of the first answer", () => {
  it("opens the call of a person, a referral and a refusal with who speaks", () => {
    for (const reply of [t("turn.team"), "Obrigado por contar. O escritório não atende casos de família."]) {
      expect(withOpening(reply, target)).toBe(`${opening} ${reply}`);
    }
  });

  it("never doubles it where the answer already says who speaks, as the greeting does", () => {
    const greeting = t("turn.greeting", { who: assistantWho("Escritório Exemplo", "Clara") });
    expect(withOpening(greeting, target)).toBe(greeting);
  });

  it("says nothing more once OneJur spoke in the conversation, by the database or by the messages read", () => {
    expect(withOpening(t("turn.team"), { ...target, onejur_spoke: true })).toBe(t("turn.team"));
    const read = { ...target, onejur_spoke: undefined, messages: [{ de: "onejur" as const, texto: "Oi" }] };
    expect(withOpening(t("turn.team"), read)).toBe(t("turn.team"));
  });

  it("leaves an answer that is none as none", () => {
    expect(withOpening(null, target)).toBeNull();
  });
});
