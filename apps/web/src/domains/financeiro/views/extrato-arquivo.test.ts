import { describe, expect, it } from "vitest";
import { decodeStatement, linePages, readStatementBytes, sha256 } from "./extrato-arquivo.ts";

const OFX = `OFXHEADER:100
<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
<DTSTART>20261101<DTEND>20261130
<STMTTRN><DTPOSTED>20261103<TRNAMT>-15.00<FITID>A1<MEMO>TARIFA SERVIÇO</STMTTRN>
<STMTTRN><DTPOSTED>20261103<TRNAMT>-15.00<MEMO>TARIFA SERVIÇO</STMTTRN>
<STMTTRN><DTPOSTED>20261103<TRNAMT>-15.00<MEMO>TARIFA SERVIÇO</STMTTRN>
</BANKTRANLIST><LEDGERBAL><BALAMT>970.00<DTASOF>20261130</LEDGERBAL></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;

describe("a statement read in the browser (FI-014, FI-016)", () => {
  it("reads UTF-8 first, and Windows-1252 when the bytes are no UTF-8", () => {
    expect(decodeStatement(new TextEncoder().encode("SERVIÇO"))).toBe("SERVIÇO");
    expect(decodeStatement(new Uint8Array([0x53, 0x45, 0x52, 0x56, 0x49, 0xc7, 0x4f]))).toBe("SERVIÇO");
  });

  it("reads an OFX with the file's hash, and gives every line a key of its own", async () => {
    const bytes = new TextEncoder().encode(OFX);
    const read = await readStatementBytes(bytes, "novembro.ofx");
    expect(read).toMatchObject({ ok: true, format: "ofx", fileName: "novembro.ofx", sha256: await sha256(bytes) });
    if (!read.ok || read.format === "pdf") return;
    expect(read.statement.balance).toEqual({ cents: 97000, on: "2026-11-30" });
    const [page] = linePages(read.statement.lines);
    expect(page?.map((line) => line.key)).toEqual([
      "2026-11-03|-1500|tarifa servico|id:A1",
      "2026-11-03|-1500|tarifa servico|#1",
      "2026-11-03|-1500|tarifa servico|#2",
    ]);
    expect(new Set(page?.map((line) => line.base)).size).toBe(1);
  });

  it("takes only the hash of a PDF, which goes to OneJur to read, and says what is not a statement", async () => {
    const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]);
    expect(await readStatementBytes(pdf, "extrato.pdf")).toMatchObject({ ok: true, format: "pdf", bytes: 6 });
    expect(await readStatementBytes(new TextEncoder().encode("<OFX></OFX>"), "x.ofx")).toEqual({
      ok: false,
      code: "no_lines",
    });
  });

  it("sends the lines in pages", () => {
    const lines = Array.from({ length: 1201 }, (_, index) => ({
      bankId: `F${index}`,
      postedOn: "2026-11-03",
      cents: -100 - index,
      memo: "TARIFA",
    }));
    expect(linePages(lines).map((page) => page.length)).toEqual([500, 500, 201]);
  });
});
