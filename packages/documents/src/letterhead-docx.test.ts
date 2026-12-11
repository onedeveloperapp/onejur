import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

import {
  docxFonts,
  docxHeaderPicture,
  docxPageMargins,
  letterheadPagesDocx,
  missingFonts,
} from "@onejur/documents/letterhead-docx";

/**
 * The firm's Word letterhead made ready to be copied (parity ID-033, IA-062): its body emptied into two pages with
 * every other part kept, its margins and fonts read, and the largest picture of its headers found. An invented firm.
 */

const W =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"';

/** A box laid on the page by the body, with the paper's own words in it, as some letterheads are made. */
const ANCHORED =
  '<w:p><w:r><w:t>Excelentíssimo Senhor Juiz</w:t></w:r><w:r><w:drawing><wp:anchor behindDoc="1"><wp:extent cx="7560000" cy="900000"/>' +
  "<a:graphic><a:graphicData><wps:wsp><wps:txbx><w:txbxContent><w:p><w:r><w:t>Souza Advogados</w:t></w:r></w:p></w:txbxContent></wps:txbx></wps:wsp></a:graphicData></a:graphic>" +
  "</wp:anchor></w:drawing></w:r></w:p>";

/** A picture of a header: its extent on the page, then the blip that names its part. */
const picture = (id: string, cx: number, cy: number) =>
  `<w:p><w:r><w:drawing><wp:inline><wp:extent cx="${cx}" cy="${cy}"/><a:graphic><a:graphicData><a:blip r:embed="${id}"/></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 2]);

/** A Word document on an invented firm's letterhead with a piece written on it. */
function writtenDocx(options: { anchored?: boolean; pictures?: boolean } = {}) {
  const body =
    (options.anchored ? ANCHORED : "") +
    "<w:p><w:r><w:t>O autor viajou no dia 3 e o voo atrasou seis horas.</w:t></w:r></w:p>" +
    '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Valor</w:t></w:r></w:p></w:tc></w:tr></w:tbl><w:p><w:r><w:t xml:space="preserve">Termos em que pede deferimento.</w:t></w:r></w:p>' +
    '<w:sectPr><w:headerReference w:type="default" r:id="rId7"/><w:footerReference w:type="first" r:id="rId8"/><w:titlePg/><w:pgSz w:w="11906" w:h="16838"/>' +
    '<w:pgMar w:top="2835" w:right="1134" w:bottom="1701" w:left="1701" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>';
  const pictures = options.pictures ? picture("rId1", 600000, 300000) + picture("rId2", 2400000, 900000) : "";
  return zipSync({
    "[Content_Types].xml": strToU8("<Types/>"),
    "word/document.xml": strToU8(`<w:document ${W}><w:body>${body}</w:body></w:document>`),
    "word/header1.xml": strToU8(
      `<w:hdr ${W}>${pictures}<w:p><w:r><w:rPr><w:rFonts w:ascii="Aptos Light" w:hAnsi="Aptos Light"/></w:rPr><w:t>Souza &amp; Lima Advogados</w:t></w:r></w:p>` +
        `<w:p><w:r><w:rPr><w:rFonts w:ascii="Montserrat"/></w:rPr><w:t xml:space="preserve">  </w:t></w:r></w:p></w:hdr>`,
    ),
    "word/_rels/header1.xml.rels": strToU8(
      '<Relationships><Relationship Id="rId1" Target="media/image1.png"/><Relationship Id="rId2" Target="media/image2.jpeg"/>' +
        '<Relationship Id="rId3" Target="https://exemplo.invalid/logo.png" TargetMode="External"/></Relationships>',
    ),
    "word/media/image1.png": PNG,
    "word/media/image2.jpeg": JPEG,
    "word/footer1.xml": strToU8(`<w:ftr ${W}><w:p><w:r><w:t>Rua das Flores, 100</w:t></w:r></w:p></w:ftr>`),
    "word/styles.xml": strToU8(
      `<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:asciiTheme="minorHAnsi"/></w:rPr></w:rPrDefault></w:docDefaults></w:styles>`,
    ),
    "word/theme/theme1.xml": strToU8(
      `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:themeElements><a:fontScheme><a:majorFont><a:latin typeface="Calibri Light"/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/></a:minorFont></a:fontScheme></a:themeElements></a:theme>`,
    ),
  });
}

const documentOf = (docx: Uint8Array) => strFromU8(unzipSync(docx)["word/document.xml"]!);

describe("the firm's Word letterhead made ready to be copied", () => {
  it("empties the body into two pages and keeps every other part, its last section's header and footer included", () => {
    const source = writtenDocx();
    const pages = letterheadPagesDocx(source);
    assert.ok(pages);
    const document = documentOf(pages);
    assert.ok(!document.includes("O autor viajou"));
    assert.ok(!document.includes("<w:tbl>"));
    assert.ok(!document.includes("deferimento"));
    assert.ok(document.includes('<w:br w:type="page"/>'));
    assert.ok(document.includes('<w:footerReference w:type="first" r:id="rId8"/><w:titlePg/>'));
    const before = unzipSync(source);
    const after = unzipSync(pages);
    for (const part of ["word/header1.xml", "word/footer1.xml", "word/styles.xml", "word/theme/theme1.xml"]) {
      assert.deepEqual(after[part], before[part]);
    }
    // The same document gives the same bytes.
    assert.deepEqual(letterheadPagesDocx(source), pages);
  });

  it("keeps what the body lays on the page, with the paper's words in it, and leaves the piece's words out", () => {
    const document = documentOf(letterheadPagesDocx(writtenDocx({ anchored: true }))!);
    assert.ok(document.includes("<wp:anchor"));
    assert.ok(document.includes("Souza Advogados"));
    assert.ok(!document.includes("Excelentíssimo"));
    assert.ok(!document.includes("O autor viajou"));
  });

  it("reads the document's own margins, in points, and refuses what is no Word document", () => {
    assert.deepEqual(docxPageMargins(writtenDocx()), { top: 141.75, bottom: 85.05, left: 85.05, right: 56.7 });
    assert.equal(docxPageMargins(new Uint8Array([1, 2, 3])), null);
    assert.equal(letterheadPagesDocx(new Uint8Array([1, 2, 3])), null);
    assert.equal(docxHeaderPicture(new Uint8Array([1, 2, 3])), null);
  });

  it("names the fonts the letterhead writes text in: a run's own, or the document's for a run that names none", () => {
    // The run of blanks in Montserrat writes nothing; the address names no font and writes in the theme's.
    assert.deepEqual(docxFonts(writtenDocx()), ["Aptos Light", "Calibri"]);
  });

  it("says which fonts the server wrote in another, never one whose stand-in keeps its measure", () => {
    assert.deepEqual(
      missingFonts(["Aptos Light", "Calibri", "Arial"], ["Carlito", "LiberationSans-Bold", "DejaVuSans"]),
      ["Aptos Light"],
    );
    assert.deepEqual(missingFonts(["Times New Roman", "Arial"], ["TimesNewRomanPSMT", "ArialMT"]), []);
    assert.deepEqual(missingFonts(["Times New Roman"], ["LiberationSerif"]), []);
    assert.deepEqual(missingFonts(["Montserrat"], ["Montserrat-Regular"]), []);
  });

  it("finds the largest picture of the headers, as the firm's logo, and none where they have no picture", () => {
    const found = docxHeaderPicture(writtenDocx({ pictures: true }));
    assert.ok(found);
    assert.equal(found.mime, "image/jpeg");
    assert.deepEqual(found.bytes, JPEG);
    assert.equal(docxHeaderPicture(writtenDocx()), null);
  });
});
