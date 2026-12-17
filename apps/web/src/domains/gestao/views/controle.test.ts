// The control of the cases, the pure half (parity TR-054, TR-055): a cut travels in the address of /casos and back
// unchanged, an address that is not a cut is none, the numbers' cuts are counted from today, the board says each
// column's age and its stagnant cases by estoque-v1, and the words of a cut.
import { describe, expect, it } from "vitest";
import {
  caseAge,
  casesHref,
  columnCut,
  controlCuts,
  cutLabel,
  cutOf,
  cutParam,
  dayPlus,
  limitsOf,
  stockColumns,
  type CaseCut,
} from "./controle.ts";

describe("a cut of the control", () => {
  it("travels in the address of the list and back", () => {
    const cuts: CaseCut[] = [
      { real: true },
      { step: "documents", before: "2026-11-24" },
      { real: true, holder: "platform" },
      { moved_since: "2026-12-09", quiet_before: "2026-11-15", never_read: true },
    ];
    for (const cut of cuts) expect(cutOf(cutParam(cut))).toEqual(cut);
    expect(cutParam({ real: true, step: "documents", before: "2026-11-24" })).toBe(
      "reais.etapa-documents.antes-20261124",
    );
    expect(cutParam(null)).toBeNull();
  });

  it("reads nothing from an address that is not a cut, never a part of one", () => {
    for (const text of ["", "x", "reais.x", "etapa-closed", "antes-20260230", "com-closed", "reais-1", "a".repeat(121)])
      expect(cutOf(text)).toBeNull();
  });

  it("carries the marketing's cuts: the cases closed or won in a span, and their channel (marketing-6)", () => {
    const cuts: CaseCut[] = [
      { real: true, closed: { from: "2026-11-01", to: "2026-11-30" }, channels: ["referral", "agency"] },
      { won: { from: "2026-12-01", to: "2026-12-31" } },
      { closed: { from: "2026-09-01", to: "2026-11-30" }, channels: ["returning_client"] },
      { channels: ["none"] },
    ];
    for (const cut of cuts) expect(cutOf(cutParam(cut))).toEqual(cut);
    expect(cutParam(cuts[0]!)).toBe("reais.fechados-20261101-20261130.canal-referral-agency");
    expect(casesHref("todos", "a1", cuts[1]!)).toBe("/casos?ver=todos&area=a1&corte=funil-20261201-20261231");
    for (const text of [
      "fechados-20261130-20261101",
      "fechados-20261101",
      "fechados-20261101-20261131",
      "fechados-20261101-20261130-20261201",
      "funil-x-20261130",
      "canal-",
      "canal-ads-ads",
      "canal-meta",
      "canal-ads-",
    ])
      expect(cutOf(text)).toBeNull();
  });

  it("gives /casos the view, the area and the cut a number counts", () => {
    expect(casesHref(null, null, null)).toBe("/casos");
    expect(casesHref("tribunal", "a1", { real: true })).toBe("/casos?ver=tribunal&area=a1&corte=reais");
    expect(casesHref("abertos", null, { never_read: true })).toBe("/casos?corte=nunca-lido");
  });

  it("counts the court's numbers from today in Brasília", () => {
    const cuts = controlCuts("2026-12-15", true);
    expect(cuts.mov_hoje).toEqual({ real: true, moved_since: "2026-12-15" });
    expect(cuts.mov_7.moved_since).toBe("2026-12-09");
    expect(cuts.mov_30.moved_since).toBe("2026-11-16");
    expect(cuts.parado_30.quiet_before).toBe("2026-11-15");
    expect(cuts.parado_90.quiet_before).toBe(dayPlus("2026-12-15", -90));
    expect(controlCuts("2026-12-15", false).com_onejur).toEqual({ holder: "platform" });
  });
});

describe("the board's stock", () => {
  const today = "2026-12-15";
  const limits = limitsOf({ documents: 10, intake: "x", nada: 3 });

  it("takes the setting's limits where it says them, the rule's elsewhere", () => {
    expect(limits.documents).toBe(10);
    expect(limits.intake).toBe(7);
    expect(limits.nada).toBeUndefined();
    expect(limitsOf(null).hearing).toBe(120);
  });

  it("says each column's cases, their median and oldest age and those past the limit", () => {
    const ages = [
      { col: "documents", since_on: "2026-12-14", n: 2 },
      { col: "documents", since_on: "2026-12-01", n: 2 },
      { col: "documents", since_on: "2026-11-15", n: 1 },
      { col: "court", since_on: "2026-06-01", n: 3 },
    ];
    const columns = stockColumns(ages, today, limits);
    expect(columns.map((column) => column.key)).toEqual([
      "intake",
      "documents",
      "signature",
      "drafting",
      "filing",
      "court",
    ]);
    const documents = columns.find((column) => column.key === "documents")!;
    // 1, 1, 14, 14 and 30 days: the median is 14; past 10 days, three.
    expect([documents.cases, documents.medianDays, documents.oldestDays, documents.stagnant]).toEqual([5, 14, 30, 3]);
    expect(documents.stagnantBefore).toBe("2026-12-05");
    const court = columns.find((column) => column.key === "court")!;
    // Fewer than five: no median. The court has no limit, so nothing stagnates there.
    expect([court.cases, court.medianDays, court.stagnant, court.stagnantBefore]).toEqual([3, null, 0, null]);
    expect(columns.find((column) => column.key === "intake")!.cases).toBe(0);
  });

  it("draws a later step or the updating cases only when they hold one", () => {
    const keys = stockColumns(
      [
        { col: "hearing", since_on: "2026-12-01", n: 1 },
        { col: "updating", since_on: null, n: 1 },
      ],
      today,
      limits,
    ).map((column) => column.key);
    expect(keys).toContain("hearing");
    expect(keys).toContain("updating");
    expect(keys).not.toContain("payment");
  });

  it("marks a case past its step's limit by the same rule, and lists a column by its cut", () => {
    expect(caseAge("documents", "2026-12-01T12:00:00Z", today, limits)).toEqual({ days: 14, stagnant: true });
    expect(caseAge("court", "2026-01-01T12:00:00Z", today, limits).stagnant).toBe(false);
    expect(columnCut("documents", true, "2026-12-05")).toEqual({ real: true, step: "documents", before: "2026-12-05" });
    expect(columnCut("court", false)).toBeNull();
    expect(columnCut("court", true)).toEqual({ real: true });
  });
});

describe("the words of a cut", () => {
  const say = (key: string, values?: Readonly<Record<string, string | number>>) =>
    `${key}${values ? `(${Object.values(values).join(",")})` : ""}`;

  it("says each part the cut keeps, the days as a person reads them", () => {
    expect(cutLabel({ real: true, step: "documents", before: "2026-12-05" }, say)).toBe(
      "ctl.cut.step_before(ctl.col.documents,05/12/2026) · ctl.cut.real",
    );
    expect(cutLabel({ holder: "platform", never_read: true }, say)).toBe("ctl.holder.platform · ctl.cut.never");
    expect(
      cutLabel({ real: true, closed: { from: "2026-11-01", to: "2026-11-30" }, channels: ["referral", "agency"] }, say),
    ).toBe("ctl.cut.closed(01/11/2026,30/11/2026) · ctl.cut.channel(ctl.channel.referral) · ctl.cut.real");
    expect(cutLabel({ won: { from: "2026-12-01", to: "2026-12-31" } }, say)).toBe("ctl.cut.won(01/12/2026,31/12/2026)");
  });
});
