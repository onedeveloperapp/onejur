import { describe, expect, it } from "vitest";
import { parseProse } from "./prose.tsx";

describe("a long text in plain marks", () => {
  it("reads headings, paragraphs and lists", () => {
    expect(
      parseProse("## 1. O que é\r\n\r\nUma linha\nque segue.\n\n- um\n- dois\n\n1. antes\n2. depois\n\nFim."),
    ).toEqual([
      { kind: "h2", text: "1. O que é" },
      { kind: "p", text: "Uma linha que segue." },
      { kind: "ul", items: ["um", "dois"] },
      { kind: "ol", items: ["antes", "depois"] },
      { kind: "p", text: "Fim." },
    ]);
  });

  it("leaves what it does not know as it was typed", () => {
    expect(parseProse("<script>alert(1)</script>")).toEqual([{ kind: "p", text: "<script>alert(1)</script>" }]);
    expect(parseProse("   ")).toEqual([]);
  });
});
