import assert from "node:assert/strict";
import test from "node:test";

import { clientNow, type ClientFacts } from "./cliente-agora.ts";

const base: ClientFacts = {
  case: { stage: "documents" },
  needs: [],
  signatures: [],
  account: { asked: false, questions: [], sent: 0, transcribing: 0, order: null },
};

test("a closed or refused case is closed, whatever it still lists", () => {
  assert.equal(clientNow({ ...base, case: { stage: "closed" }, needs: [{ state: "owed" }] }), "closed");
  assert.equal(clientNow({ ...base, case: { stage: "refused" } }), "closed");
});

test("a paper to sign comes before anything owed", () => {
  assert.equal(clientNow({ ...base, needs: [{ state: "owed" }], signatures: [{ state: "open" }] }), "sign");
});

test("the account: its questions, the order to confirm, the account to tell, then being organized", () => {
  const asked = { ...base.account!, asked: true };
  assert.equal(clientNow({ ...base, account: { ...asked, sent: 1, questions: [{}] } }), "questions");
  assert.equal(
    clientNow({
      ...base,
      account: { ...asked, sent: 1, order: { state: "ready", answer: null, chronology: "1. Fato." } },
    }),
    "order",
  );
  assert.equal(clientNow({ ...base, account: asked }), "account");
  assert.equal(clientNow({ ...base, account: { ...asked, sent: 1, transcribing: 1 } }), "organizing");
  assert.equal(
    clientNow({
      ...base,
      account: { ...asked, sent: 1, order: { state: "ordering", answer: null, chronology: null } },
    }),
    "organizing",
  );
});

test("questions not yet asked of the client do not count before the account is asked", () => {
  assert.equal(clientNow({ ...base, account: { ...base.account!, questions: [{}] } }), "firm");
});

test("documents: signed with nothing owed, owed, being checked, all received", () => {
  assert.equal(clientNow({ ...base, signatures: [{ state: "signed" }], needs: [{ state: "accepted" }] }), "signed");
  assert.equal(clientNow({ ...base, needs: [{ state: "refused" }, { state: "accepted" }] }), "documents");
  assert.equal(clientNow({ ...base, needs: [{ state: "checking" }] }), "checking");
  assert.equal(clientNow({ ...base, needs: [{ state: "accepted" }, { state: "not_have" }] }), "done");
  assert.equal(clientNow(base), "firm");
});
