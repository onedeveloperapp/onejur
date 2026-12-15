import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { contractSplit, lateChargesOf, paymentParts } from "./encargos.ts";

describe("the contract's split of what came above", () => {
  it("takes the contract's fine on what was owed, at most the extra, and the rest as interest", () => {
    assert.deepEqual(contractSplit(100000, 3500, { finePercent: 2, interestPercent: 1 }), {
      fineCents: 2000,
      interestCents: 1500,
    });
    assert.deepEqual(contractSplit(100000, 1500, { finePercent: 2, interestPercent: 1 }), {
      fineCents: 1500,
      interestCents: 0,
    });
  });
  it("splits nothing with no terms, nothing above, or what a fine alone would not explain", () => {
    assert.equal(contractSplit(100000, 3500, null), null);
    assert.equal(contractSplit(100000, 0, { finePercent: 2, interestPercent: 1 }), null);
    assert.equal(contractSplit(100000, 3500, { finePercent: 0, interestPercent: 0 }), null);
    assert.equal(contractSplit(100000, 3500, { finePercent: 2, interestPercent: 0 }), null);
    assert.deepEqual(contractSplit(100000, 2000, { finePercent: 2, interestPercent: 0 }), {
      fineCents: 2000,
      interestCents: 0,
    });
  });
});

describe("what a bill's payments paid above it", () => {
  it("sums the fines, the interest and what nobody split", () => {
    assert.deepEqual(
      lateChargesOf([
        { extraCents: 3500, fineCents: 2000, interestCents: 1500, splitBy: "contract" },
        { extraCents: 800, fineCents: 0, interestCents: 0, splitBy: null },
      ]),
      { fineCents: 2000, interestCents: 1500, unsplitCents: 800, byContract: true },
    );
  });
});

describe("a payment by hand", () => {
  it("pays the whole rest, a part, or a part with a discount", () => {
    assert.deepEqual(paymentParts(100000, 103500, "whole"), { baseCents: 100000, extraCents: 3500, discountCents: 0 });
    assert.deepEqual(paymentParts(100000, 40000, "part"), { baseCents: 40000, extraCents: 0, discountCents: 0 });
    assert.deepEqual(paymentParts(100000, 90000, "discount"), {
      baseCents: 90000,
      extraCents: 0,
      discountCents: 10000,
    });
  });
  it("refuses an amount that does not fit the way said", () => {
    assert.equal(paymentParts(100000, 90000, "whole"), null);
    assert.equal(paymentParts(100000, 100000, "part"), null);
    assert.equal(paymentParts(100000, 0, "part"), null);
  });
});
