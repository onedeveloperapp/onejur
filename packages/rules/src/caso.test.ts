import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  CASE_RULE_VERSION,
  type CaseFacts,
  caseFactsOf,
  caseState,
  NO_NEEDS,
  NO_ACCOUNT,
  NO_LAWSUIT,
  NO_PAPERS,
  type NeedsFacts,
  stepOf,
} from "./caso.ts";

const opened = "2099-03-02T12:00:00.000Z";
/** A new case: the identity and the proof of address of its claimant, owed since it opened. */
const owing: NeedsFacts = { ...NO_NEEDS, total: 2, essentialOwed: 2, owedSince: opened };
const signedPapers = { ...NO_PAPERS, total: 1, issued: 1, signed: 1, account: true, sendAuto: true };
const facts = (over: Partial<CaseFacts> = {}): CaseFacts => ({
  stage: "documents",
  stageSince: opened,
  openedAt: opened,
  isTest: false,
  authors: 1,
  minors: 0,
  link: { state: "none", madeAt: null, sentAt: null, openedAt: null },
  needs: owing,
  closed: null,
  ...over,
});
const day = (n: number) => new Date(Date.parse(opened) + n * 86_400_000).toISOString();
const openLink = { state: "open" as const, madeAt: day(0), sentAt: day(1), openedAt: day(1) };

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
      name: "a refused document is the client's again, since it was refused",
      facts: facts({ link: openLink, needs: { ...owing, essentialOwed: 1, checking: 0, owedSince: day(3) } }),
      now: day(4),
      holder: "client",
      why: "wait:client_documents",
      line: "client_documents",
    },
    {
      name: "documents sent and being checked are OneJur's",
      facts: facts({ link: openLink, needs: { ...owing, essentialOwed: 0, checking: 2, owedSince: null } }),
      now: day(2),
      holder: "platform",
      why: "documents_checking",
      line: "documents_checking",
    },
    {
      name: "a document that waits for a person is the firm's to decide",
      facts: facts({
        link: openLink,
        needs: { ...owing, essentialOwed: 0, toDecide: 1, owedSince: null, decideSince: day(2) },
      }),
      now: day(3),
      holder: "firm",
      why: "wait:documents_to_decide",
      line: "documents_to_decide",
    },
    {
      name: "a check that failed waits for a person",
      facts: facts({ link: openLink, needs: { ...owing, essentialOwed: 0, failed: 1, checking: 1, owedSince: null } }),
      now: day(3),
      holder: "firm",
      why: "wait:documents_to_decide",
      line: "document_check_failed",
    },
    {
      name: "only a document that is not essential owed: the client's, while its days last",
      facts: facts({
        link: openLink,
        needs: { ...owing, essentialOwed: 0, dispensableOwed: 1, owedSince: day(0), dispensableUntil: day(8) },
      }),
      now: day(3),
      holder: "client",
      why: "wait:client_dispensable",
      line: "client_dispensable",
    },
    {
      name: "once its days end, the case goes on without it",
      facts: facts({
        link: openLink,
        needs: { ...owing, essentialOwed: 0, dispensableOwed: 1, owedSince: day(0), dispensableUntil: day(8) },
      }),
      now: day(9),
      holder: "platform",
      why: "documents_done",
      line: "papers_next",
    },
    {
      name: "everything settled: what comes next is OneJur's",
      facts: facts({ link: openLink, needs: { ...NO_NEEDS, total: 2 } }),
      now: day(3),
      holder: "platform",
      why: "documents_done",
      line: "papers_next",
    },
    {
      name: "a paper the record cannot fill waits for the firm",
      facts: facts({
        link: openLink,
        needs: { ...NO_NEEDS, total: 2 },
        papers: { ...NO_PAPERS, total: 1, incomplete: 1, heldSince: day(2) },
      }),
      now: day(3),
      holder: "firm",
      why: "wait:paper_incomplete",
      line: "paper_incomplete",
    },
    {
      name: "a paper whose issue failed waits for the firm",
      facts: facts({ link: openLink, needs: { ...NO_NEEDS, total: 2 }, papers: { ...NO_PAPERS, total: 1, failed: 1 } }),
      now: day(3),
      holder: "firm",
      why: "wait:paper_failed",
      line: "paper_failed",
    },
    {
      name: "a paper being issued is OneJur's work",
      facts: facts({
        link: openLink,
        needs: { ...NO_NEEDS, total: 2 },
        papers: { ...NO_PAPERS, total: 1, issuing: 1 },
      }),
      now: day(3),
      holder: "platform",
      why: "papers_issuing",
      line: "papers_issuing",
    },
    {
      name: "the papers issued: sending them to be signed comes next",
      facts: facts({ link: openLink, needs: { ...NO_NEEDS, total: 2 }, papers: { ...NO_PAPERS, total: 1, issued: 1 } }),
      now: day(3),
      holder: "platform",
      why: "papers_issued",
      line: "signature_next",
    },
    {
      name: "an issued paper with no signature account waits for the firm to connect one",
      facts: facts({
        link: openLink,
        needs: { ...NO_NEEDS, total: 2 },
        papers: { ...NO_PAPERS, total: 1, issued: 1, toSend: 1, account: false, sendAuto: true },
      }),
      now: day(3),
      holder: "firm",
      why: "wait:signature_account",
      line: "signature_account",
    },
    {
      name: "where a person sends the papers, an issued one waits for them",
      facts: facts({
        link: openLink,
        needs: { ...NO_NEEDS, total: 2 },
        papers: { ...NO_PAPERS, total: 1, issued: 1, toSend: 1, account: true, sendAuto: false },
      }),
      now: day(3),
      holder: "firm",
      why: "wait:signature_to_send",
      line: "signature_to_send",
    },
    {
      name: "where OneJur sends alone, it is sending",
      facts: facts({
        link: openLink,
        needs: { ...NO_NEEDS, total: 2 },
        papers: { ...NO_PAPERS, total: 1, issued: 1, sending: 1, account: true, sendAuto: true },
      }),
      now: day(3),
      holder: "platform",
      why: "papers_sending",
      line: "papers_sending",
    },
    {
      name: "sent, the client signs",
      facts: facts({
        link: openLink,
        needs: { ...NO_NEEDS, total: 2 },
        papers: { ...NO_PAPERS, total: 1, issued: 1, signing: 1, signingSince: day(3), account: true, sendAuto: true },
      }),
      now: day(4),
      holder: "client",
      why: "wait:client_signature",
      line: "client_signature",
    },
    {
      name: "a refused request waits for a person, never sent again alone",
      facts: facts({
        link: openLink,
        needs: { ...NO_NEEDS, total: 2 },
        papers: { ...NO_PAPERS, total: 1, issued: 1, ended: 1, endedSince: day(3), account: true, sendAuto: true },
      }),
      now: day(4),
      holder: "firm",
      why: "wait:signature_ended",
      line: "signature_ended",
    },
    {
      name: "a request with no answer waits for a person",
      facts: facts({
        link: openLink,
        needs: { ...NO_NEEDS, total: 2 },
        papers: { ...NO_PAPERS, total: 1, issued: 1, stuck: 1, account: true, sendAuto: true },
      }),
      now: day(4),
      holder: "firm",
      why: "wait:signature_stuck",
      line: "signature_stuck",
    },
    {
      name: "every paper signed and no account yet: the client tells what happened",
      facts: facts({
        link: openLink,
        needs: { ...NO_NEEDS, total: 2 },
        papers: signedPapers,
      }),
      now: day(5),
      holder: "client",
      why: "wait:client_account",
      line: "client_account",
    },
    {
      name: "the account came: OneJur puts its facts in order",
      facts: facts({
        link: openLink,
        needs: { ...NO_NEEDS, total: 2 },
        papers: signedPapers,
        account: { ...NO_ACCOUNT, total: 1, transcribing: 1 },
      }),
      now: day(5),
      holder: "platform",
      why: "account_ordering",
      line: "account_ordering",
    },
    {
      name: "the order waits for a person of the firm to check it",
      facts: facts({
        link: openLink,
        needs: { ...NO_NEEDS, total: 2 },
        papers: signedPapers,
        account: { ...NO_ACCOUNT, total: 1, ready: 1, order: "to_approve", since: day(5) },
      }),
      now: day(5),
      holder: "firm",
      why: "wait:account_to_approve",
      line: "account_to_approve",
    },
    {
      name: "the order OneJur could not write waits for the firm",
      facts: facts({
        link: openLink,
        needs: { ...NO_NEEDS, total: 2 },
        papers: signedPapers,
        account: { ...NO_ACCOUNT, total: 1, failed: 1, order: "failed" },
      }),
      now: day(5),
      holder: "firm",
      why: "wait:account_failed",
      line: "account_failed",
    },
    {
      name: "the order is ready: the client confirms it on the link",
      facts: facts({
        link: openLink,
        needs: { ...NO_NEEDS, total: 2 },
        papers: signedPapers,
        account: { ...NO_ACCOUNT, total: 1, ready: 1, order: "ready" },
      }),
      now: day(5),
      holder: "client",
      why: "wait:client_confirms_order",
      line: "client_confirms_order",
    },
    {
      name: "the order says what the account lacks: the client answers it",
      facts: facts({
        link: openLink,
        needs: { ...NO_NEEDS, total: 2 },
        papers: signedPapers,
        account: { ...NO_ACCOUNT, total: 1, ready: 1, order: "ready", questionsOpen: 2 },
      }),
      now: day(5),
      holder: "client",
      why: "wait:client_answers",
      line: "client_answers",
    },
    {
      name: "still lacking past the rounds: a sócio or an advogado goes on",
      facts: facts({
        link: openLink,
        needs: { ...NO_NEEDS, total: 2 },
        papers: signedPapers,
        account: { ...NO_ACCOUNT, total: 1, ready: 1, order: "ready", unanswered: true },
      }),
      now: day(5),
      holder: "firm",
      why: "wait:account_unanswered",
      line: "account_unanswered",
    },
    {
      name: "said wrong past the rounds: a person of the firm reads what the client said",
      facts: facts({
        link: openLink,
        needs: { ...NO_NEEDS, total: 2 },
        papers: signedPapers,
        account: { ...NO_ACCOUNT, total: 1, ready: 1, order: "ready", clientAnswer: "contested" },
      }),
      now: day(5),
      holder: "firm",
      why: "wait:order_contested",
      line: "order_contested",
    },
    {
      name: "confirmed by the client: the piece comes next",
      facts: facts({
        link: openLink,
        needs: { ...NO_NEEDS, total: 2 },
        papers: signedPapers,
        account: { ...NO_ACCOUNT, total: 1, ready: 1, order: "ready", clientAnswer: "confirmed" },
      }),
      now: day(5),
      holder: "platform",
      why: "lawsuit_next",
      line: "lawsuit_next",
    },
    {
      name: "the plan OneJur made waits for a person to confirm it",
      facts: facts({
        link: openLink,
        needs: { ...NO_NEEDS, total: 2 },
        papers: signedPapers,
        account: { ...NO_ACCOUNT, total: 1, ready: 1, order: "ready", clientAnswer: "confirmed" },
        lawsuit: { planned: 1, toConfirm: 1, noOpponent: 0, piece: "none", pieceSince: null },
      }),
      now: day(5),
      holder: "firm",
      why: "wait:lawsuit_to_confirm",
      line: "lawsuit_to_confirm",
    },
    {
      name: "OneJur writes the petition, then it waits for a lawyer, then it goes to be filed",
      facts: facts({
        link: openLink,
        needs: { ...NO_NEEDS, total: 2 },
        papers: signedPapers,
        account: { ...NO_ACCOUNT, total: 1, ready: 1, order: "ready", clientAnswer: "confirmed" },
        lawsuit: { planned: 1, toConfirm: 0, noOpponent: 0, piece: "review", pieceSince: day(5) },
      }),
      now: day(6),
      holder: "firm",
      why: "wait:piece_review",
      line: "piece_review",
    },
    {
      name: "an issued petition: the filing comes next",
      facts: facts({
        link: openLink,
        needs: { ...NO_NEEDS, total: 2 },
        papers: signedPapers,
        account: { ...NO_ACCOUNT, total: 1, ready: 1, order: "ready", clientAnswer: "confirmed" },
        lawsuit: { planned: 1, toConfirm: 0, noOpponent: 0, piece: "issued", pieceSince: day(5) },
      }),
      now: day(6),
      holder: "platform",
      why: "filing_next",
      line: "filing_next",
    },
    {
      name: "a case that asks nothing needs no link to go on",
      facts: facts({ needs: NO_NEEDS }),
      now: day(0),
      holder: "platform",
      why: "documents_done",
      line: "papers_next",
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
      name: "a lawsuit in court is the court's, and never stopped",
      facts: facts({ stage: "filed", needs: NO_NEEDS }),
      now: day(40),
      holder: "court",
      why: "in_court",
      line: null,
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
      needs: { total: 2, essential_owed: 2, owed_since: opened },
      papers: { total: 1, incomplete: 1, held_since: opened },
      closed: null,
    });
    assert.deepEqual(
      read,
      facts({
        isTest: true,
        authors: 2,
        minors: 1,
        link: { state: "open", madeAt: day(0), sentAt: opened, openedAt: null, expiresAt: opened },
        papers: {
          ...NO_PAPERS,
          total: 1,
          incomplete: 1,
          heldSince: opened,
          toSend: 0,
          sending: 0,
          signing: 0,
          signed: 0,
          ended: 0,
          stuck: 0,
          signingSince: null,
          endedSince: null,
          account: false,
          sendAuto: false,
        },
        account: NO_ACCOUNT,
        lawsuit: NO_LAWSUIT,
      }),
    );
  });
  it("refuses what is not a case's facts", () => {
    assert.equal(caseFactsOf(null), null);
    assert.equal(caseFactsOf({ stage: "nowhere", stage_since: opened, opened_at: opened }), null);
    assert.equal(caseFactsOf({ stage: "documents", stage_since: "never", opened_at: opened }), null);
  });
  it("changes by itself when a document that is not essential stops being waited for", () => {
    const waiting = facts({
      link: { ...openLink, expiresAt: day(30) },
      needs: { ...owing, essentialOwed: 0, dispensableOwed: 1, owedSince: day(0), dispensableUntil: day(5) },
    });
    assert.equal(caseState(waiting, day(2)).nextChangeAt, day(5));
  });
  it("says OneJur's check beside the client's wait, and the firm's decision as the firm's", () => {
    const both = caseState(
      facts({ link: openLink, needs: { ...owing, essentialOwed: 1, checking: 1, toDecide: 1, decideSince: day(2) } }),
      day(3),
    );
    assert.equal(both.holder, "client");
    assert.deepEqual(
      both.lines.map((line) => `${line.owner}:${line.code}`),
      ["client:client_documents", "firm:documents_to_decide", "platform:documents_checking"],
    );
    assert.deepEqual(both.tabMarks, { documentos: 1 });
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
