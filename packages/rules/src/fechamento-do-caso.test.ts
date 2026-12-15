import assert from "node:assert/strict";
import { test } from "node:test";

import { caseClosing, CLOSING_RULE_VERSION, keepClosing, type ClosingNeed } from "./fechamento-do-caso.ts";

const need = (state: string, since: string | null, essential = true): ClosingNeed => ({ essential, state, since });

test("the rule says its version", () => {
  assert.equal(CLOSING_RULE_VERSION, "fechamento-v1");
  assert.equal(caseClosing({ signed: [], needs: [] }).ruleVersion, "fechamento-v1");
});

test("a case closes on the later of the first signature and the last essential document accepted", () => {
  const closing = caseClosing({
    signed: ["2026-11-10T15:00:00Z", "2026-11-09T15:00:00Z"],
    needs: [need("accepted", "2026-11-05T10:00:00Z"), need("accepted", "2026-11-12T02:30:00Z")],
  });
  assert.equal(closing.signedAt, "2026-11-09T15:00:00.000Z");
  assert.equal(closing.papersAt, "2026-11-12T02:30:00.000Z");
  assert.equal(closing.closedAt, "2026-11-12T02:30:00.000Z");
  // 23:30 in Brasília: the day is the 11th there.
  assert.equal(closing.closedOn, "2026-11-11");
});

test("the signature after the documents closes the case on its own day", () => {
  const closing = caseClosing({
    signed: ["2026-11-20T13:00:00Z"],
    needs: [need("accepted", "2026-11-05T10:00:00Z")],
  });
  assert.equal(closing.closedOn, "2026-11-20");
});

test("nothing closes while a fact is missing", () => {
  const cases = [
    { signed: [], needs: [need("accepted", "2026-11-05T10:00:00Z")] },
    { signed: [null], needs: [need("accepted", "2026-11-05T10:00:00Z")] },
    { signed: ["2026-11-09T15:00:00Z"], needs: [] },
    {
      signed: ["2026-11-09T15:00:00Z"],
      needs: [need("accepted", "2026-11-05T10:00:00Z"), need("refused", "2026-11-06T10:00:00Z")],
    },
    { signed: ["2026-11-09T15:00:00Z"], needs: [need("checking", "2026-11-06T10:00:00Z")] },
    { signed: ["2026-11-09T15:00:00Z"], needs: [need("accepted", null)] },
    // Only what is not essential: no essential document was ever asked.
    { signed: ["2026-11-09T15:00:00Z"], needs: [need("accepted", "2026-11-05T10:00:00Z", false)] },
  ];
  for (const facts of cases) {
    const closing = caseClosing(facts);
    assert.equal(closing.closedAt, null, JSON.stringify(facts));
    assert.equal(closing.closedOn, null);
  }
});

test("a document that is not essential neither holds nor moves the closing", () => {
  const closing = caseClosing({
    signed: ["2026-11-09T15:00:00Z"],
    needs: [
      need("accepted", "2026-11-05T10:00:00Z"),
      need("owed", "2026-11-01T10:00:00Z", false),
      need("accepted", "2026-11-30T10:00:00Z", false),
    ],
  });
  assert.equal(closing.closedAt, "2026-11-09T15:00:00.000Z");
});

test("a case closes once", () => {
  const kept = caseClosing({ signed: ["2026-11-09T15:00:00Z"], needs: [need("accepted", "2026-11-05T10:00:00Z")] });
  const later = caseClosing({ signed: ["2026-11-09T15:00:00Z"], needs: [need("refused", "2026-12-01T10:00:00Z")] });
  assert.equal(keepClosing(kept, later), kept);
  assert.equal(keepClosing(null, later), later);
  const open = caseClosing({ signed: [], needs: [] });
  assert.equal(keepClosing(open, kept), kept);
});
