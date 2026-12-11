import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  PDFArray,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFOperator,
  PDFOperatorNames,
  PDFString,
  rgb,
  StandardFonts,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";

import { blankPaper, LEAST_MARGIN, readPdfPaper, writeOnPaper, type PaperBlock } from "@onejur/documents/letterhead";

/**
 * The firm's paper copied from a PDF of it (parity ID-033, IA-062): measured, the text of a document taken out of it
 * and everything else kept where it was, its first page and its following one; and text written on it within its
 * margins. An invented firm.
 */

/** An A4 page of an invented firm's paper: a bar and its name above, its address below, and what `extra` draws. */
async function paper(extra?: (page: PDFPage, font: PDFFont) => void) {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595.28, 841.89]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  page.drawRectangle({ x: 0, y: 800, width: 595.28, height: 20, color: rgb(0.1, 0.3, 0.6) });
  page.drawText("Souza Advogados", { x: 60, y: 770, size: 14, font });
  page.drawText("Rua das Flores, 100, Goiania", { x: 60, y: 30, size: 8, font });
  extra?.(page, font);
  pdf.setCreationDate(new Date(0));
  pdf.setModificationDate(new Date(0));
  return pdf.save();
}

const PIECE = "O autor viajou no dia 3 e o voo atrasou seis horas, sem assistencia da companhia.";

/** The lines of a piece written down the middle of a page, as a document typed on the paper has them. */
function writePiece(page: PDFPage, font: PDFFont, from = 700, lines = 36) {
  for (let line = 0; line < lines; line += 1) {
    page.drawText(PIECE, { x: 85, y: from - line * 16, size: 11, font });
  }
}

describe("the firm's paper, copied", () => {
  it("copies a blank page as it is: the header down to its name, the footer up to its address, the text clear", async () => {
    const read = await readPdfPaper(await paper());
    assert.equal(read.ok, true);
    if (!read.ok) return;
    assert.equal(read.pages, 1);
    assert.equal(read.stripped, false);
    assert.deepEqual(read.first, read.rest);
    assert.equal(Math.round(read.page.width), 595);
    // The name's lowest point is a little under its baseline at 770.
    assert.ok(read.first.header >= 72 && read.first.header <= 76, `header ${read.first.header}`);
    assert.ok(read.first.footer >= 36 && read.first.footer <= 38, `footer ${read.first.footer}`);
    assert.ok(read.first.margins.top >= read.first.header + 10);
    assert.equal(read.first.margins.bottom, Math.max(LEAST_MARGIN.bottom, read.first.footer + 14));
    assert.deepEqual(read.fonts, ["Helvetica"]);
    // What it copies is the same paper: the same bytes for the same file.
    const again = await readPdfPaper(await paper());
    assert.ok(again.ok);
    assert.deepEqual(again.pdf, read.pdf);
  });

  it("keeps a few words in the middle as the paper's own (a mark)", async () => {
    const read = await readPdfPaper(
      await paper((page, font) => page.drawText("CONFIDENCIAL", { x: 200, y: 420, size: 30, font })),
    );
    assert.ok(read.ok);
    assert.equal(read.stripped, false);
  });

  it("takes the text of a document out of the paper and keeps the header and the footer where they were", async () => {
    const read = await readPdfPaper(await paper((page, font) => writePiece(page, font)));
    assert.equal(read.ok, true);
    if (!read.ok) return;
    assert.equal(read.stripped, true);
    // The page left is a blank page of the same paper: read again, nothing is taken out, and it measures the same.
    const left = await readPdfPaper(read.pdf);
    const blank = await readPdfPaper(await paper());
    assert.ok(left.ok && blank.ok);
    assert.equal(left.stripped, false, "the paper left holds no lines of the piece");
    assert.equal(left.first.header, blank.first.header);
    assert.equal(left.first.footer, blank.first.footer);
    // The text goes where the document's text was, never closer to the edge than the least.
    assert.equal(read.first.margins.left, 85);
  });

  it("takes out text however the page shows it, moving to its lines as it did", async () => {
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([595.28, 841.89]);
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    page.drawText("Souza Advogados", { x: 60, y: 770, size: 14, font });
    page.drawText("Rua das Flores, 100, Goiania", { x: 60, y: 30, size: 8, font });
    page.setFont(font);
    const key = (page as unknown as { fontKey: PDFName }).fontKey;
    const op = (name: string, ...args: (number | string | PDFArray)[]) =>
      PDFOperator.of(
        name as PDFOperatorNames,
        args.map((arg) =>
          typeof arg === "number" ? PDFNumber.of(arg) : typeof arg === "string" ? PDFString.of(arg) : arg,
        ),
      );
    const adjusted = pdf.context.obj([PDFString.of("O voo"), PDFNumber.of(-250), PDFString.of("atrasou")]);
    page.pushOperators(
      op(PDFOperatorNames.BeginText),
      PDFOperator.of(PDFOperatorNames.SetFontAndSize, [key, PDFNumber.of(11)]),
      op(PDFOperatorNames.SetTextLineHeight, 16),
      op(PDFOperatorNames.MoveText, 85, 560),
      op(PDFOperatorNames.ShowTextAdjusted, adjusted),
      ...Array.from({ length: 10 }, () => op(PDFOperatorNames.ShowTextLine, PIECE)),
      op(PDFOperatorNames.ShowTextLineAndSpace, 1, 0, PIECE),
      op(PDFOperatorNames.EndText),
    );
    const read = await readPdfPaper(await pdf.save());
    assert.equal(read.ok, true);
    if (!read.ok) return;
    assert.equal(read.stripped, true);
    const left = await readPdfPaper(read.pdf);
    assert.ok(left.ok);
    assert.equal(left.stripped, false);
  });

  it("keeps the first page of the paper and its following one, each measured, and no more", async () => {
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    for (const top of [700, 790, 790]) {
      const page = pdf.addPage([595.28, 841.89]);
      // The first page's header goes down to a big logo, the others' to a line.
      page.drawRectangle({ x: 60, y: top, width: 200, height: 820 - top, color: rgb(0.1, 0.3, 0.6) });
      page.drawText("Rua das Flores, 100, Goiania", { x: 60, y: 30, size: 8, font });
      writePiece(page, font, top - 40, 20);
    }
    const read = await readPdfPaper(await pdf.save());
    assert.equal(read.ok, true);
    if (!read.ok) return;
    assert.equal(read.pages, 2);
    assert.equal((await PDFDocument.load(read.pdf)).getPageCount(), 2);
    assert.equal(read.first.header, Math.round(841.89 - 700));
    assert.equal(read.rest.header, Math.round(841.89 - 790));
    assert.ok(read.first.margins.top > read.rest.margins.top);
  });

  it("never puts the text closer to the edges than the Word document's own margins", async () => {
    const read = await readPdfPaper(await paper(), { base: { top: 170, bottom: 90, left: 85, right: 57 } });
    assert.ok(read.ok);
    assert.equal(read.first.margins.top, 170);
    assert.equal(read.first.margins.bottom, 90);
    assert.equal(read.first.margins.left, 85);
    assert.equal(read.first.margins.right, 57);
  });

  it("refuses a page with nothing printed, and what is no PDF", async () => {
    const pdf = await PDFDocument.create();
    pdf.addPage([595.28, 841.89]);
    assert.deepEqual(await readPdfPaper(await pdf.save()), { ok: false, code: "empty" });
    assert.deepEqual(await readPdfPaper(new Uint8Array([1, 2, 3])), { ok: false, code: "not_pdf" });
  });
});

describe("text on the firm's paper", () => {
  const SAMPLE: PaperBlock[] = [
    { kind: "title", text: "Exemplo de página no timbrado do escritório" },
    { kind: "heading", text: "DOS FATOS" },
    ...Array.from({ length: 24 }, () => ({
      kind: "paragraph" as const,
      indent: true,
      text: "Cada página leva o timbrado do escritório como ele foi enviado. O texto começa abaixo do cabeçalho e termina acima do rodapé, e um texto longo continua na página seguinte do mesmo jeito.",
    })),
  ];

  it("writes within the margins, carries the text to a new page, and gives the same bytes for the same input", async () => {
    const read = await readPdfPaper(await paper());
    assert.ok(read.ok);
    const kept = { pdf: read.pdf, first: read.first, rest: read.rest };
    const written = await writeOnPaper(kept, SAMPLE, { title: "Exemplo", producer: "Escritório Exemplo" });
    const pdf = await PDFDocument.load(written, { updateMetadata: false });
    assert.ok(pdf.getPageCount() >= 2, `pages ${pdf.getPageCount()}`);
    const { width, height } = pdf.getPage(0).getSize();
    assert.equal(Math.round(width), 595);
    assert.equal(Math.round(height), 842);
    assert.equal(pdf.getProducer(), "Escritório Exemplo");
    assert.deepEqual(await writeOnPaper(kept, SAMPLE, { title: "Exemplo", producer: "Escritório Exemplo" }), written);
  });

  it("leaves out a character the font cannot write instead of stopping the page", async () => {
    const read = await readPdfPaper(await paper());
    assert.ok(read.ok);
    const written = await writeOnPaper(
      { pdf: read.pdf, first: read.first, rest: read.rest },
      [{ kind: "paragraph", text: "Atenção ao prazo ✓ 期限" }],
      { title: "Exemplo", producer: "Escritório Exemplo" },
    );
    assert.equal((await PDFDocument.load(written)).getPageCount(), 1);
  });

  it("keeps room at the foot of every page for the stamp, so the same text takes more pages", async () => {
    const read = await readPdfPaper(await paper());
    assert.ok(read.ok);
    const kept = { pdf: read.pdf, first: read.first, rest: read.rest };
    const meta = { title: "Exemplo", producer: "OneJur" };
    const without = await PDFDocument.load(await writeOnPaper(kept, SAMPLE, meta));
    const roomy = await PDFDocument.load(await writeOnPaper(kept, SAMPLE, meta, { foot: 300 }));
    assert.ok(roomy.getPageCount() > without.getPageCount(), `${roomy.getPageCount()} > ${without.getPageCount()}`);
  });

  it("writes where a person signs, and a firm with no letterhead yet gets a blank A4 sheet", async () => {
    const blank = await blankPaper();
    const sheet = await PDFDocument.load(blank.pdf);
    assert.equal(sheet.getPageCount(), 1);
    assert.equal(Math.round(sheet.getPage(0).getWidth()), 595);
    const blocks: PaperBlock[] = [
      { kind: "title", text: "PROCURAÇÃO" },
      ...Array.from({ length: 30 }, () => ({ kind: "paragraph" as const, text: PIECE })),
      { kind: "signature", name: "Maria da Silva Exemplo", detail: "CPF 529.982.247-25" },
    ];
    const written = await writeOnPaper(blank, blocks, { title: "Procuração", producer: "OneJur" }, { foot: 56 });
    const pdf = await PDFDocument.load(written);
    assert.ok(pdf.getPageCount() >= 1);
    assert.deepEqual(
      await writeOnPaper(blank, blocks, { title: "Procuração", producer: "OneJur" }, { foot: 56 }),
      written,
    );
  });
});
