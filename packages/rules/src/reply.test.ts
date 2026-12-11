import assert from "node:assert/strict";
import test from "node:test";

import { cleanReply, REPLY_MOST } from "./reply.ts";

test("an answer leaves with no dash, no exclamation mark and no emoji, its spaces single", () => {
  assert.equal(cleanReply("Recebemos — obrigado!"), "Recebemos, obrigado.");
  assert.equal(cleanReply("Tudo certo – seguimos!!!"), "Tudo certo, seguimos.");
  assert.equal(cleanReply("Olá 👋 tudo bem?"), "Olá tudo bem?");
  assert.equal(cleanReply("Pronto 👍🏽!"), "Pronto.");
  assert.equal(cleanReply("Boa viagem 🇧🇷, até 1️⃣ semana"), "Boa viagem, até 1 semana");
  assert.equal(cleanReply("Linha um  \n   linha   dois"), "Linha um\nlinha dois");
  assert.equal(cleanReply("Fim..."), "Fim.");
  // A hyphen inside a word is no dash.
  assert.equal(cleanReply("Guarde o e-mail."), "Guarde o e-mail.");
});

test("nothing left is no answer, and a long one is cut at the ceiling with a full stop", () => {
  assert.equal(cleanReply(""), null);
  assert.equal(cleanReply("   "), null);
  assert.equal(cleanReply(null), null);
  assert.equal(cleanReply("🙂"), null);
  const long = "a".repeat(REPLY_MOST + 50);
  const cut = cleanReply(long);
  assert.equal(cut?.length, REPLY_MOST);
  assert.ok(cut?.endsWith("."));
  assert.equal(cleanReply("a".repeat(REPLY_MOST)), "a".repeat(REPLY_MOST));
  assert.equal(cleanReply("palavra ".repeat(5), 12), "palavra pal.");
});
