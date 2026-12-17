import { describe, expect, it } from "vitest";
import { commonWay, offeredWays, shownWay, type Way } from "./ways.ts";

const pje = { screenWays: ["browser", "extension"], chosen: null as Way | null };
const projudi = { screenWays: ["extension"], chosen: null as Way | null };
const all: Way[] = ["browser", "extension", "hand"];

describe("the person's way in the courts' systems", () => {
  it("is by hand for every system while none was saved, and the most saved one after", () => {
    expect(commonWay([pje, projudi])).toBe("hand");
    expect(
      commonWay([
        { ...pje, chosen: "browser" },
        { ...projudi, chosen: "extension" },
        { ...pje, chosen: "browser" },
      ]),
    ).toBe("browser");
  });

  it("follows the way for every system where the system offers it, and by hand where it does not", () => {
    const every = { way: "browser" as Way, changed: true };
    expect(shownWay(pje, undefined, all, every)).toBe("browser");
    expect(shownWay(projudi, undefined, all, every)).toBe("hand");
  });

  it("keeps what was saved for one system until the way for every system changes on screen", () => {
    const saved = { ...pje, chosen: "extension" as Way };
    expect(shownWay(saved, undefined, all, { way: "browser", changed: false })).toBe("extension");
    expect(shownWay(saved, undefined, all, { way: "browser", changed: true })).toBe("browser");
    expect(shownWay(saved, "hand", all, { way: "browser", changed: true })).toBe("hand");
  });

  it("never shows a way the firm no longer allows", () => {
    expect(offeredWays(pje, ["hand"])).toEqual(["hand"]);
    expect(shownWay({ ...pje, chosen: "browser" }, undefined, ["hand"])).toBe("hand");
  });
});
