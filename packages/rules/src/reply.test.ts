import assert from "node:assert/strict";
import test from "node:test";

import { cleanReply, markIn, REPLY_MOST } from "./reply.ts";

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

test("a field written for the clients names the first mark the rules refuse, and none in a text within them", () => {
  assert.equal(markIn("Atendemos sempre — inclusive aos sábados."), "—");
  assert.equal(markIn("Até logo!"), "!");
  assert.equal(markIn("Bom dia 🙂"), "🙂");
  assert.equal(markIn("Atendimento de segunda a sexta, das 8h às 18h: 100% online."), null);
  assert.equal(markIn("Dias úteis, 2026-12-17."), null);
});
