// The Radar geral's rules (parity MK-067), carried with the old ONE's test of them: only counts, never a person.
import { describe, expect, it } from "vitest";
import {
  bandOf,
  bandRanges,
  bandsOf,
  peoplePerLawyer,
  per100k,
  radarStatesOf,
  radarTotals,
  radarUfOf,
  radarView,
  radarDay,
  shadeOf,
  statesByDensity,
  type RadarState,
} from "./radar.ts";

describe("the answers read as the screen draws them", () => {
  it("keeps the states it knows and says no people where the year has none", () => {
    expect(
      radarStatesOf({
        counted_on: "2026-12-05",
        year: 2026,
        states: [
          { uf: "GO", lawyers: 57832, population: 7495033 },
          { uf: "SP", lawyers: 397140, population: null },
          { uf: "XX", lawyers: 1, population: 1 },
          { uf: "RJ", lawyers: -1, population: 1 },
          { uf: "GO", lawyers: 1, population: 1 },
          { uf: "MG", lawyers: 2, population: 3, name: "Fulano", cpf: "123.456.789-09" },
        ],
      }),
    ).toEqual({
      countedOn: "2026-12-05",
      year: 2026,
      states: [
        { uf: "GO", lawyers: 57832, population: 7495033 },
        { uf: "SP", lawyers: 397140, population: null },
        { uf: "MG", lawyers: 2, population: 3 },
      ],
    });
    expect(radarStatesOf(null)).toBeNull();
    expect(radarStatesOf({ states: "nope" })).toBeNull();
  });

  it("takes from an address only one of the 27 states", () => {
    expect(radarUfOf("go")).toBe("GO");
    expect(radarUfOf("ZZ")).toBeNull();
    expect(radarUfOf(["GO"])).toBeNull();
  });
});

describe("the numbers of a state and of the country", () => {
  const states: RadarState[] = [
    { uf: "DF", lawyers: 54866, population: 3009996 },
    { uf: "PA", lawyers: 31025, population: 8756324 },
    { uf: "GO", lawyers: 57832, population: 7495033 },
  ];

  it("divides the lawyers by the people", () => {
    expect(per100k(54866, 3009996)).toBe(1823);
    expect(peoplePerLawyer(54866, 3009996)).toBe(55);
    expect(per100k(10, null)).toBeNull();
    expect(peoplePerLawyer(0, 100)).toBeNull();
  });

  it("sums the country, or one state when it is chosen", () => {
    expect(radarTotals(states, null)).toEqual({
      lawyers: 143723,
      population: 19261353,
      per100k: 746,
      peoplePerLawyer: 134,
    });
    expect(radarTotals(states, "PA")?.per100k).toBe(354);
    expect(radarTotals(states, "SP")).toBeNull();
    expect(radarTotals([], null)).toBeNull();
  });

  it("never divides the country by the people of only some states", () => {
    const missing: RadarState[] = [...states, { uf: "SP", lawyers: 397140, population: null }];
    expect(radarTotals(missing, null)).toEqual({
      lawyers: 540863,
      population: null,
      per100k: null,
      peoplePerLawyer: null,
    });
  });

  it("orders the states from the most lawyers per person, a state without its people last", () => {
    const ordered = statesByDensity([...states, { uf: "AC", lawyers: 4248, population: null }]);
    expect(ordered.map((state) => [state.uf, state.per100k])).toEqual([
      ["DF", 1823],
      ["GO", 772],
      ["PA", 354],
      ["AC", null],
    ]);
  });
});

describe("the bands a map paints", () => {
  // The lawyers per 100 thousand people of the 27 states on the dev database, 2026-12-05.
  const density = [
    1823, 953, 910, 860, 813, 772, 710, 702, 701, 682, 680, 667, 661, 609, 574, 561, 546, 514, 512, 494, 478, 461, 448,
    411, 399, 379, 354,
  ];

  it("splits the states into bands of about as many each, at round numbers", () => {
    const breaks = bandsOf(density, 5, 10);
    expect(breaks).toEqual([460, 540, 680, 770]);
    expect(bandRanges(breaks)).toEqual([
      { from: null, to: 459 },
      { from: 460, to: 539 },
      { from: 540, to: 679 },
      { from: 680, to: 769 },
      { from: 770, to: null },
    ]);
    expect(bandOf(354, breaks)).toBe(0);
    expect(bandOf(460, breaks)).toBe(1);
    expect(bandOf(1823, breaks)).toBe(4);
  });

  it("never draws an empty band nor repeats a break", () => {
    expect(bandsOf([80, 80, 80, 80], 4, 1)).toEqual([]);
    expect(bandsOf([69, 69, 77, 79, 80, 80, 83, 83, 85, 86, 86, 88], 4, 1)).toEqual([79, 83, 86]);
    expect(bandsOf([5], 4, 1)).toEqual([]);
  });

  it("keeps the darkest shade for the top band, however many bands there are", () => {
    expect(shadeOf(0, 5, 5)).toBe(0);
    expect(shadeOf(4, 5, 5)).toBe(4);
    expect(shadeOf(0, 4, 5)).toBe(1);
    expect(shadeOf(3, 4, 5)).toBe(4);
    expect(shadeOf(0, 1, 5)).toBe(4);
  });
});

describe("what the Radar draws", () => {
  const read = {
    countedOn: "2099-01-02",
    year: 2099,
    states: [
      { uf: "DF", lawyers: 54866, population: 3009996 },
      { uf: "PA", lawyers: 31025, population: 8756324 },
      { uf: "GO", lawyers: 57832, population: 7495033 },
      { uf: "AC", lawyers: 4248, population: null },
    ] satisfies RadarState[],
  };

  it("paints the top band darkest, a state with no people in grey, and names the extremes", () => {
    const view = radarView(read, null);
    expect(view.rows.map((row) => row.uf)).toEqual(["DF", "GO", "PA", "AC"]);
    expect(view.shadeOf.DF).toBe(4);
    expect(view.shadeOf.AC).toBeNull();
    expect(view.someUnestimated).toBe(true);
    expect(view.legend.at(-1)?.shade).toBe(4);
    expect(view.extremes?.top.uf).toBe("DF");
    expect(view.extremes?.bottom.uf).toBe("PA");
    expect(view.totals?.per100k).toBeNull();
  });

  it("gives a chosen state's numbers, and none for a state not counted", () => {
    expect(radarView(read, "GO").totals?.per100k).toBe(772);
    expect(radarView(read, "SP").totals).toBeNull();
  });

  it("draws no band before the people are read", () => {
    const view = radarView({ countedOn: null, year: null, states: [{ uf: "GO", lawyers: 1, population: null }] }, null);
    expect(view.legend).toEqual([]);
    expect(view.extremes).toBeNull();
  });

  it("says a day as a person reads it", () => {
    expect(radarDay("2099-01-02")).toBe("02/01/2099");
    expect(radarDay(null)).toBeNull();
  });
});
