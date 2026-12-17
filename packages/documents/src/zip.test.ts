import assert from "node:assert/strict";
import test from "node:test";

import { strToU8, unzipSync } from "fflate";

import { unzipFiles, zipFiles } from "./zip.ts";

test("the files go whole, in their names", () => {
  const zip = zipFiles([
    { name: "01-peticao-inicial.pdf", bytes: strToU8("um") },
    { name: "02-procuracao.pdf", bytes: strToU8("dois") },
  ]);
  const back = unzipSync(zip);
  assert.deepEqual(Object.keys(back), ["01-peticao-inicial.pdf", "02-procuracao.pdf"]);
  assert.equal(new TextDecoder().decode(back["02-procuracao.pdf"]), "dois");
});

test("a site's pages go compressed and come back whole, in their order", () => {
  const page = strToU8("<p>Olá</p>".repeat(200));
  const zip = zipFiles(
    [
      { name: "index.html", bytes: page },
      { name: "areas/consumidor/index.html", bytes: strToU8("<p>área</p>") },
    ],
    { level: 6 },
  );
  assert.ok(zip.byteLength < page.byteLength);
  const back = unzipFiles(zip);
  assert.deepEqual(
    back.map((file) => file.name),
    ["index.html", "areas/consumidor/index.html"],
  );
  assert.equal(new TextDecoder().decode(back[1]!.bytes), "<p>área</p>");
});

test("a ZIP that opens past its limit is refused", () => {
  const zip = zipFiles([{ name: "a.html", bytes: new Uint8Array(4096) }], { level: 6 });
  assert.throws(() => unzipFiles(zip, 1024), /zip_too_large/);
});
