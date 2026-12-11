import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { CASE_RULE_VERSION, type CaseFacts, caseFactsOf, caseState, stepOf } from "./caso.ts";

const opened = "2099-03-02T12:00:00.000Z";
const facts = (over: Partial<CaseFacts> = {}): CaseFacts => ({
  stage: "documents",
  stageSince: opened,
  openedAt: opened,
  isTest: false,
  authors: 1,
  minors: 0,
  link: { state: "none", madeAt: null, sentAt: null, openedAt: null },
  closed: null,
  ...over,
});
const day = (n: number) => new Date(Date.parse(opened) + n * 86_400_000).toISOString();

// The rule as a table of facts and the answer expected (docs/PLANO.md F3, "testes de tabela").
describe("caseState", () => {
  const table: { name: string; facts: CaseFacts; now: string; holder: string; why: string; line: string | null }[] = [
    {
      name: "a case with nobody to claim waits for the firm",
      facts: facts({ authors: 0 }),
      now: day(0),
      holder: "firm",
      why: "wait:author_missing",
      line: "author_missing",
    },
    {
      name: "a new case waits for the firm to send the link",
      facts: facts(),
      now: day(0),
      holder: "firm",
      why: "wait:link_to_send",
      line: "link_to_send",
    },
    {
      name: "an ended link waits for the firm",
      facts: facts({ link: { state: "ended", madeAt: day(0), sentAt: day(1), openedAt: day(1) } }),
      now: day(2),
      holder: "firm",
      why: "wait:link_ended",
      line: "link_ended",
    },
    {
      name: "a link made and not yet sent is still the firm's to send",
      facts: facts({ link: { state: "open", madeAt: day(1), sentAt: null, openedAt: null } }),
      now: day(2),
      holder: "firm",
      why: "wait:link_to_send",
      line: "link_to_send",
    },
    {
      name: "a link the client opened before the firm said it sent it waits for the client",
      facts: facts({ link: { state: "open", madeAt: day(1), sentAt: null, openedAt: day(1) } }),
      now: day(2),
      holder: "client",
      why: "wait:client_documents",
      line: "client_documents",
    },
    {
      name: "a link sent and not opened waits for the client",
      facts: facts({ link: { state: "open", madeAt: day(0), sentAt: day(1), openedAt: null } }),
      now: day(2),
      holder: "client",
      why: "wait:link_not_opened",
      line: "link_not_opened",
    },
    {
      name: "a link opened waits for the client's documents",
      facts: facts({ link: { state: "open", madeAt: day(0), sentAt: day(1), openedAt: day(1) } }),
      now: day(2),
      holder: "client",
      why: "wait:client_documents",
      line: "client_documents",
    },
    {
      name: "a closed case is with nobody",
      facts: facts({ stage: "closed", closed: { byOne: false, acknowledged: false } }),
      now: day(2),
      holder: "closed",
      why: "closed",
      line: null,
    },
    {
      name: "a case OneJur closed waits for a person to acknowledge it",
      facts: facts({ stage: "closed", closed: { byOne: true, acknowledged: false } }),
      now: day(2),
      holder: "closed",
      why: "closed",
      line: "closed_by_one",
    },
    {
      name: "a refused case is with nobody",
      facts: facts({ stage: "refused", closed: { byOne: false, acknowledged: false } }),
      now: day(2),
      holder: "closed",
      why: "refused",
      line: null,
    },
  ];
  for (const row of table) {
    it(row.name, () => {
      const state = caseState(row.facts, row.now);
      assert.equal(state.holder, row.holder);
      assert.equal(state.why, row.why);
      assert.equal(state.lines[0]?.code ?? null, row.line);
      assert.equal(state.ruleVersion, CASE_RULE_VERSION);
    });
  }

  it("counts a case as stopped once the wait passes its days, and says when it will", () => {
    const fresh = caseState(facts({ link: { state: "open", madeAt: day(0), sentAt: day(0), openedAt: null } }), day(1));
    assert.equal(fresh.flags.includes("stagnant"), false);
    assert.equal(fresh.nextChangeAt, day(7));
    const late = caseState(facts({ link: { state: "open", madeAt: day(0), sentAt: day(0), openedAt: null } }), day(8));
    assert.equal(late.flags.includes("stagnant"), true);
    assert.equal(late.nextChangeAt, null);
    assert.equal(caseState(facts(), day(4)).flags.includes("stagnant"), true, "the firm's wait is shorter");
  });

  it("marks only the tabs where the firm has something to do", () => {
    assert.deepEqual(caseState(facts(), day(0)).tabMarks, { cliente: 1 });
    assert.deepEqual(
      caseState(facts({ link: { state: "open", madeAt: day(0), sentAt: day(0), openedAt: day(0) } }), day(0)).tabMarks,
      {},
    );
  });

  it("flags a test case and one with a minor", () => {
    assert.deepEqual(caseState(facts({ isTest: true, minors: 1 }), day(0)).flags, ["test", "minor"]);
  });

  it("gives the same state for the same facts and instant", () => {
    assert.deepEqual(caseState(facts(), day(1)), caseState(facts(), day(1)));
  });
});

describe("stepOf", () => {
  it("shows ready and filed as the filing, and a refusal as the end", () => {
    assert.equal(stepOf("ready"), "filing");
    assert.equal(stepOf("filed"), "filing");
    assert.equal(stepOf("refused"), "closed");
    assert.equal(stepOf("documents"), "documents");
  });
});

describe("caseFactsOf", () => {
  it("reads the database's facts", () => {
    const read = caseFactsOf({
      stage: "documents",
      stage_since: opened,
      opened_at: opened,
      is_test: true,
      authors: 2,
      minors: 1,
      link: { state: "open", made_at: opened, sent_at: opened, opened_at: null, expires_at: opened },
      closed: null,
    });
    assert.deepEqual(
      read,
      facts({
        isTest: true,
        authors: 2,
        minors: 1,
        link: { state: "open", madeAt: day(0), sentAt: opened, openedAt: null, expiresAt: opened },
      }),
    );
  });
  it("refuses what is not a case's facts", () => {
    assert.equal(caseFactsOf(null), null);
    assert.equal(caseFactsOf({ stage: "nowhere", stage_since: opened, opened_at: opened }), null);
    assert.equal(caseFactsOf({ stage: "documents", stage_since: "never", opened_at: opened }), null);
  });
  it("changes by itself when an open link's days end, if that comes before the case stops", () => {
    const open = { state: "open" as const, madeAt: day(0), sentAt: day(0), openedAt: null };
    assert.equal(caseState(facts({ link: { ...open, expiresAt: day(2) } }), day(1)).nextChangeAt, day(2));
    assert.equal(caseState(facts({ link: { ...open, expiresAt: day(30) } }), day(1)).nextChangeAt, day(7));
  });

  it("takes an unknown link as none and a bad count as zero", () => {
    const read = caseFactsOf({
      stage: "intake",
      stage_since: opened,
      opened_at: opened,
      authors: -1,
      link: { state: "x" },
    });
    assert.equal(read?.authors, 0);
    assert.equal(read?.link.state, "none");
  });
});
