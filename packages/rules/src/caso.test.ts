import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  CASE_RULE_VERSION,
  CASE_TABS,
  type CaseFacts,
  caseFactsOf,
  caseState,
  NO_NEEDS,
  NO_ACCOUNT,
  NO_COURT,
  NO_FILING,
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
      name: "an issued petition with nothing of its filing yet: OneJur asks the package next",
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
      name: "an issued petition whose package nobody asked, where a person asks it, waits for the firm",
      facts: facts({
        link: openLink,
        needs: { ...NO_NEEDS, total: 2 },
        papers: signedPapers,
        account: { ...NO_ACCOUNT, total: 1, ready: 1, order: "ready", clientAnswer: "confirmed" },
        lawsuit: { planned: 1, toConfirm: 0, noOpponent: 0, piece: "issued", pieceSince: day(5) },
        filing: { ...NO_FILING, toRequest: 1, alone: false },
      }),
      now: day(6),
      holder: "firm",
      why: "wait:package_request",
      line: "package_request",
    },
    {
      name: "a package ready waits for the lawyer, never said as OneJur's",
      facts: facts({
        link: openLink,
        needs: { ...NO_NEEDS, total: 2 },
        papers: signedPapers,
        account: { ...NO_ACCOUNT, total: 1, ready: 1, order: "ready", clientAnswer: "confirmed" },
        lawsuit: { planned: 1, toConfirm: 0, noOpponent: 0, piece: "issued", pieceSince: day(5) },
        filing: { ...NO_FILING, ready: 1, since: day(6) },
      }),
      now: day(6),
      holder: "firm",
      why: "wait:filing_ready",
      line: "filing_ready",
    },
    {
      name: "OneJur filing the batch has the case",
      facts: facts({
        link: openLink,
        needs: { ...NO_NEEDS, total: 2 },
        papers: signedPapers,
        account: { ...NO_ACCOUNT, total: 1, ready: 1, order: "ready", clientAnswer: "confirmed" },
        lawsuit: { planned: 1, toConfirm: 0, noOpponent: 0, piece: "issued", pieceSince: day(5) },
        filing: { ...NO_FILING, running: 1, since: day(6) },
      }),
      now: day(6),
      holder: "platform",
      why: "filing_running",
      line: "filing_running",
    },
    {
      name: "the court's code OneJur's browser waits for is the lawyer's turn",
      facts: facts({
        link: openLink,
        needs: { ...NO_NEEDS, total: 2 },
        papers: signedPapers,
        account: { ...NO_ACCOUNT, total: 1, ready: 1, order: "ready", clientAnswer: "confirmed" },
        lawsuit: { planned: 1, toConfirm: 0, noOpponent: 0, piece: "issued", pieceSince: day(5) },
        filing: { ...NO_FILING, running: 1, code: 1, since: day(6) },
      }),
      now: day(6),
      holder: "firm",
      why: "wait:filing_code",
      line: "filing_code",
    },
    {
      name: "a filing whose answer was not read waits for the lawyer to check the court, before anything else",
      facts: facts({
        link: openLink,
        needs: { ...NO_NEEDS, total: 2 },
        papers: signedPapers,
        account: { ...NO_ACCOUNT, total: 1, ready: 1, order: "ready", clientAnswer: "confirmed" },
        lawsuit: { planned: 1, toConfirm: 0, noOpponent: 0, piece: "issued", pieceSince: day(5) },
        filing: { ...NO_FILING, unknown: 1, ready: 1, since: day(6) },
      }),
      now: day(6),
      holder: "firm",
      why: "wait:filing_unknown",
      line: "filing_unknown",
    },
    {
      name: "with the firm's WhatsApp, OneJur writes the link while the client's conversation is open",
      facts: facts({ link: { state: "none", madeAt: null, sentAt: null, openedAt: null, byOne: "sending" } }),
      now: day(0),
      holder: "platform",
      why: "link_sending",
      line: "link_sending",
    },
    {
      name: "with the firm's WhatsApp, OneJur writes the link once the client writes, never the firm's task",
      facts: facts({ link: { state: "none", madeAt: null, sentAt: null, openedAt: null, byOne: "on_message" } }),
      now: day(0),
      holder: "platform",
      why: "wait:link_on_message",
      line: "link_on_message",
    },
    {
      name: "a client with no WhatsApp leaves the link to the firm, saying why",
      facts: facts({ link: { state: "none", madeAt: null, sentAt: null, openedAt: null, byOne: "no_phone" } }),
      now: day(0),
      holder: "firm",
      why: "wait:link_to_send",
      line: "link_to_send_no_phone",
    },
    {
      name: "a link the firm made and did not send stays the firm's, even with the WhatsApp on",
      facts: facts({ link: { state: "open", madeAt: day(0), sentAt: null, openedAt: null, byOne: "on_message" } }),
      now: day(0),
      holder: "firm",
      why: "wait:link_to_send",
      line: "link_to_send",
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
      name: "a lawsuit in court says first the hearing whose client was not told",
      facts: facts({
        stage: "filed",
        needs: NO_NEEDS,
        court: {
          ...NO_COURT,
          ackOwed: 1,
          ackSince: day(38),
          open: 1,
          nextDue: "2099-04-15",
          unnotified: 1,
          nextHearing: day(43),
        },
      }),
      now: day(40),
      holder: "court",
      why: "in_court",
      line: "hearing_client_unnotified",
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

  it("lists the six tabs in the order of the case's way", () => {
    assert.deepEqual([...CASE_TABS], ["cliente", "documentos", "acao", "processo", "dinheiro", "historico"]);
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

  it("says every thing a lawsuit in court asks, with its owner and its day, and marks the tab of the process", () => {
    const state = caseState(
      facts({
        stage: "filed",
        link: openLink,
        needs: { ...owing, essentialOwed: 2, owedSince: day(2) },
        court: {
          ...NO_COURT,
          ackOwed: 1,
          ackSince: day(38),
          counting: 1,
          open: 2,
          nextDue: "2099-04-15",
          nextHearing: day(43),
          unnotified: 1,
          noAttendee: 1,
        },
      }),
      day(40),
    );
    assert.equal(state.holder, "court");
    assert.equal(state.stagnantAfter, null);
    assert.deepEqual(
      state.lines.map((line) => `${line.owner}:${line.code}:${line.card}`),
      [
        "firm:hearing_client_unnotified:audiencias",
        "firm:publication_ack:publicacoes",
        "firm:deadline_open:prazos",
        "firm:hearing_no_attendee:audiencias",
        "platform:deadline_counting:prazos",
        "client:client_documents:documentos",
      ],
    );
    assert.equal(state.lines.find((line) => line.code === "deadline_open")?.due, "2099-04-15");
    assert.equal(state.lines.find((line) => line.code === "publication_ack")?.since, day(38));
    assert.deepEqual(state.tabMarks, { processo: 4 });
    assert.equal(state.nextChangeAt, day(43), "the hearing that passes is read again at its start");
  });

  it("never gives OneJur's next step the turn while a lawyer's act waits, and says OneJur's next step apart", () => {
    const issued = {
      link: openLink,
      needs: { ...NO_NEEDS, total: 2 },
      papers: signedPapers,
      account: { ...NO_ACCOUNT, total: 1, ready: 1, order: "ready" as const, clientAnswer: "confirmed" as const },
      lawsuit: { planned: 1, toConfirm: 0, noOpponent: 0, piece: "issued" as const, pieceSince: day(5) },
    };
    const next = caseState(facts({ ...issued, filing: { ...NO_FILING, toRequest: 1, alone: true } }), day(6));
    assert.deepEqual(
      next.lines.map((line) => `${line.kind}:${line.code}:${line.card}:${line.tab}`),
      ["will:filing_next:protocolo:acao"],
    );
    for (const [over, code] of [
      [{ held: 1 }, "package_held"],
      [{ toSign: 1 }, "package_sign"],
      [{ confirm: 1 }, "filing_confirm"],
      [{ stopped: 1 }, "filing_stopped"],
      [{ refused: 1 }, "filing_refused"],
      [{ failed: 1 }, "package_failed"],
    ] as const) {
      const state = caseState(facts({ ...issued, filing: { ...NO_FILING, ...over } }), day(6));
      assert.equal(state.holder, "firm", code);
      assert.equal(state.lines[0]?.code, code);
      assert.equal(state.lines[0]?.card, "protocolo");
    }
    const building = caseState(facts({ ...issued, filing: { ...NO_FILING, building: 1, since: day(6) } }), day(6));
    assert.equal(building.holder, "platform");
    assert.equal(building.lines[0]?.kind, "doing");
    assert.equal(building.lines[0]?.code, "package_building");
  });

  it("gives the same state for the same facts and instant", () => {
    assert.deepEqual(caseState(facts(), day(1)), caseState(facts(), day(1)));
  });
});

describe("the path before the court (caso-v4)", () => {
  const settled = { ...NO_NEEDS, total: 2 };
  const ordered = { ...NO_ACCOUNT, total: 1, ready: 1, order: "ready" as const, clientAnswer: "confirmed" as const };
  const lawsuit = (piece: "writing" | "review" | "issued") =>
    ({ planned: 1, toConfirm: 0, noOpponent: 0, piece, pieceSince: day(5) }) as const;
  it("follows what holds the case now, never the stage nothing moves before the filing", () => {
    assert.equal(caseState(facts(), day(0)).step, "documents");
    assert.equal(caseState(facts({ link: openLink }), day(2)).step, "documents");
    assert.equal(caseState(facts({ link: openLink, needs: settled }), day(3)).step, "signature");
    const signing = { ...NO_PAPERS, total: 1, issued: 1, signing: 1, account: true, sendAuto: true };
    assert.equal(caseState(facts({ link: openLink, needs: settled, papers: signing }), day(4)).step, "signature");
    const account = { ...NO_ACCOUNT, total: 1, transcribing: 1 };
    assert.equal(
      caseState(facts({ link: openLink, needs: settled, papers: signedPapers, account }), day(5)).step,
      "drafting",
    );
    const writing = facts({
      link: openLink,
      needs: settled,
      papers: signedPapers,
      account: ordered,
      lawsuit: lawsuit("writing"),
    });
    assert.equal(caseState(writing, day(6)).step, "drafting");
  });
  it("is the filing once the petition is issued, even while the stage still says documents", () => {
    const issued = facts({
      link: openLink,
      needs: settled,
      papers: signedPapers,
      account: ordered,
      lawsuit: lawsuit("issued"),
    });
    const state = caseState(issued, day(6));
    assert.equal(state.why, "filing_next");
    assert.equal(state.step, "filing");
  });
  it("keeps the stage's own step and day for a case with nobody to act for", () => {
    const state = caseState(facts({ authors: 0 }), day(0));
    assert.equal(state.step, "documents");
    assert.equal(state.stepSince, facts().stageSince);
  });
});

describe("the court's side of the way", () => {
  const inCourt = (court: Partial<typeof NO_COURT>) =>
    caseState(facts({ stage: "filed", needs: NO_NEEDS, court: { ...NO_COURT, ...court } }), day(60));
  it("is the hearing until one is held, and again while another one is set ahead", () => {
    assert.equal(inCourt({}).step, "hearing");
    assert.equal(inCourt({ heldAt: day(50), nextHearing: day(70) }).step, "hearing");
  });
  it("is the judgment after the hearing, the payment after it, and closing the case after a payment", () => {
    assert.equal(inCourt({ heldAt: day(50) }).step, "judgment");
    assert.equal(inCourt({ heldAt: day(50), decidedAt: day(55) }).step, "payment");
    // A judgment with no hearing (the court may judge without one) still reaches the payment.
    assert.equal(inCourt({ decidedAt: day(55) }).step, "payment");
    assert.equal(inCourt({ decidedAt: day(55), paidAt: day(58) }).step, "closed");
  });
  it("keeps the day the case went to court as since when, and the court as who has it", () => {
    const state = inCourt({ heldAt: day(50), decidedAt: day(55) });
    assert.equal(state.stepSince, facts().stageSince);
    assert.equal(state.holder, "court");
    assert.equal(state.why, "in_court");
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
      link: {
        state: "open",
        made_at: opened,
        sent_at: opened,
        opened_at: null,
        expires_at: opened,
        by_one: "on_message",
      },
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
        link: { state: "open", madeAt: day(0), sentAt: opened, openedAt: null, expiresAt: opened, byOne: "on_message" },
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
        filing: NO_FILING,
        court: NO_COURT,
      }),
    );
  });
  it("reads the filing and the court as the database gives them, and a bad day as none", () => {
    const read = caseFactsOf({
      stage: "filed",
      stage_since: opened,
      opened_at: opened,
      filing: { to_request: 1, alone: true, ready: 2, code: 1, since: opened },
      court: {
        ack_owed: 1,
        ack_since: opened,
        open: 2,
        next_due: "2099-04-15",
        next_hearing: opened,
        unnotified: 1,
        held_at: opened,
        decided_at: "nunca",
      },
    });
    assert.deepEqual(read?.filing, { ...NO_FILING, toRequest: 1, alone: true, ready: 2, code: 1, since: opened });
    assert.deepEqual(read?.court, {
      ...NO_COURT,
      ackOwed: 1,
      ackSince: opened,
      open: 2,
      nextDue: "2099-04-15",
      nextHearing: opened,
      unnotified: 1,
      heldAt: opened,
      decidedAt: null,
      paidAt: null,
    });
    assert.equal(
      caseFactsOf({ stage: "filed", stage_since: opened, opened_at: opened, court: { next_due: "amanhã" } })?.court
        ?.nextDue,
      null,
    );
    assert.equal(
      caseFactsOf({ stage: "intake", stage_since: opened, opened_at: opened, link: { by_one: "x" } })?.link.byOne,
      "no_whatsapp",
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
