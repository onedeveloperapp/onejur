import assert from "node:assert/strict";
import test from "node:test";

import { detectMime } from "./detect.ts";

const bytesOf = (...values: (number | string)[]): Uint8Array =>
  Uint8Array.from(
    values.flatMap((value) => (typeof value === "string" ? [...value].map((char) => char.charCodeAt(0)) : [value])),
  );

test("a file is what its first bytes say, whatever it is called", () => {
  assert.equal(detectMime(bytesOf("%PDF-1.7\n")), "application/pdf");
  assert.equal(detectMime(bytesOf(0xef, 0xbb, 0xbf, "\n%PDF-1.4")), "application/pdf");
  assert.equal(detectMime(bytesOf(0xff, 0xd8, 0xff, 0xe0, 0, 0)), "image/jpeg");
  assert.equal(detectMime(bytesOf(0x89, "PNG", 0x0d, 0x0a, 0x1a, 0x0a)), "image/png");
  assert.equal(detectMime(bytesOf("RIFF", 0, 0, 0, 0, "WEBPVP8 ")), "image/webp");
  assert.equal(detectMime(bytesOf(0, 0, 0, 0x18, "ftypheic", 0, 0)), "image/heic");
  assert.equal(detectMime(bytesOf(0, 0, 0, 0x18, "ftypmif1", 0, 0)), "image/heif");
  // A logo in SVG, after a declaration and a comment too; a page of HTML is none.
  assert.equal(detectMime(bytesOf('<svg xmlns="http://www.w3.org/2000/svg"></svg>')), "image/svg+xml");
  assert.equal(
    detectMime(bytesOf('<?xml version="1.0"?>\n<!-- logo -->\n<!DOCTYPE svg>\n<svg width="1">')),
    "image/svg+xml",
  );
  assert.equal(detectMime(bytesOf("<html><svg></svg></html>")), null);
  // A page saved as `.pdf`, a program, nothing at all: none of them is kept.
  assert.equal(detectMime(bytesOf("<!doctype html><html>")), null);
  assert.equal(detectMime(bytesOf("MZ", 0x90, 0, 3, 0, 0, 0)), null);
  // Nor a page that carries the header of a PDF further down, to pass for one.
  assert.equal(detectMime(bytesOf("<html><script>alert(1)</script>", 0x0a, "%PDF-1.7", 0x0a)), null);
  // Blank space before the header is still a PDF.
  assert.equal(detectMime(bytesOf(0x0d, 0x0a, " ", "%PDF-1.7")), "application/pdf");
  assert.equal(detectMime(new Uint8Array()), null);
});

/** A ZIP that stores the given entries as they are, with its central directory (what any archiver reads). */
function storedZip(entries: Record<string, Uint8Array>): Uint8Array {
  const parts: number[] = [];
  const central: number[] = [];
  const u16 = (out: number[], v: number) => out.push(v & 255, (v >> 8) & 255);
  const u32 = (out: number[], v: number) => out.push(v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255);
  for (const [name, data] of Object.entries(entries)) {
    const offset = parts.length;
    const label = [...new TextEncoder().encode(name)];
    u32(parts, 0x04034b50);
    [20, 0, 0, 0, 0].forEach((v) => u16(parts, v));
    u32(parts, 0);
    u32(parts, data.length);
    u32(parts, data.length);
    u16(parts, label.length);
    u16(parts, 0);
    parts.push(...label, ...data);
    u32(central, 0x02014b50);
    [20, 20, 0, 0, 0, 0].forEach((v) => u16(central, v));
    u32(central, 0);
    u32(central, data.length);
    u32(central, data.length);
    [label.length, 0, 0, 0, 0].forEach((v) => u16(central, v));
    u32(central, 0);
    u32(central, offset);
    central.push(...label);
  }
  const end: number[] = [];
  const count = Object.keys(entries).length;
  u32(end, 0x06054b50);
  [0, 0, count, count].forEach((v) => u16(end, v));
  u32(end, central.length);
  u32(end, parts.length);
  u16(end, 0);
  return new Uint8Array([...parts, ...central, ...end]);
}

test("a plain ZIP is named by the names its directory lists, never by what its entries hold", () => {
  // What the platform packs of a carousel's JPEGs, even when a picture carries the bytes of an office part's name.
  const picture = bytesOf(0xff, 0xd8, 0xff, "xl/word/[Content_Types].xml");
  assert.equal(detectMime(storedZip({ "peca-01.jpg": picture, "peca-02.jpg": picture })), "application/zip");
  // A spreadsheet or a presentation stays unnamed, a Word document stays one.
  assert.equal(
    detectMime(storedZip({ "[Content_Types].xml": bytesOf("<x/>"), "xl/workbook.xml": bytesOf("<x/>") })),
    null,
  );
  assert.equal(detectMime(storedZip({ mimetype: bytesOf("application/vnd.oasis.opendocument.text") })), null);
  // A ZIP whose directory cannot be read is none.
  assert.equal(detectMime(bytesOf("PK", 0x03, 0x04, 0x14, 0, 0, 0, "peca-01.jpg")), null);
});

test("a Word document is told by the parts its package holds, never by its name", () => {
  const part = (name: string) => [0x50, 0x4b, 0x03, 0x04, 20, 0, 0, 0, 8, 0, name, 0, 0, "<xml/>"];
  // As a word processor writes it: the list of the package's types, then the text itself.
  assert.equal(
    detectMime(bytesOf(...part("[Content_Types].xml"), ...part("_rels/.rels"), ...part("word/document.xml"))),
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  );
  // A spreadsheet or a presentation is the same kind of package with other parts.
  assert.equal(detectMime(bytesOf(...part("[Content_Types].xml"), ...part("xl/workbook.xml"))), null);
  assert.equal(detectMime(bytesOf(...part("[Content_Types].xml"), ...part("ppt/presentation.xml"))), null);
  // A ZIP that only names the text, with no list of types, is no Word document; nor is the text's name alone.
  assert.equal(detectMime(bytesOf(...part("word/document.xml"))), null);
  assert.equal(detectMime(bytesOf("[Content_Types].xml word/document.xml")), null);
  // An old .doc, or a Word document protected by a password: a compound file, no ZIP.
  assert.equal(detectMime(bytesOf(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, "word/document.xml")), null);
});

test("what a messaging app carries is named too: a voice message, a recording, a video", () => {
  // Naming a type keeps nothing by itself: each purpose lists what it accepts
  // (`ref.file_purposes`), and an upload of a person lists no sound and no video.
  assert.equal(detectMime(bytesOf("OggS", 0, 2, 0, 0)), "audio/ogg");
  assert.equal(detectMime(bytesOf("#!AMR", 0x0a)), "audio/amr");
  assert.equal(detectMime(bytesOf("ID3", 4, 0, 0)), "audio/mpeg");
  assert.equal(detectMime(bytesOf(0xff, 0xfb, 0x90, 0x64)), "audio/mpeg");
  assert.equal(detectMime(bytesOf(0xff, 0xf1, 0x50, 0x80)), "audio/aac");
  assert.equal(detectMime(bytesOf(0, 0, 0, 0x18, "ftypM4A ", 0, 0)), "audio/mp4");
  assert.equal(detectMime(bytesOf(0, 0, 0, 0x18, "ftypisom", 0, 0)), "video/mp4");
  assert.equal(detectMime(bytesOf(0, 0, 0, 0x18, "ftypmp42", 0, 0)), "video/mp4");
  // A recorder that writes sound alone under a general brand: its one track says it is an audio.
  const handler = (type: string) => bytesOf(0, 0, 0, 0x21, "hdlr", 0, 0, 0, 0, 0, 0, 0, 0, type, 0, 0);
  const general = bytesOf(0, 0, 0, 0x18, "ftypmp42", 0, 0, 0, 0, "isommp42");
  const joined = (...parts: Uint8Array[]) => Uint8Array.from(parts.flatMap((part) => [...part]));
  assert.equal(detectMime(joined(general, handler("soun"))), "audio/mp4");
  assert.equal(detectMime(joined(general, handler("soun"), handler("vide"))), "video/mp4");
  assert.equal(detectMime(joined(general, handler("vide"))), "video/mp4");
  assert.equal(detectMime(bytesOf(0, 0, 0, 0x18, "ftyp3gp4", 0, 0)), "video/3gpp");
  // A container of a brand nobody listed is still nothing, and a photo is never taken for sound.
  assert.equal(detectMime(bytesOf(0, 0, 0, 0x18, "ftypqt  ", 0, 0)), null);
  assert.equal(detectMime(bytesOf(0xff, 0xd8, 0xff, 0xe0, 0, 0)), "image/jpeg");
  assert.equal(detectMime(bytesOf(0xff, 0x00, 0x00)), null);
});

test("a CMS SignedData (a .p7s) is told by its first element, in any form of length", () => {
  const oid = [0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x07, 0x02];
  assert.equal(detectMime(bytesOf(0x30, 0x80, ...oid, 0xa0)), "application/pkcs7-mime");
  assert.equal(detectMime(bytesOf(0x30, 0x20, ...oid, 0xa0)), "application/pkcs7-mime");
  assert.equal(detectMime(bytesOf(0x30, 0x82, 0x01, 0x00, ...oid, 0xa0)), "application/pkcs7-mime");
  // Another kind of CMS (data, 1.2.840.113549.1.7.1), or a length longer than four bytes, is none.
  assert.equal(detectMime(bytesOf(0x30, 0x80, ...oid.slice(0, -1), 0x01)), null);
  assert.equal(detectMime(bytesOf(0x30, 0x85, 0, 0, 0, 0, 1, ...oid)), null);
});
