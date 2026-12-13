import assert from "node:assert/strict";
import test from "node:test";
import { strToU8, zipSync } from "fflate";
import { docxParagraphs, docxText } from "./docx-text.ts";

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const p = (text: string) => `<w:p><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;

test("the words of a Word document: the header, the body and the footer, a paragraph per line", () => {
  const docx = zipSync({
    "word/footer1.xml": strToU8(`<w:ftr ${W}>${p("Rua Um, 10")}</w:ftr>`),
    "word/document.xml": strToU8(
      `<w:document ${W}><w:body>${p("Procura&#231;&#227;o &amp; poderes")}<w:p/><w:p><w:r><w:t>Nome:</w:t><w:tab/><w:t>Helena</w:t></w:r></w:p></w:body></w:document>`,
    ),
    "word/header1.xml": strToU8(`<w:hdr ${W}>${p("Escritório Exemplo")}</w:hdr>`),
    "word/styles.xml": strToU8("<w:styles/>"),
  });
  assert.equal(docxText(docx), "Escritório Exemplo\nProcuração & poderes\nNome: Helena\nRua Um, 10");
  assert.equal(docxText(docx, 9), "Escritóri");
});

test("what is no Word document has no words", () => {
  assert.equal(docxText(strToU8("texto")), null);
  assert.equal(docxText(zipSync({ "a.txt": strToU8("a") })), null);
});

test("the paragraphs of a Word document's body, without its header and footer", () => {
  const docx = zipSync({
    "word/document.xml": strToU8(
      `<w:document ${W}><w:body>${p("PROCURAÇÃO")}<w:p/>${p("OUTORGANTE: Joana.")}</w:body></w:document>`,
    ),
    "word/header1.xml": strToU8(`<w:hdr ${W}>${p("Escritório Exemplo")}</w:hdr>`),
  });
  assert.deepEqual(docxParagraphs(docx), ["PROCURAÇÃO", "OUTORGANTE: Joana."]);
  assert.equal(docxParagraphs(strToU8("não é Word")), null);
});
