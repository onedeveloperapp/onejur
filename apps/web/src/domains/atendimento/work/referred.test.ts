// Who the person said referred the firm (parity MK-033): the name the reading of the subject wrote, on one line, kept
// only when it names somebody.
import { describe, expect, it } from "vitest";
import { referredName } from "./turn.ts";

describe("referredName", () => {
  it("keeps the name the person gave, on one line", () => {
    expect(referredName("  Maria   Souza ")).toBe("Maria Souza");
    expect(referredName("João\nSouza")).toBe("João Souza");
    expect(referredName("Ana")).toBe("Ana");
  });

  it("names nobody with no letter, a mark of the masking, or a length out of bounds", () => {
    expect(referredName("")).toBeNull();
    expect(referredName("A")).toBeNull();
    expect(referredName("123")).toBeNull();
    expect(referredName("[nome 1]")).toBeNull();
    expect(referredName("a [nome 2]")).toBeNull();
    expect(referredName("x".repeat(121))).toBeNull();
  });
});
