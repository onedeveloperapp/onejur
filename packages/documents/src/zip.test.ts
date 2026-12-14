import assert from "node:assert/strict";
import test from "node:test";

import { strToU8, unzipSync } from "fflate";

import { zipFiles } from "./zip.ts";

test("the files go whole, in their names", () => {
  const zip = zipFiles([
    { name: "01-peticao-inicial.pdf", bytes: strToU8("um") },
    { name: "02-procuracao.pdf", bytes: strToU8("dois") },
  ]);
  const back = unzipSync(zip);
  assert.deepEqual(Object.keys(back), ["01-peticao-inicial.pdf", "02-procuracao.pdf"]);
  assert.equal(new TextDecoder().decode(back["02-procuracao.pdf"]), "dois");
});
