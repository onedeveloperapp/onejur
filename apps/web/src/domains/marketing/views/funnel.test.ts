import { describe, expect, it } from "vitest";
import {
  cardAct,
  cardLine,
  centsOf,
  columnOf,
  funnelAddressOf,
  funnelHref,
  monthName,
  recentMonths,
  valueText,
} from "./funnel.ts";
import type { FunnelCardView } from "./types.ts";

const AREA = "11111111-1111-4111-8111-111111111111";
const CARD = "22222222-2222-4222-8222-222222222222";

const card = (change: Partial<FunnelCardView> = {}): FunnelCardView => ({
  id: CARD,
  stage_id: "s2",
  outcome: null,
  name: "Maria Exemplo Teste",
  wa_end: "0001",
  case_type: null,
  origin: "organic",
  origin_detail: null,
  value_cents: null,
  value_by: null,
  lost_reason: null,
  opened_at: "2099-01-02T12:00:00Z",
  stage_at: "2099-01-02T12:00:00Z",
  closed_at: null,
  conversation_id: "c1",
  case_id: null,
  case_number: null,
  with_one: true,
  with: null,
  last_at: "2099-01-02T12:00:00Z",
  last_direction: "out",
  alone: true,
  held_by_person: false,
  suggested: null,
  moved: null,
  followup: null,
  ...change,
});

describe("a value typed in reais", () => {
  it("reads the ways people write an amount", () => {
    expect(centsOf("1.500")).toBe(150_000);
    expect(centsOf("1500,5")).toBe(150_050);
    expect(centsOf("R$ 2.000,00")).toBe(200_000);
    expect(centsOf("  ")).toBeNull();
  });
  it("refuses what is not an amount", () => {
    expect(centsOf("dois mil")).toBeUndefined();
    expect(centsOf("1,500.00")).toBeUndefined();
    expect(centsOf("-10")).toBeUndefined();
  });
  it("gives a field the value back as it is typed", () => {
    expect(valueText(150_050)).toBe("1500,50");
    expect(valueText(null)).toBe("");
  });
});

describe("the page's address", () => {
  it("keeps the area and the month, and leaves out what is malformed", () => {
    const address = funnelAddressOf({ area: AREA, mes: "2099-01", cartao: "x", etapas: "1" });
    expect(address).toEqual({ area: AREA, month: "2099-01", card: null, stages: true });
    expect(funnelAddressOf({ mes: "2099-13" }).month).toBeNull();
  });
  it("opens a card's panel on the same board, and closes it", () => {
    const address = funnelAddressOf({ area: AREA, mes: "2099-01" });
    expect(funnelHref(address, { card: CARD })).toBe(`/marketing/funil?area=${AREA}&mes=2099-01&cartao=${CARD}`);
    expect(funnelHref({ ...address, card: CARD }, { card: null })).toBe(`/marketing/funil?area=${AREA}&mes=2099-01`);
    expect(funnelHref({ area: null, month: null, card: null, stages: false })).toBe("/marketing/funil");
  });
});

describe("the months a person picks", () => {
  it("counts back across the year", () => {
    expect(recentMonths("2099-02-15", 4)).toEqual(["2099-02", "2099-01", "2098-12", "2098-11"]);
  });
  it("names a month as people say it", () => {
    expect(monthName("2099-01")).toBe("janeiro de 2099");
    expect(monthName("2099-12-01")).toBe("dezembro de 2099");
  });
});

describe("what a card says and asks", () => {
  const names = (id: string) => ({ s3: "Reunião marcada" })[id] ?? null;
  it("puts a card in its stage while open, else where it ended", () => {
    expect(columnOf(card())).toBe("s2");
    expect(columnOf(card({ outcome: "won" }))).toBe("won");
  });
  it("says a suggestion before anything else, and asks a person to answer it", () => {
    const suggested = card({ suggested: { stage_id: "s3", excerpt: "Quinta às 15h.", at: "2099-01-02T12:00:00Z" } });
    expect(cardLine(suggested, names)).toEqual({ key: "card.suggested", stage: "Reunião marcada" });
    expect(cardAct(suggested, "s1", true)).toBe("answer");
    expect(cardAct(suggested, "s1", false)).toBeNull();
  });
  it("shows what OneJur read while the move can be undone, cut on the card", () => {
    const read = card({
      moved: { how: "reading", by: null, by_one: true, from: "s1", excerpt: "a ".repeat(100), at: "x", undoable: true },
    });
    const line = cardLine(read, names);
    expect(line?.key).toBe("card.read");
    expect(line && "excerpt" in line ? line.excerpt.length : 0).toBeLessThanOrEqual(120);
    expect(cardAct(read, "s1", true)).toBe("undo");
  });
  it("says who the conversation waits for", () => {
    expect(cardLine(card({ last_direction: "in" }), names)).toEqual({ key: "card.wrote_one" });
    expect(cardLine(card({ last_direction: "in", with_one: false }), names)).toEqual({ key: "card.wrote" });
    expect(cardLine(card({ with_one: false, with: "Ana" }), names)).toEqual({ key: "card.with", who: "Ana" });
  });
  it("asks the value only past the first stage, and never of a card that ended", () => {
    expect(cardAct(card(), "s1", true)).toBe("value");
    expect(cardAct(card({ stage_id: "s1" }), "s1", true)).toBeNull();
    expect(cardAct(card({ outcome: "lost" }), "s1", true)).toBeNull();
    expect(cardLine(card({ outcome: "won", case_number: 7 }), names)).toEqual({ key: "card.case", number: 7 });
  });
});
