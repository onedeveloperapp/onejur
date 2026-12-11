import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CODE_ALPHABET,
  formatVerifyCode,
  newVerifyCode,
  normalizeVerifyCode,
  verifyUrlFor,
} from "@onejur/documents/codes";

test("a new code is twelve characters of the alphabet, and two are never the same", () => {
  const a = newVerifyCode();
  const b = newVerifyCode();
  assert.match(a, /^[A-HJKMNP-Z2-9]{12}$/u);
  assert.notEqual(a, b);
  assert.ok([...a].every((c) => CODE_ALPHABET.includes(c)));
});

test("a byte past the alphabet's last round is drawn again, never folded into it", () => {
  // 248 and up would favour the first letters: only the bytes below are used.
  let round = 0;
  const code = newVerifyCode((bytes) => {
    round += 1;
    return bytes.fill(round === 1 ? 250 : 0);
  });
  assert.equal(code, "AAAAAAAAAAAA");
  assert.equal(round, 2);
});

test("what a person types is read as a code, or as nothing", () => {
  assert.equal(normalizeVerifyCode("abcd-efgh-jkmn"), "ABCDEFGHJKMN");
  assert.equal(normalizeVerifyCode(" ABCD EFGH JKMN "), "ABCDEFGHJKMN");
  assert.equal(normalizeVerifyCode("ABCD-EFGH-JKM0"), null);
  assert.equal(normalizeVerifyCode("ABCD-EFGH-JKMI"), null);
  assert.equal(normalizeVerifyCode("ABCD-EFGH"), null);
  assert.equal(normalizeVerifyCode(null), null);
});

test("printed in groups of four, checked at its address", () => {
  assert.equal(formatVerifyCode("ABCDEFGHJKMN"), "ABCD-EFGH-JKMN");
  assert.equal(
    verifyUrlFor("https://app.exemplo.com.br/", "ABCDEFGHJKMN"),
    "https://app.exemplo.com.br/verificar/ABCDEFGHJKMN",
  );
});
