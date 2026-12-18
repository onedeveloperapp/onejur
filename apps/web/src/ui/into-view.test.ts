import { describe, expect, it } from "vitest";
import { anchorOf } from "./into-view.tsx";

describe("the anchor an address names", () => {
  it("reads the card's id, decoded, and nothing from an address that names none or cannot be read", () => {
    expect(anchorOf("#indicacoes")).toBe("indicacoes");
    expect(anchorOf("#do%20documento")).toBe("do documento");
    expect(anchorOf("")).toBeNull();
    expect(anchorOf("#")).toBeNull();
    expect(anchorOf("#%E0%A4%A")).toBeNull();
  });
});
