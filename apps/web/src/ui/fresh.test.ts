// What changed a moment ago (parity PL-025): only a part present before and after, with another state, is a change;
// a mark lasts six seconds.
import { describe, expect, it } from "vitest";
import { changedKeys, FRESH_MS, stillFresh } from "./fresh.ts";

describe("what changed a moment ago", () => {
  it("is a part whose state changed, never one that appeared or left", () => {
    expect(changedKeys({ a: "writing", b: "draft", c: "x" }, { a: "draft", b: "draft", d: "y" })).toEqual(["a"]);
  });
  it("stays marked for six seconds", () => {
    expect(stillFresh({ a: 1_000, b: 4_000 }, 1_000 + FRESH_MS)).toEqual({ b: 4_000 });
    expect(stillFresh({ a: 1_000 }, 1_000 + FRESH_MS - 1)).toEqual({ a: 1_000 });
  });
});
