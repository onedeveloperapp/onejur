// The firm's numbers as pure functions (parity TR-051), carried with ONE's own tests: every lawsuit here is invented.
import { describe, expect, it } from "vitest";
import {
  claimsOf,
  claimStats,
  cohorts,
  groupStats,
  isDimension,
  median,
  medianInterval,
  numbersSheet,
  quartiles,
  readLawsuitRows,
  readMargins,
  rowsOfGroup,
  statsOf,
  winsProjection,
  withinPeriod,
} from "./numeros.ts";

const row = (id: string, fields: Record<string, unknown>) => ({
  id,
  case_id: `c-${id}`,
  case_number: 1,
  cnj: "",
  area_id: "area-consumidor",
  area: "Consumidor",
  court: "TJGO",
  comarca: "Goiânia",
  kind: "juizado",
  filed_on: "2026-03-01",
  opened_on: "2026-02-20",
  result: null,
  judged_on: null,
  judged_checked: true,
  value_cents: null,
  settled: false,
  final: false,
  paid_on: null,
  closed: false,
  unchecked: 0,
  is_test: false,
  ...fields,
});

const rows = readLawsuitRows([
  row("1", { result: "procedente", judged_on: "2026-06-01", value_cents: 500000 }),
  row("2", { result: "procedente", judged_on: "2026-06-11", value_cents: 300000 }),
  row("3", { result: "parcial", judged_on: "2026-07-01", value_cents: 200000 }),
  row("4", { result: "improcedente", judged_on: "2026-07-11", judged_checked: false, unchecked: 1 }),
  row("5", { result: "procedente", judged_on: "2026-05-01", value_cents: 400000, court: "TJSP" }),
  row("6", {
    result: "procedente",
    judged_on: "2026-08-01",
    value_cents: 600000,
    filed_on: "2026-04-01",
    paid_on: "2026-09-01",
    final: true,
  }),
]);

describe("the firm's numbers", () => {
  it("never averages fewer than five", () => {
    expect(median([1, 2, 3, 4])).toBeNull();
    expect(median([5, 1, 3, 2, 4])).toBe(3);
  });

  it("counts a number from its own list, with its sample", () => {
    const all = statsOf("", rows, false);
    expect(all.lawsuits).toBe(6);
    expect(all.judged).toBe(6);
    expect(all.successRate).toBeCloseTo(5 / 6);
    expect(all.valuePerClaimant).toBe(400000);
    expect(all.unchecked).toBe(1);
    expect(all.ids).toEqual(["1", "2", "3", "4", "5", "6"]);
  });

  it("leaves out what nobody checked when asked, and the rate with it below the sample", () => {
    const checked = statsOf("", rows, true);
    expect(checked.judged).toBe(5);
    expect(checked.successRate).toBe(1);
  });

  it("groups by a dimension, the largest group first, each with its lawsuits", () => {
    const groups = groupStats(rows, "court", false);
    expect(groups.map((group) => [group.key, group.lawsuits])).toEqual([
      ["TJGO", 5],
      ["TJSP", 1],
    ]);
    expect(groups[1]!.successRate).toBeNull();
    expect(rowsOfGroup(rows, "court", "TJSP").map((item) => item.id)).toEqual(["5"]);
  });

  it("reads the cohorts by the month of the filing", () => {
    const list = cohorts(rows, false);
    expect(list.map((cohort) => [cohort.month, cohort.filed, cohort.paid, cohort.lost])).toEqual([
      ["2026-04", 1, 1, 0],
      ["2026-03", 5, 0, 1],
    ]);
    expect(withinPeriod(rows, "2026-04-01", null).map((item) => item.id)).toEqual(["6"]);
  });

  it("offers only the general dimensions: never a module's", () => {
    expect(isDimension("court")).toBe(true);
    expect(isDimension("airline")).toBe(false);
    expect(isDimension("incident")).toBe(false);
  });

  it("leaves out a row with no id or no day of filing", () => {
    expect(readLawsuitRows([{ id: "x" }, { filed_on: "2026-01-01" }, null, "x"])).toEqual([]);
    expect(readLawsuitRows(null)).toEqual([]);
  });
});

describe("the unit and the projection of judgments", () => {
  // Five lawsuits of TJGO judged 92 days after filing, four won: a rate of 80 percent.
  const judged = [1, 2, 3, 4, 5].map((n) =>
    row(`j${n}`, {
      filed_on: "2026-01-01",
      result: n === 5 ? "improcedente" : "procedente",
      judged_on: "2026-04-03",
      unit: "1º Juizado Especial Cível",
    }),
  );
  const waiting = [
    row("w1", { filed_on: "2026-09-15" }),
    row("w2", { filed_on: "2026-07-01" }),
    row("w3", { filed_on: "2026-10-01", court: "TJSP" }),
    row("w4", { filed_on: "2026-09-20", settled: true }),
  ];
  const lawsuits = readLawsuitRows([...judged, ...waiting]);

  it("groups by the unit the court records", () => {
    const groups = groupStats(lawsuits, "unit", false);
    expect(groups.map((group) => [group.key, group.lawsuits])).toEqual([
      ["1º Juizado Especial Cível", 5],
      ["", 4],
    ]);
  });

  it("expects each waiting judgment the court's median days after its filing, won by the court's rate", () => {
    const projection = winsProjection(lawsuits, false, "2026-11-10", 3);
    // w2 was due in October and counts in this month; w1 is due in December.
    expect(projection.months).toEqual([
      { month: "2026-11", judgments: 1, wins: 0.8 },
      { month: "2026-12", judgments: 1, wins: 0.8 },
      { month: "2027-01", judgments: 0, wins: 0 },
    ]);
    // TJSP has no judged lawsuit of the firm to project from; a settled lawsuit waits for nothing.
    expect(projection.unprojected).toBe(1);
  });
});

describe("the result of each claim, over the judgments", () => {
  const morals = (cents: number, perClaimant = false) => ({
    claim: "danos_morais",
    result: "concedido",
    cents,
    perClaimant,
  });
  const judged = readLawsuitRows([
    row("m1", { result: "procedente", judged_on: "2026-06-01", claims: [morals(500000, true)] }),
    row("m2", { result: "procedente", judged_on: "2026-06-02", claims: [morals(600000)], claimants: 2 }),
    row("m3", {
      result: "parcial",
      judged_on: "2026-06-03",
      claims: [morals(400000, true), { claim: "danos_materiais", result: "negado", cents: null, perClaimant: false }],
    }),
    row("m4", { result: "parcial", judged_on: "2026-06-04", claims: [morals(200000, true)] }),
    row("m5", {
      result: "improcedente",
      judged_on: "2026-06-05",
      claims: [{ claim: "danos_morais", result: "negado", cents: null, perClaimant: false }],
    }),
    row("m6", { result: "procedente", judged_on: "2026-06-06", claims: [morals(800000, true)] }),
    // Not judged: its claims count for nothing.
    row("m7", { claims: [morals(900000, true)] }),
  ]);

  it("says how often each claim was granted and its median value per claimant, never of fewer than five", () => {
    const stats = claimStats(judged, false);
    expect(stats.map((item) => item.claim)).toEqual(["danos_morais", "danos_materiais"]);
    const [moral, material] = stats;
    expect([moral!.decided, moral!.granted, moral!.grantRate]).toEqual([6, 5, 5 / 6]);
    // 5.000, 3.000 (6.000 for two claimants), 4.000, 2.000, 8.000: the median is 4.000.
    expect(moral!.valuePerClaimant).toBe(400000);
    expect([material!.decided, material!.granted, material!.grantRate, material!.valuePerClaimant]).toEqual([
      1,
      0,
      null,
      null,
    ]);
  });

  it("leaves out a judgment nobody checked when asked", () => {
    const unchecked = readLawsuitRows([
      row("u1", { result: "procedente", judged_on: "2026-06-01", judged_checked: false, claims: [morals(100000)] }),
    ]);
    expect(claimStats(unchecked, true)).toEqual([]);
    expect(claimStats(unchecked, false)[0]!.decided).toBe(1);
  });

  it("reads a claim as the facts keep it, and nothing that is not one", () => {
    expect(
      claimsOf([
        { claim: "outro", result: "concedido" },
        { claim: "restituicao", result: "talvez" },
      ]),
    ).toEqual([]);
    expect(claimsOf([{ claim: "restituicao", result: "concedido", cents: "1500", per_claimant: true }])).toEqual([
      { claim: "restituicao", result: "concedido", cents: 1500, perClaimant: true },
    ]);
  });
});

describe("the margins, the settlements and the lawyers", () => {
  it("gives the middle half of a list, and nothing of fewer than five", () => {
    expect(quartiles([10, 20, 30, 40])).toBeNull();
    expect(quartiles([10, 20, 30, 40, 50])).toEqual({ low: 20, median: 30, high: 40 });
  });

  it("gives the margin of a median at 95% only where the sample holds its ranks", () => {
    expect(medianInterval([1, 2, 3, 4, 5])).toBeNull();
    // Six to eight lawsuits: the margin is the whole sample.
    expect(medianInterval([90, 100, 110, 120, 130, 140])).toEqual({ low: 90, high: 140 });
    // Twenty: the sixth and the fifteenth.
    const twenty = Array.from({ length: 20 }, (_, index) => (index + 1) * 10);
    expect(medianInterval(twenty)).toEqual({ low: 60, high: 150 });
  });

  it("says the range of the settlements per claimant and the margin of the days to the judgment", () => {
    const settled = readLawsuitRows([
      row("s1", { settled: true, settled_cents: 300000, claimants: 1 }),
      row("s2", { settled: true, settled_cents: 800000, claimants: 2 }),
      row("s3", { settled: true, settled_cents: 500000, claimants: 1 }),
      row("s4", { settled: true, settled_cents: 600000, claimants: 1 }),
      row("s5", { settled: true, settled_cents: 700000, claimants: 1 }),
      row("s6", { settled: true, settled_cents: null }),
      ...[30, 60, 90, 120, 150, 180].map((late, index) =>
        row(`j${index}`, {
          result: "procedente",
          judged_on: new Date(Date.parse("2026-03-01T12:00:00Z") + late * 86_400_000).toISOString().slice(0, 10),
        }),
      ),
    ]);
    const stats = statsOf("TJGO", settled, false);
    // A settlement with no value recorded is no part of the range; one of two claimants is split between them.
    expect(stats.settlements).toBe(5);
    expect(stats.settlementRange).toEqual({ low: 400000, median: 500000, high: 600000 });
    expect(stats.daysToJudgment).toBe(105);
    expect(stats.judgmentRange).toEqual({ low: 30, high: 180 });
  });

  it("counts a lawsuit for each of its lawyers, and one with none as not recorded", () => {
    const lawsuits = readLawsuitRows([
      row("l1", { lawyers: ["Ana Teste", "Davi Teste"] }),
      row("l2", { lawyers: ["Ana Teste"] }),
      row("l3", {}),
    ]);
    const byLawyer = groupStats(lawsuits, "lawyer", false);
    expect(byLawyer.map((group) => [group.key, group.lawsuits])).toEqual([
      ["Ana Teste", 2],
      ["", 1],
      ["Davi Teste", 1],
    ]);
    expect(rowsOfGroup(lawsuits, "lawyer", "Davi Teste").map((item) => item.id)).toEqual(["l1"]);
  });

  it("reads the margins only from a list, and the spreadsheet says each group as the page counts it", () => {
    expect(readMargins(null)).toBeNull();
    expect(
      readMargins([{ case_id: "c1", case_number: 3, fees_cents: 1000, costs_cents: 300, margin_cents: 700 }]),
    ).toEqual([{ caseId: "c1", caseNumber: 3, feesCents: 1000, costsCents: 300, marginCents: 700 }]);
    const sheet = numbersSheet(groupStats(rows, "court", false), (key) => key || "Não registrado", ["Tribunal"]);
    expect(sheet.split("\n")[1]).toBe("TJGO;5;5;3;1;1;0;80;;122;;9;");
  });
});
