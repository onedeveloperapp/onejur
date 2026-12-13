import { describe, expect, it } from "vitest";
import { questionWords } from "./questions.ts";

const one = { answer_id: "q1", question: "Quando você soube do problema?" };

describe("the questions about the account in the conversation (AT-043)", () => {
  it("says how many there are once, then asks the first alone", () => {
    const words = questionWords({ asked_open: false, next: one, left: 3 }, "fresh");
    expect(words?.asked).toBe("q1");
    expect(words?.body).toContain("3 perguntas");
    expect(words?.body.endsWith(one.question)).toBe(true);
  });

  it("says nothing new while the question asked waits", () => {
    expect(questionWords({ asked_open: true, next: one, left: 2 }, "fresh")).toBeNull();
  });

  it("notes an answer and asks the next, or ends", () => {
    expect(questionWords({ asked_open: false, next: one, left: 1 }, "answered")?.body.startsWith("Anotei.")).toBe(true);
    const done = questionWords({ asked_open: false, next: null, left: 0 }, "answered");
    expect(done?.asked).toBeNull();
    expect(done?.body).toContain("relato");
  });

  it("asks again in words when what came was not a text", () => {
    const again = questionWords({ asked_open: true, next: one, left: 1 }, "again");
    expect(again?.body).toContain("mensagem escrita");
    expect(again?.asked).toBe("q1");
  });

  it("asks nothing when nothing is owed", () => {
    expect(questionWords({ asked_open: false, next: null, left: 0 }, "fresh")).toBeNull();
  });
});
