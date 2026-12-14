// What OneJur did, by family and month (parity TR-049, TR-050): the firm's minutes over OneJur's, families in their
// order with only the kinds done, the totals with what a person approved and the tests apart, the value of the hours
// only with the cost of an hour, and the spreadsheet with Brazil's separator.
import { describe, expect, it } from "vitest";
import { familyRows, hoursSaid, workSheet, workTotals, type WorkKind, type WorkPage } from "./work.ts";

const kind = (over: Partial<WorkKind>): WorkKind => ({
  kind: "msg.replied",
  family: "atendimento",
  position: 20,
  decision: null,
  default_minutes: 3,
  firm_minutes: null,
  acts: [0, 0, 0],
  assisted: [0, 0, 0],
  tests: [0, 0, 0],
  ...over,
});

const page: WorkPage = {
  months: ["2099-01-01", "2099-02-01", "2099-03-01"],
  decides: true,
  cost_cents: 12000,
  kinds: [
    kind({ acts: [10, 0, 20] }),
    kind({ kind: "cases.opened_from_chat", position: 10, default_minutes: 10, firm_minutes: 6, acts: [1, 2, 0] }),
    kind({ kind: "docs.document_checked", family: "documentos", position: 110, assisted: [0, 3, 0], tests: [1, 0, 0] }),
  ],
};

describe("the work of OneJur", () => {
  it("lists only the families and kinds done, in their order, with the firm's minutes", () => {
    const rows = familyRows(page);
    expect(rows.map((row) => row.family)).toEqual(["atendimento"]);
    expect(rows[0]!.kinds.map((item) => item.kind.kind)).toEqual(["cases.opened_from_chat", "msg.replied"]);
    expect(rows[0]!.acts).toEqual([11, 2, 20]);
    expect(rows[0]!.minutes).toEqual([36, 12, 60]);
  });

  it("totals what OneJur did alone, with a person's approvals, the tests and the value apart", () => {
    const totals = workTotals(page);
    expect(totals.acts).toEqual([11, 2, 20]);
    expect(totals.assisted).toEqual([0, 3, 0]);
    expect(totals.tests).toEqual([1, 0, 0]);
    expect(totals.cents).toEqual([7200, 2400, 12000]);
    expect(workTotals({ ...page, cost_cents: null }).cents).toBeNull();
  });

  it("says hours as a person reads them and writes the sheet with semicolons", () => {
    expect(hoursSaid(90)).toBe("1,5");
    expect(hoursSaid(1500)).toBe("25");
    const sheet = workSheet(page, (name) => (name === "msg.replied" ? "Respostas; na conversa" : name), [
      "Tipo",
      "Min",
    ]);
    expect(sheet.split("\n")[0]).toBe("Tipo;Min;2099-01;2099-02;2099-03");
    expect(sheet).toContain('"Respostas; na conversa";3;10;0;20');
  });
});
