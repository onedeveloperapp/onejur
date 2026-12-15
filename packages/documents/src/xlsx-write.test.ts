import assert from "node:assert/strict";
import test from "node:test";

import { strFromU8, unzipSync } from "fflate";

import { columnName, excelSerial, sheetName, writeWorkbook } from "./xlsx-write.ts";

const parts = (bytes: Uint8Array): Record<string, string> =>
  Object.fromEntries(Object.entries(unzipSync(bytes)).map(([name, part]) => [name, strFromU8(part)]));

test("a workbook is a zip of its parts, each sheet under its own name and in order, the first what opens", () => {
  const files = parts(
    writeWorkbook([
      { sheet: "Sobre este arquivo", columns: [{ title: "Carteira" }], rows: [["Escritório de Teste"]], plain: true },
      {
        sheet: "Clientes",
        columns: [{ title: "Nome" }, { title: "Casos", kind: "number" }],
        rows: [["Maria da Silva Teste", 2]],
      },
      { sheet: "Audiências", columns: [{ title: "Dia", kind: "date" }], rows: [] },
    ]),
  );
  assert.deepEqual(
    [...files["xl/workbook.xml"]!.matchAll(/<sheet name="([^"]+)" sheetId="(\d)" r:id="rId(\d)"\/>/gu)].map((m) =>
      m.slice(1),
    ),
    [
      ["Sobre este arquivo", "1", "1"],
      ["Clientes", "2", "2"],
      ["Audiências", "3", "3"],
    ],
  );
  for (const at of [1, 2, 3]) {
    assert.ok(files["[Content_Types].xml"]!.includes(`/xl/worksheets/sheet${at}.xml`));
    assert.ok(files["xl/_rels/workbook.xml.rels"]!.includes(`Target="worksheets/sheet${at}.xml"`));
  }
  assert.ok(files["xl/_rels/workbook.xml.rels"]!.includes('Id="rId4"'), "the styles come after the sheets");
  assert.ok(files["xl/styles.xml"]!.includes("dd/mm/yyyy"));
  assert.ok(files["xl/worksheets/sheet2.xml"]!.includes("Maria da Silva Teste"));
  assert.ok(files["xl/worksheets/sheet2.xml"]!.includes("<v>2</v>"), "a number is a number");
  assert.ok(files["xl/worksheets/sheet2.xml"]!.includes('state="frozen"'), "the titles stay in sight");
  // A sheet that only says something takes no filter; the others do, an empty one included.
  assert.ok(!files["xl/worksheets/sheet1.xml"]!.includes("autoFilter"));
  assert.ok(files["xl/worksheets/sheet3.xml"]!.includes('<autoFilter ref="A1:A1"/>'));
});

test("the same sheets give the same bytes", () => {
  const sheets = [{ sheet: "Casos", columns: [{ title: "Caso" }], rows: [["1"]] }];
  assert.deepEqual(writeWorkbook(sheets), writeWorkbook(sheets));
});

test("a text stays a text, escaped, never a formula, and a day or a moment becomes Excel's date", () => {
  const files = parts(
    writeWorkbook([
      {
        sheet: "Prazos",
        columns: [
          { title: "Texto" },
          { title: "Dia", kind: "date" },
          { title: "Momento", kind: "moment" },
          { title: "Número", kind: "number" },
        ],
        rows: [
          ['=1+1 <b> & "aspas"\u0007', "2026-11-08", "2026-11-08 12:00", "não é número"],
          [null, "2026-02-30", "", null],
        ],
      },
    ]),
  );
  const sheet = files["xl/worksheets/sheet1.xml"]!;
  assert.ok(sheet.includes('t="inlineStr"><is><t xml:space="preserve">=1+1 &lt;b&gt; &amp; &quot;aspas&quot;</t>'));
  assert.ok(!sheet.includes("<f>"), "no cell is a formula");
  assert.ok(sheet.includes('<c r="B2" s="2"><v>46334</v></c>'), "a day");
  assert.ok(sheet.includes('<c r="C2" s="3"><v>46334.5</v></c>'), "a moment");
  assert.ok(
    sheet.includes('<c r="D2" t="inlineStr"><is><t xml:space="preserve">não é número</t>'),
    "a word in a number",
  );
  assert.ok(sheet.includes('<c r="B3" t="inlineStr"><is><t xml:space="preserve">2026-02-30</t>'), "a day that is none");
  assert.ok(sheet.includes('<row r="3"><c r="B3"'), "an empty cell is left out");
});

test("columns, days and sheet names as Excel takes them", () => {
  assert.deepEqual([0, 25, 26, 27, 701, 702].map(columnName), ["A", "Z", "AA", "AB", "ZZ", "AAA"]);
  assert.equal(excelSerial("1900-03-01"), 61);
  assert.equal(excelSerial("2026-11-08 12:00"), 46334.5);
  assert.equal(excelSerial("2026-11-08 12:60"), null);
  assert.equal(excelSerial("ontem"), null);
  assert.equal(sheetName("Casos: 1/2 [teste]"), "Casos 1 2 teste");
  assert.equal(sheetName("   "), "Planilha");
  const files = parts(
    writeWorkbook([
      { sheet: "Casos", columns: [], rows: [] },
      { sheet: "casos", columns: [], rows: [] },
      { sheet: "x".repeat(40), columns: [], rows: [] },
      { sheet: "x".repeat(40), columns: [], rows: [] },
    ]),
  );
  assert.deepEqual(
    [...files["xl/workbook.xml"]!.matchAll(/<sheet name="([^"]+)"/gu)].map((m) => m[1]),
    ["Casos", "casos 2", "x".repeat(31), `${"x".repeat(29)} 2`],
  );
});
