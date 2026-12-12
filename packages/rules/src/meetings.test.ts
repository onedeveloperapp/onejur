import assert from "node:assert/strict";
import { test } from "node:test";
import {
  brasiliaDay,
  chosenTime,
  isOfferMessage,
  mayAskForLawyer,
  momentWords,
  OTHER_TIME,
  timeLabel,
  timesList,
} from "@onejur/rules/meetings";

// Thursday 5/12/2030 10:00 in Brasília is 13:00 UTC.
const THU_10 = "2030-12-05T13:00:00+00:00";
const THU_1045 = "2030-12-05T13:45:00+00:00";
const FRI_14 = "2030-12-06T17:00:00+00:00";
const offered = [
  { startsAt: THU_10, endsAt: "2030-12-05T13:30:00+00:00" },
  { startsAt: THU_1045, endsAt: "2030-12-05T14:15:00+00:00" },
  { startsAt: FRI_14, endsAt: "2030-12-06T17:30:00+00:00" },
];

test("the times as the client reads them, in Brasília", () => {
  assert.equal(timeLabel(THU_10), "Qui, 5/12, 10:00");
  assert.ok(timeLabel(FRI_14).length <= 24);
  assert.equal(momentWords(FRI_14), "sexta, 6 de dezembro, às 14:00");
  assert.equal(brasiliaDay("2099-12-06T01:30:00Z"), "2099-12-05");
});

test("the row tapped, its number, and the last number as another time", () => {
  assert.deepEqual(chosenTime("Qui, 5/12, 10:45", offered), { kind: "time", startsAt: THU_1045 });
  assert.deepEqual(chosenTime("3", offered), { kind: "time", startsAt: FRI_14 });
  assert.deepEqual(chosenTime("4", offered), { kind: "other" });
  assert.deepEqual(chosenTime(OTHER_TIME, offered), { kind: "other" });
  assert.equal(chosenTime("5", offered), null);
  assert.equal(chosenTime("pode ser na sexta de manhã?", offered), null);
  assert.equal(chosenTime("1", []), null);
});

test("a time in the client's own words, only where it names one time and the message chooses", () => {
  assert.deepEqual(chosenTime("Pode ser o 2, quinta às 10h45", offered, false), { kind: "time", startsAt: THU_1045 });
  assert.deepEqual(chosenTime("às 14", offered, false), { kind: "time", startsAt: FRI_14 });
  assert.deepEqual(chosenTime("prefiro 6/12 às 14h", offered, false), { kind: "time", startsAt: FRI_14 });
  assert.deepEqual(chosenTime("a opção 3, obrigada", offered), { kind: "time", startsAt: FRI_14 });
  assert.equal(chosenTime("meu voo era às 10h", offered, false), null);
  assert.equal(chosenTime("10h ou 14h", offered, false), null);
  assert.equal(chosenTime("2", offered, false), null);
});

test("an offer is a numbered list ending in another time", () => {
  const list = timesList(offered);
  assert.ok(list.endsWith(`4. ${OTHER_TIME}`));
  assert.ok(isOfferMessage(`Estes horários estão livres:\n${list}`));
  assert.equal(isOfferMessage(["Qual o seu estado civil?", "1. Solteira", "2. Casada"].join("\n")), false);
});

test("words that may ask for a lawyer, and words that tell something else", () => {
  for (const words of [
    "Quero falar com o advogado antes de assinar",
    "dá pra marcar uma conversa?",
    "pode me ligar amanhã?",
  ]) {
    assert.equal(mayAskForLawyer(words), true, words);
  }
  for (const words of ["Sim, sou eu mesma", "Perdi uma reunião de trabalho", "Tive que remarcar o hotel"]) {
    assert.equal(mayAskForLawyer(words), false, words);
  }
  assert.equal(mayAskForLawyer("quero desmarcar"), false);
  assert.equal(mayAskForLawyer("quero desmarcar", true), true);
});
