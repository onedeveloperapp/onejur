import assert from "node:assert/strict";
import test from "node:test";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { docxText } from "./docx-text.ts";
import { docxFileName, textBlocks, textDocx, textOnLetterheadDocx } from "./docx-write.ts";

const MODEL = `PROCURAÇÃO

OUTORGANTE: [[OUTORGANTE]].

OUTORGADOS: [[OUTORGADOS]], do escritório [[ESCRITORIO]], com poderes para o foro em geral & para receber citação.

1. Poderes especiais
2. [COMPLETAR: os poderes]

[[LOCAL_DATA]]`;

test("a short line in capitals is a heading, as if its marks were filled; the rest are paragraphs", () => {
  const blocks = textBlocks(MODEL);
  assert.deepEqual(
    blocks.map((block) => block.kind),
    ["heading", "paragraph", "paragraph", "paragraph", "paragraph"],
  );
  assert.equal(blocks[2]?.kind === "paragraph" && blocks[2].indent, true);
  assert.equal(blocks[3]?.kind === "paragraph" && blocks[3].text, "1. Poderes especiais\n2. [COMPLETAR: os poderes]");
});

test("the Word file reads back with the same words and the marks as they are", () => {
  const text = docxText(textDocx(MODEL));
  assert.equal(
    text,
    [
      "PROCURAÇÃO",
      "OUTORGANTE: [[OUTORGANTE]].",
      "OUTORGADOS: [[OUTORGADOS]], do escritório [[ESCRITORIO]], com poderes para o foro em geral & para receber citação.",
      "1. Poderes especiais 2. [COMPLETAR: os poderes]",
      "[[LOCAL_DATA]]",
    ].join("\n"),
  );
  assert.deepEqual(textDocx(MODEL), textDocx(MODEL), "the same text gives the same bytes");
});

test("on the firm's letterhead, its header and its page stay and its body is the text", () => {
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const section = '<w:sectPr><w:headerReference r:id="rId9"/><w:pgMar w:top="2000"/></w:sectPr>';
  const paper = zipSync({
    "word/document.xml": strToU8(
      `<w:document ${W}><w:body><w:p><w:r><w:t>Texto antigo do papel</w:t></w:r></w:p>${section}</w:body></w:document>`,
    ),
    "word/header1.xml": strToU8(`<w:hdr ${W}><w:p><w:r><w:t>Prado Antunes Advocacia</w:t></w:r></w:p></w:hdr>`),
  });
  const written = textOnLetterheadDocx(paper, "DECLARAÇÃO\n\nEu, [[NOME]], declaro.");
  assert.ok(written);
  assert.equal(docxText(written), "Prado Antunes Advocacia\nDECLARAÇÃO\nEu, [[NOME]], declaro.");
  assert.ok(strFromU8(unzipSync(written)["word/document.xml"]!).includes(section), "the page and its header stay");
  assert.equal(textOnLetterheadDocx(strToU8("não é Word"), "texto"), null);
});

test("a file name in plain letters, never empty", () => {
  assert.equal(docxFileName("Procuração do escritório (2026)", "modelo"), "procuracao-do-escritorio-2026.docx");
  assert.equal(docxFileName("§§", "modelo"), "modelo.docx");
});
