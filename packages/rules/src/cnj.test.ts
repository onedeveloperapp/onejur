import assert from "node:assert/strict";
import test from "node:test";

import { cnjCheckDigits, composeCnj, formatCnj, isValidCnj, parseCnj } from "./cnj.ts";

/**
 * The check digits computed the second way Annex VIII of Resolução CNJ 65/2008 describes (V: in three steps, for
 * machines without the precision for 20 digits), with plain numbers. Written apart from `cnj.ts`, so the two have to
 * agree.
 */
function annexFactored(sequence: string, yearSegmentCourt: string, origin: string): string {
  const r1 = Number(sequence) % 97;
  const r2 = Number(`${r1}${yearSegmentCourt}`) % 97;
  const r3 = Number(`${r2}${origin}00`) % 97;
  return String(98 - r3).padStart(2, "0");
}

// Every number here is made by the rule itself, of the year 2099: no real lawsuit carries one.
test("the check digits follow Annex VIII, computed whole or in its three steps", () => {
  const numbers: [string, string, string][] = [
    ["0000001", "09", "0051"],
    ["1234567", "26", "0100"],
    ["9999999", "07", "0000"],
    ["0004200", "19", "0001"],
    ["5012345", "16", "0014"],
  ];
  for (const [sequence, court, origin] of numbers) {
    const whole = cnjCheckDigits(`${sequence}20998${court}${origin}`);
    assert.equal(whole, annexFactored(sequence, `20998${court}`, origin), `${sequence} ${court}`);
    // VI: the whole number with its check digits at the end, modulo 97, is 1.
    assert.equal(BigInt(`${sequence}20998${court}${origin}${whole}`) % 97n, 1n);
  }
});

test("a number is read with or without its mask, and one with a wrong digit is not a number", () => {
  const digits = composeCnj({ sequence: 1234567, year: 2099, court: "09", origin: 51 });
  assert.equal(digits.length, 20);
  const masked = formatCnj(digits);
  assert.match(masked ?? "", /^1234567-\d{2}\.2099\.8\.09\.0051$/);
  assert.deepEqual(parseCnj(masked), parseCnj(` ${digits} `));
  const parsed = parseCnj(digits);
  assert.ok(parsed);
  assert.deepEqual(
    {
      sequence: parsed.sequence,
      year: parsed.year,
      segment: parsed.segment,
      court: parsed.court,
      origin: parsed.origin,
    },
    { sequence: "1234567", year: "2099", segment: "8", court: "09", origin: "0051" },
  );

  // Every single digit changed, anywhere, breaks the check.
  for (let position = 0; position < 20; position += 1) {
    const wrong = digits.slice(0, position) + String((Number(digits[position]) + 1) % 10) + digits.slice(position + 1);
    assert.equal(isValidCnj(wrong), false, `position ${position}`);
  }
  // So does swapping two neighbours, the commonest typing slip.
  const swapped = digits.slice(0, 2) + digits[3] + digits[2] + digits.slice(4);
  if (swapped !== digits) assert.equal(isValidCnj(swapped), false);

  for (const nothing of [null, undefined, "", "123", "1234567-89.2099.8.09", "a".repeat(20)]) {
    assert.equal(parseCnj(nothing), null);
    assert.equal(formatCnj(nothing), null);
  }
  assert.throws(() => cnjCheckDigits("123"));
});
