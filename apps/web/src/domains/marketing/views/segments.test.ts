import { describe, expect, it } from "vitest";
import {
  chosenColumns,
  cleanFilters,
  filtersCount,
  filtersForArea,
  filtersOf,
  filtersProblem,
  originsFor,
  segmentCells,
  segmentFileName,
  segmentsAddressOf,
  segmentsHref,
  type SegmentArea,
} from "./segments.ts";

const AREA = "11111111-1111-4111-8111-111111111111";
const SEGMENT = "22222222-2222-4222-8222-222222222222";

const own: SegmentArea = {
  id: AREA,
  name: "Consumidor",
  own: true,
  types: [
    { key: "banco", name: "Banco" },
    { key: "telefonia", name: "Telefonia" },
  ],
};
const moduleArea: SegmentArea = {
  id: "33333333-3333-4333-8333-333333333333",
  name: "Passageiro",
  own: false,
  types: [],
};

describe("the filters of a segment", () => {
  it("keeps no empty list, no blank value and no repeated one", () => {
    expect(
      cleanFilters({ area: null, cities: [" Goiânia ", "", "Goiânia"], ufs: [], age_min: null, active: false }),
    ).toEqual({ cities: ["Goiânia"], active: false });
  });

  it("counts the filters, the area apart and the ages as one", () => {
    expect(filtersCount({ area: AREA, ufs: ["GO"], age_min: 30, age_max: 40, active: true })).toBe(3);
    expect(filtersCount({ area: AREA })).toBe(0);
  });

  it("drops what a new area does not take: the kinds of another script, the agency outside a module", () => {
    const filters = { case_types: ["banco", "outro"], origins: ["site" as const, "agency" as const] };
    expect(filtersForArea(filters, own)).toEqual({ area: AREA, case_types: ["banco"], origins: ["site"] });
    expect(filtersForArea(filters, moduleArea)).toEqual({
      area: moduleArea.id,
      case_types: [],
      origins: ["site", "agency"],
    });
    expect(filtersForArea(filters, null).origins).toEqual(["site"]);
  });

  it("offers the agency only in a module's area", () => {
    expect(originsFor(own)).not.toContain("agency");
    expect(originsFor(null)).not.toContain("agency");
    expect(originsFor(moduleArea)).toContain("agency");
  });

  it("refuses an age out of 18 to 120, a broken one and the least after the most", () => {
    expect(filtersProblem({ age_min: 18, age_max: 120 })).toBeNull();
    expect(filtersProblem({ age_min: 17 })).toBe("age_range");
    expect(filtersProblem({ age_max: 121 })).toBe("age_range");
    expect(filtersProblem({ age_min: 30.5 })).toBe("age_range");
    expect(filtersProblem({ age_min: 50, age_max: 40 })).toBe("age_range");
  });

  it("reads what the database kept, anything of another shape left out", () => {
    expect(filtersOf(null)).toEqual({});
    expect(filtersOf([1, 2])).toEqual({});
    expect(
      filtersOf({
        area: AREA,
        origins: ["site", "nada", 3],
        outcomes: ["acordo", "talvez"],
        age_min: "30",
        active: true,
      }),
    ).toEqual({ area: AREA, origins: ["site"], outcomes: ["acordo"], active: true });
  });
});

describe("the spreadsheet", () => {
  it("takes each known column once, in the order asked", () => {
    expect(chosenColumns(["email", "nome", "email", "senha"])).toEqual(["email", "nome"]);
  });

  it("names the file by the segment, with no accent nor mark, and the day", () => {
    expect(segmentFileName("Clientes de Goiás: 2099!", "2099-01-15")).toBe(
      "segmento-clientes-de-goias-2099-2099-01-15.xlsx",
    );
    expect(segmentFileName("***", "2099-01-15")).toBe("segmento-pessoas-2099-01-15.xlsx");
    const long = segmentFileName("Passageiros que voaram muitas vezes no ano passado", "2099-01-15");
    expect(long).toBe("segmento-passageiros-que-voaram-muitas-vezes-no-2099-01-15.xlsx");
  });

  it("writes the cells in the columns' order: lists joined, channels and outcomes in words, the age a number", () => {
    const say = (key: string) =>
      ({ "origin.site": "Site", "segorigin.agency": "Agência", "outcome.acordo": "Acordo" })[key] ?? "";
    expect(
      segmentCells(
        ["nome", "idade", "origem", "resultado", "cidade"],
        [
          { nome: "Ana", idade: 34, origem: ["site", "agency", "site"], resultado: ["acordo"], cidade: null },
          { nome: "Bruno", idade: null, origem: ["outro"], resultado: [], cidade: "Goiânia" },
        ],
        say,
      ),
    ).toEqual([
      ["Ana", 34, "Site, Agência", "Acordo", null],
      ["Bruno", null, "outro", null, "Goiânia"],
    ]);
  });
});

describe("the page's address", () => {
  it("reads a panel at a time and leaves out what is malformed", () => {
    expect(segmentsAddressOf({ segmento: "novo", mes: "2099-01", area: "nada" })).toEqual({
      segment: "novo",
      export: null,
      term: false,
      area: null,
      month: "2099-01",
    });
    expect(segmentsAddressOf({ exportar: SEGMENT, termo: "1" })).toMatchObject({ export: SEGMENT, term: true });
    expect(segmentsAddressOf({ segmento: "x", exportar: "y", mes: "2099-13" })).toMatchObject({
      segment: null,
      export: null,
      month: null,
    });
  });

  it("opens one panel at a time and keeps the Funil's area and month", () => {
    const address = segmentsAddressOf({ area: AREA, mes: "2099-01" });
    expect(segmentsHref(address)).toBe(`/marketing/segmentos?area=${AREA}&mes=2099-01`);
    expect(segmentsHref(address, { segment: SEGMENT, term: true })).toBe(
      `/marketing/segmentos?area=${AREA}&mes=2099-01&segmento=${SEGMENT}`,
    );
    expect(segmentsHref(segmentsAddressOf({}), { term: true })).toBe("/marketing/segmentos?termo=1");
    expect(segmentsHref(segmentsAddressOf({}))).toBe("/marketing/segmentos");
  });
});
