import { describe, expect, it } from "vitest";
import type { CostChoiceItem } from "./cost-channels.tsx";
import { type CostKey, costKey, type GivenHere, panelLists } from "./cost-panel.ts";

const cost = (id: string, over: Partial<CostChoiceItem> = {}): CostChoiceItem => ({
  kind: "entry",
  id,
  row: `row-${id}`,
  title: `Fornecedor Exemplo ${id}`,
  line: "Pago em 10/11/2026",
  amount: "R$ 100,00",
  why: "O OneJur propõe Anúncio.",
  proposed: "ads",
  channel: null,
  done: null,
  ...over,
});

const confirmedNow = (channel: string) => `${channel} · confirmado agora`;
const none: ReadonlyMap<CostKey, GivenHere> = new Map();

describe("panelLists", () => {
  it("lists what waits, and confirms only what OneJur proposed with its row", () => {
    const waiting = [cost("a"), cost("b", { proposed: null, why: null }), cost("c", { row: null })];
    const lists = panelLists({ opened: waiting, waiting, done: [], given: none, confirmedNow });
    expect(lists.open.map((item) => item.id)).toEqual(["a", "b", "c"]);
    expect(lists.proposed.map((item) => item.id)).toEqual(["a"]);
  });

  it("keeps a cost confirmed while open where it was, filled in by the server's read", () => {
    const opened = [cost("a"), cost("b")];
    const read = cost("a", { channel: "ads", done: "Anúncio · confirmado por Helena Prado Exemplo em 16/12/2026" });
    const lists = panelLists({ opened, waiting: [cost("b")], done: [read], given: none, confirmedNow });
    expect(lists.waiting.map((item) => item.id)).toEqual(["a", "b"]);
    expect(lists.waiting[0]).toBe(read);
    expect(lists.done).toEqual([]);
    expect(lists.open.map((item) => item.id)).toEqual(["b"]);
  });

  it("counts as given a cost the read of the period leaves out once confirmed", () => {
    // A cost of the month before waits in the panel; confirmed, the period's read lists it in neither list.
    const before = cost("antes", { line: "Pago em 20/10/2026" });
    const given = new Map<CostKey, GivenHere>([[costKey(before), { channel: "ads", all: true }]]);
    const lists = panelLists({ opened: [before], waiting: [], done: [], given, confirmedNow });
    expect(lists.open).toEqual([]);
    expect(lists.proposed).toEqual([]);
    expect(lists.waiting[0]).toMatchObject({ channel: "ads", done: "ads · confirmado agora" });
  });

  it("leaves the line of a cost given by its own choice to the choice", () => {
    const before = cost("antes");
    const given = new Map<CostKey, GivenHere>([[costKey(before), { channel: "organic", all: false }]]);
    const lists = panelLists({ opened: [before], waiting: [], done: [], given, confirmedNow });
    expect(lists.waiting[0]).toMatchObject({ channel: "organic", done: null });
  });

  it("takes the server's channel over the one given here, and lists what arrived since", () => {
    const a = cost("a");
    const given = new Map<CostKey, GivenHere>([[costKey(a), { channel: "ads", all: true }]]);
    const read = cost("a", { channel: "general", done: "Geral · escolhido por Rafael Exemplo em 16/12/2026" });
    const lists = panelLists({ opened: [a], waiting: [cost("novo")], done: [read], given, confirmedNow });
    expect(lists.waiting.map((item) => [item.id, item.channel])).toEqual([
      ["a", "general"],
      ["novo", null],
    ]);
    expect(lists.proposed.map((item) => item.id)).toEqual(["novo"]);
  });

  it("keeps a cost the period had with its channel in the list of those done", () => {
    const old = cost("feito", { channel: "general", done: "Geral · escolhido em 02/12/2026" });
    const lists = panelLists({ opened: [], waiting: [], done: [old], given: none, confirmedNow });
    expect(lists.done).toEqual([old]);
    expect(lists.waiting).toEqual([]);
  });
});
