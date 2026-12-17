// What the home's "Deixe o escritório pronto" counts and leaves out (ready.ts): OneJur's own writing stays out of the
// firm's count, the card says nothing once no step is left, and a person's line that leads where an owed step of the
// card leads waits while the card is on the screen.
import { describe, expect, it } from "vitest";
import { firmSteps, leftOutBeside, oneJursNow, readyShows, STEPS } from "./ready.ts";

const none = { done: {}, profile_state: "waits_operation", scripts_state: "waits_profile" } as const;
const all = Object.fromEntries(STEPS.map((step) => [step, "2099-01-01T00:00:00Z"]));

describe("the firm's setup on the home", () => {
  it("counts only what the firm owes: the profile and the scripts OneJur writes are not the firm's yet", () => {
    expect(oneJursNow("perfil", none)).toBe(true);
    expect(oneJursNow("roteiros", none)).toBe(true);
    expect(firmSteps(none)).toHaveLength(STEPS.length - 2);
    const draft = { ...none, profile_state: "draft", scripts_state: "draft" } as const;
    expect(firmSteps(draft)).toHaveLength(STEPS.length);
  });

  it("is not drawn once no step is left, whether or not a case came", () => {
    expect(readyShows({ ...none, done: all })).toBe(false);
    expect(readyShows(none)).toBe(true);
  });

  it("leaves out beside it a lawyer's own lines that the step of who signs already opens, and how they file", () => {
    const out = leftOutBeside(none, true);
    expect(out).toEqual(
      expect.arrayContaining(["core.setup_signer", "core.my_bar", "core.my_whatsapp", "core.my_filing"]),
    );
    expect(leftOutBeside(none, false)).not.toContain("core.my_bar");
    const signed = { ...none, done: { assina: "x", protocolo: "x" } };
    expect(leftOutBeside(signed, true)).not.toEqual(expect.arrayContaining(["core.my_bar"]));
    expect(leftOutBeside(signed, true)).not.toContain("core.my_filing");
  });
});
