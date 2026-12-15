import assert from "node:assert/strict";
import { test } from "node:test";
import { blankPaper, writeOnPaper } from "@onejur/documents/letterhead";
import { markLines, STAMP_BAND, stampVerification } from "@onejur/documents/stamp";
import { PDFDocument, PDFName, PDFRawStream } from "pdf-lib";

/** The stamp of what OneJur issues (parity CA-058): on every page, the firm, the address and the code. */

const MARK = {
  firm: "Escritório Exemplo 😀",
  code: "ABCDEFGHJKMN",
  url: "https://app.exemplo.com.br/verificar/ABCDEFGHJKMN",
};

test("the mark says who issued it through OneJur, where to check it and its code, in Latin text only", () => {
  assert.deepEqual(markLines(MARK), [
    "Documento emitido por Escritório Exemplo pelo OneJur.",
    "Confira em https://app.exemplo.com.br/verificar/ABCDEFGHJKMN",
    "Código de verificação: ABCD-EFGH-JKMN",
  ]);
  assert.ok(STAMP_BAND >= 48);
});

test("a paper of the firm alone never names the platform in its mark", () => {
  assert.equal(markLines({ ...MARK, namesPlatform: false })[0], "Documento emitido por Escritório Exemplo.");
});

test("every page gets the QR code, and the same input gives the same bytes", async () => {
  const blank = await blankPaper();
  const blocks = Array.from({ length: 90 }, () => ({
    kind: "paragraph" as const,
    text: "Um texto longo que ocupa mais de uma página do papel do escritório, para o selo ir em cada uma delas.",
  }));
  const text = await writeOnPaper(blank, blocks, { title: "Exemplo", producer: "OneJur" }, { foot: STAMP_BAND });
  const place = { at: { first: 56, rest: 56 }, left: { first: 64, rest: 64 } };
  const stamped = await stampVerification(text, MARK, place);
  const pdf = await PDFDocument.load(stamped);
  assert.ok(pdf.getPageCount() >= 2);
  for (const page of pdf.getPages()) {
    const xobjects = page.node.Resources()?.lookup(PDFName.of("XObject"));
    const images = xobjects
      ? (xobjects as unknown as { values(): unknown[] }).values().filter((ref) => {
          const object = pdf.context.lookup(ref as never);
          return object instanceof PDFRawStream && object.dict.get(PDFName.of("Subtype"))?.toString() === "/Image";
        })
      : [];
    assert.ok(images.length >= 1, "a QR code on the page");
  }
  assert.deepEqual(await stampVerification(text, MARK, place), stamped);
});
