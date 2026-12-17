import assert from "node:assert/strict";
import test from "node:test";

import {
  acceptDeadline,
  acceptHearing,
  actInText,
  changesHearing,
  courtExcerpt,
  courtText,
  dates,
  EXCERPT_HEAD,
  EXCERPT_TAIL,
  hearingIntimation,
  inText,
  judgmentSession,
  links,
  looseDays,
  mode,
  numberValues,
  otherStart,
  otherUnits,
  plain,
  PUBLICATION_READING_RULE,
  readDay,
  sessionVirtual,
  termValues,
  times,
  unmarked,
} from "./publicacao.ts";
import type { DeadlineAct, HearingOptions } from "./publicacao.ts";

// Invented texts only: the lawsuit numbers are of 2099, with their check digits.

test("the rule has its version", () => {
  assert.equal(PUBLICATION_READING_RULE, "leitura-publicacao-v1");
});

// ---------- Helpers ----------

test("plain and unmarked read a court's page as words", () => {
  assert.equal(plain("Intimação, PRAZO: 15 dias."), "intimacao prazo 15 dias");
  assert.equal(unmarked("<b>pra</b>zo"), "prazo");
  assert.equal(unmarked("<p>a</p><p>b</p>"), " a  b ");
  assert.equal(unmarked("&Aacute;&#65;&#x41;&foo;&amp;lt;"), "áAA &lt;");
  assert.equal(unmarked("<script>x</script>y <NOME DA PARTE>"), " y <NOME DA PARTE>");
  assert.equal(unmarked("<!-- nota -->texto"), " texto");
});

test("courtText reads a page of TJMG as words, never as marks", () => {
  const page =
    '<html><head><meta charset="utf-8"><title>DJEN</title><style>p { margin: 0 } .x { display: none }</style></head>' +
    '<body><p align="center"><b>Tribunal de Justi&ccedil;a do Estado de Minas Gerais</b></p><p>&nbsp;</p>' +
    "<p>Processo 0000001-88.2099.8.13.0001</p>\n<table><tr><td>ADVOGADO</td><td>Fulano de Tal &Aacute;vila</td></tr></table>" +
    '<p>Intime-se a parte para, no prazo de 15 dias, <s>pagar</s> manifestar-se.</p><div style="display:none">oculto</div>' +
    '<p>Veja <a href="https://exemplo.jus.br/doc?a=1&amp;b=2">o documento</a> e &sect; 2&ordm;.</p></body></html>';
  const text = courtText(page, { struck: (words) => `[riscado: ${words}]` });
  assert.equal(
    text,
    [
      "Tribunal de Justiça do Estado de Minas Gerais",
      "",
      "Processo 0000001-88.2099.8.13.0001",
      "",
      "ADVOGADO Fulano de Tal Ávila",
      "",
      "Intime-se a parte para, no prazo de 15 dias, [riscado: pagar] manifestar-se.",
      "",
      "Veja o documento (https://exemplo.jus.br/doc?a=1&b=2) e § 2º.",
    ].join("\n"),
  );
  assert.ok(!/[<>]|&[a-z#][a-z0-9]*;/i.test(text), "no mark nor entity reaches the screen");
});

test("courtText keeps a plain text of TJGO in its lines, with its letters", () => {
  const text = courtText("Intima&ccedil;&atilde;o&nbsp;&nbsp;da parte\n\n\n\nPrazo: 15 dias &amp; nada mais.");
  assert.equal(text, "Intimação da parte\n\nPrazo: 15 dias & nada mais.");
});

test("courtText drops the mark, the entity or the hidden part a window cuts", () => {
  assert.equal(courtText('<p>Come&ccedil;o do texto</p><p align="cen', { cutEnd: true }), "Começo do texto");
  assert.equal(courtText("<p>Texto &aacu", { cutEnd: true }), "Texto");
  assert.equal(courtText("<html><head><style>p { margin: 0 }", { cutEnd: true }), "");
  assert.equal(courtText('ign="center">Fim do texto</p></body>', { cutStart: true }), "Fim do texto");
  assert.equal(courtText("cedil;&atilde;o final</p>", { cutStart: true }), "ão final");
  assert.equal(courtText("margin: 0 }</style></head><body><p>Texto</p>", { cutStart: true }), "Texto");
});

test("courtExcerpt shows a short text whole, a long one by its start and end on whole words", () => {
  assert.deepEqual(courtExcerpt("<p>Curto</p>", null), { head: "Curto", tail: null });
  const words = Array.from({ length: 400 }, (_, i) => `palavra${i}`).join(" ");
  const shown = courtExcerpt(`<p>${words}</p>`, null);
  assert.ok(shown.head.length <= EXCERPT_HEAD && shown.head.startsWith("palavra0 "));
  assert.ok(shown.tail !== null && shown.tail.length <= EXCERPT_TAIL && shown.tail.endsWith("palavra399"));
  assert.ok(/^palavra\d+$/.test(shown.head.split(" ").at(-1) ?? ""), "the start ends on a whole word");
  assert.ok(/^palavra\d+$/.test(shown.tail?.split(" ")[0] ?? ""), "the end starts on a whole word");
  const cut = courtExcerpt(
    "<html><head><style>x</style></head><body><p>In&iacute;cio",
    "fim do texto</p></body></html>",
  );
  assert.deepEqual(cut, { head: "Início", tail: "fim do texto" });
});

test("inText finds an excerpt word for word, long enough", () => {
  const body = "<p>Fica a parte <b>autora</b> intimada para pagar.</p>";
  assert.equal(inText("a parte autora intimada", body), true);
  assert.equal(inText("a parte re intimada", body), false);
  assert.equal(inText("pagar", body), false);
  assert.equal(inText("pagar", body, 2), true);
});

test("numberValues and termValues read numbers as Portuguese writes them", () => {
  assert.deepEqual(numberValues(["vinte", "e", "cinco"]), [25]);
  assert.deepEqual(numberValues(["15", "quinze"]), [15]);
  assert.deepEqual(numberValues(["15", "e", "30"]), [15, 30]);
  assert.deepEqual(numberValues(["cento", "e", "vinte"]), [120]);
  assert.deepEqual(numberValues(["trezentos", "e", "sessenta", "e", "cinco"]), [365]);
  assert.deepEqual(termValues("15 (quinze) e 30 (trinta) dias"), [15, 30]);
  assert.deepEqual(termValues("no prazo de vinte e cinco dias"), [25]);
  assert.deepEqual(termValues("no prazo legal"), []);
});

test("otherUnits tells a term in hours or months from an hour of the day", () => {
  const cases: [string, boolean][] = [
    ["às 14 horas", false],
    ["das 8h às 18h", false],
    ["em 48 horas", true],
    ["no prazo de 48h", true],
    ["no prazo de 1 (um) mês", true],
    ["no decêndio seguinte", true],
    ["menor de 12 anos", true],
  ];
  for (const [text, expected] of cases) assert.equal(otherUnits(text), expected, text);
});

test("dates, looseDays, times and readDay read days and hours", () => {
  assert.deepEqual(dates("em 10/11/2099 e 1º de março de 2099, 31/02/2099, 5.3.99, 0000001-88.2099.8.09.0001"), [
    "2099-11-10",
    "2099-03-05",
    "2099-03-01",
  ]);
  assert.deepEqual(dates("https://x.example/10/11/2099"), []);
  assert.equal(looseDays("no dia 24"), true);
  assert.equal(looseDays("em 24/11"), true);
  assert.equal(looseDays("24 de novembro"), true);
  assert.equal(looseDays("fls. 12/14 e mov. 12.1"), false);
  assert.equal(looseDays("10/11/2099"), false);
  assert.deepEqual(times("às 14 horas e 30 minutos"), ["14:30:00"]);
  assert.deepEqual(times("às 14h30"), ["14:30:00"]);
  assert.deepEqual(times("às 14 h 30"), ["14:30:00"]);
  assert.deepEqual(times("assinado às 15:32:11"), []);
  assert.deepEqual(times("às 14h e trinta minutos"), ["14:00:01"]);
  assert.deepEqual(times("em 10/11"), []);
  assert.deepEqual(times("às 14:30, ou às 9h"), ["14:30:00", "09:00:00"]);
  assert.equal(readDay("2099-03-10"), "2099-03-10");
  assert.equal(readDay("2099-02-30"), null);
  assert.equal(readDay("10/03/2099"), null);
});

test("otherStart tells the publication's own start from any other", () => {
  assert.equal(
    otherStart("no prazo de 15 dias", "Intimem-se para, no prazo de 15 dias, contados da intimação, pagar."),
    false,
  );
  assert.equal(
    otherStart("no prazo de 15 dias", "Intimem-se para, no prazo de 15 dias, contados da juntada do laudo."),
    true,
  );
  assert.equal(otherStart("no prazo de 15 dias a contar desta data"), true);
  assert.equal(otherStart("até 5 dias antes da audiência"), true);
  assert.equal(otherStart("no prazo de 15 dias", "Após o trânsito em julgado, no prazo de 15 dias, requeira."), true);
  assert.equal(otherStart("no prazo de 15 dias", "Outro texto qualquer."), true);
});

test("the hearing's words: intimation, mode, changes, zone, sessions, links, acts", () => {
  assert.equal(hearingIntimation("Termo de audiência. Sem acordo."), true);
  assert.equal(hearingIntimation("Saem as partes intimadas."), true);
  assert.equal(hearingIntimation("Ficam as partes intimadas para pagar."), false);
  assert.equal(mode("presencial, facultada a participação por videoconferência"), "mista");
  assert.equal(mode("audiência híbrida"), "hibrida");
  assert.equal(mode("audiência por videoconferência"), "videoconferencia");
  assert.equal(mode("processo eletrônico, audiência no fórum"), "presencial");
  assert.equal(changesHearing("o voo foi cancelado"), false);
  assert.equal(
    changesHearing("Designada audiência de conciliação. A autora narra que a passagem foi cancelada."),
    false,
  );
  assert.equal(changesHearing("a audiência foi cancelada"), true);
  assert.equal(changesHearing("Redesigno a audiência"), true);
  assert.equal(changesHearing("recurso recebido sem efeito suspensivo"), false);
  assert.equal(judgmentSession("Inclua-se em pauta de julgamento."), true);
  assert.equal(sessionVirtual("julgamento em sessão virtual"), true);
  assert.deepEqual(links("veja https://x.example/a?b=1&amp;c=2. e https://x.example/a?b=1&c=2"), [
    "https://x.example/a?b=1&c=2",
  ]);
  assert.equal(actInText("Manifestação sobre a contestação (réplica)", "manifestar-se sobre a contestação"), true);
  assert.equal(actInText("Contrarrazões ao recurso inominado", "manifestar-se sobre a contestação"), false);
});

// ---------- acceptDeadline ----------

const DEADLINE_BODY =
  "<p>Processo 0000001-88.2099.8.09.0001. Intimação da parte autora, por seu advogado, para, no prazo de 15 (quinze) dias, manifestar-se sobre a contestação.</p>";
const DEADLINE_QUOTE = "no prazo de 15 (quinze) dias, manifestar-se sobre a contestação";
const DEADLINE_ANSWER = {
  ha_prazo: true,
  dias: 15,
  contagem: "uteis",
  a_partir: "publicacao",
  ato: "replica",
  trecho: DEADLINE_QUOTE,
  observacoes: "",
};
const ACTS: DeadlineAct[] = [
  { code: "replica", name: "Manifestação sobre a contestação (réplica)", days: 15 },
  { code: "contrarrazoes", name: "Contrarrazões ao recurso inominado", days: 10 },
];
const withBody = (extra: string) => DEADLINE_BODY.replace("</p>", ` ${extra}</p>`);

type DeadlineCase = {
  name: string;
  answer?: Record<string, unknown>;
  body?: string;
  truncated?: boolean;
  code: string;
};

const DEADLINE_REFUSALS: DeadlineCase[] = [
  { name: "a text cut short", truncated: true, code: "text_truncated" },
  { name: "no term read", answer: { ha_prazo: false }, code: "no_term" },
  { name: "a term said as a string", answer: { ha_prazo: "true" }, code: "no_term" },
  { name: "days in words", answer: { dias: "quinze" }, code: "days_unread" },
  { name: "zero days", answer: { dias: 0 }, code: "days_unread" },
  { name: "more than a year", answer: { dias: 400 }, code: "days_unread" },
  { name: "a fraction of days", answer: { dias: 15.5 }, code: "days_unread" },
  { name: "the AI says another start", answer: { a_partir: "outro" }, code: "other_start" },
  {
    name: "words struck through",
    body: DEADLINE_BODY.replace("15 (quinze)", "<s>10 (dez)</s> 15 (quinze)"),
    code: "struck_text",
  },
  {
    name: "an excerpt not in the text",
    answer: { trecho: "no prazo de 15 (quinze) dias, apresentar contrarrazões" },
    code: "excerpt_not_in_text",
  },
  { name: "an excerpt too short", answer: { trecho: "15 dias" }, code: "excerpt_not_in_text" },
  { name: "days the excerpt does not write", answer: { dias: 10 }, code: "days_not_in_excerpt" },
  {
    name: "another term in the text",
    body: withBody("Em seguida, vista ao Ministério Público por 10 (dez) dias."),
    code: "several_terms",
  },
  { name: "a term in hours too", body: withBody("O depósito deve ser comprovado em 48 horas."), code: "other_units" },
  {
    name: "the record of a hearing",
    body: "<p>Termo de audiência. Sem acordo. Intimação da parte autora para, no prazo de 15 (quinze) dias, manifestar-se sobre a contestação.</p>",
    code: "intimated_in_hearing",
  },
  {
    name: "something that happens first, before the excerpt",
    body: "<p>Após o trânsito em julgado, intime-se a parte autora para, no prazo de 15 (quinze) dias, manifestar-se sobre a contestação.</p>",
    code: "other_start",
  },
  {
    name: "a start counted in the excerpt",
    body: "<p>Intime-se para, no prazo de 15 (quinze) dias a contar desta data, pagar.</p>",
    answer: { trecho: "no prazo de 15 (quinze) dias a contar desta data" },
    code: "other_start",
  },
  {
    name: "a start counted right after the excerpt",
    body: "<p>Intime-se para, no prazo de 15 (quinze) dias, contados da juntada do laudo, manifestar-se.</p>",
    answer: { trecho: "Intime-se para, no prazo de 15 (quinze) dias" },
    code: "other_start",
  },
  {
    name: "a term counted backwards",
    body: "<p>Apresentar o rol de testemunhas no prazo de 5 (cinco) dias antes da data marcada.</p>",
    answer: { dias: 5, trecho: "no prazo de 5 (cinco) dias antes da data marcada" },
    code: "other_start",
  },
];

for (const c of DEADLINE_REFUSALS) {
  test(`acceptDeadline refuses ${c.name}: ${c.code}`, () => {
    const answer = { ...DEADLINE_ANSWER, ...c.answer };
    const options = c.truncated === undefined ? {} : { truncated: c.truncated };
    assert.deepEqual(acceptDeadline(answer, c.body ?? DEADLINE_BODY, ACTS, options), { ok: false, code: c.code });
  });
}

test("acceptDeadline takes a plain term in business days with the act the text names", () => {
  assert.deepEqual(acceptDeadline(DEADLINE_ANSWER, DEADLINE_BODY, ACTS), {
    ok: true,
    days: 15,
    counting: "business",
    act: "replica",
    quote: DEADLINE_QUOTE,
  });
});

test("acceptDeadline takes days written as a string and an answer that is no object refuses", () => {
  const out = acceptDeadline({ ...DEADLINE_ANSWER, dias: "15" }, DEADLINE_BODY, ACTS);
  assert.equal(out.ok, true);
  assert.deepEqual(acceptDeadline(null, DEADLINE_BODY, ACTS), { ok: false, code: "no_term" });
});

test("acceptDeadline counts calendar days when the text or the AI says so", () => {
  const body = DEADLINE_BODY.replace("15 (quinze) dias", "15 (quinze) dias corridos");
  const quote = "no prazo de 15 (quinze) dias corridos, manifestar-se sobre a contestação";
  const byText = acceptDeadline({ ...DEADLINE_ANSWER, trecho: quote }, body, ACTS);
  assert.equal(byText.ok && byText.counting, "calendar");
  const byAnswer = acceptDeadline({ ...DEADLINE_ANSWER, contagem: "corridos" }, DEADLINE_BODY, ACTS);
  assert.equal(byAnswer.ok && byAnswer.counting, "calendar");
  // "Decorrido" after the excerpt is no calendar count nor another start.
  const decorrido = acceptDeadline(DEADLINE_ANSWER, withBody("Decorrido o prazo, conclusos."), ACTS);
  assert.equal(decorrido.ok && decorrido.counting, "business");
});

test("acceptDeadline takes the publication's own start after the excerpt", () => {
  const body =
    "<p>Intime-se a parte autora para, no prazo de 15 (quinze) dias, contados da intimação, manifestar-se sobre a contestação.</p>";
  const out = acceptDeadline({ ...DEADLINE_ANSWER, trecho: "no prazo de 15 (quinze) dias" }, body, ACTS);
  assert.equal(out.ok, true);
});

test("acceptDeadline keeps no act the text does not name", () => {
  const other = acceptDeadline({ ...DEADLINE_ANSWER, ato: "contrarrazoes" }, DEADLINE_BODY, ACTS);
  assert.equal(other.ok && other.act, null);
  const unknown = acceptDeadline({ ...DEADLINE_ANSWER, ato: "inexistente" }, DEADLINE_BODY, ACTS);
  assert.equal(unknown.ok && unknown.act, null);
});

test("acceptDeadline reads a text escaped and marked as the gazette writes it", () => {
  const body =
    "<p>Intima&ccedil;&atilde;o da parte autora para, no prazo de <b>15 (quinze)</b> dias, manifestar-se sobre a contesta&ccedil;&atilde;o.</p>";
  const out = acceptDeadline(DEADLINE_ANSWER, body, ACTS);
  assert.equal(out.ok && out.act, "replica");
});

// ---------- acceptHearing ----------

const HEARING_BODY =
  "<p>Processo 0000042-55.2099.8.09.0001. Fica designada audiência de conciliação para o dia 10/03/2099, às 14:30, a ser realizada na sala de audiências do 1º Juizado Especial Cível do Fórum Central.</p>";
const HEARING_QUOTE = "Fica designada audiência de conciliação para o dia 10/03/2099, às 14:30";
const HEARING_PLACE = "sala de audiências do 1º Juizado Especial Cível do Fórum Central";
const HEARING_ANSWER = {
  ha_audiencia: true,
  situacao: "marcada",
  data: "2099-03-10",
  hora: "14:30",
  tipo: "conciliacao",
  modo: "presencial",
  local: HEARING_PLACE,
  link: null,
  trecho: HEARING_QUOTE,
  observacoes: "",
};
const TODAY = "2099-02-01";
const VIDEO_LINK = "https://videoaudiencia.tjxx.example/sala-7";
const VIDEO_BODY = `<p>Processo 0000042-55.2099.8.09.0001. Fica designada audiência de instrução e julgamento, por videoconferência, para o dia 12 de abril de 2099, às 9h, pelo link ${VIDEO_LINK}.</p>`;
const VIDEO_ANSWER = {
  ...HEARING_ANSWER,
  data: "2099-04-12",
  hora: "09:00",
  tipo: "instrucao",
  modo: "videoconferencia",
  local: null,
  link: VIDEO_LINK,
  trecho: `Fica designada audiência de instrução e julgamento, por videoconferência, para o dia 12 de abril de 2099, às 9h, pelo link ${VIDEO_LINK}`,
};
const hearingWith = (extra: string) => HEARING_BODY.replace("</p>", ` ${extra}</p>`);

type HearingCase = {
  name: string;
  answer?: Record<string, unknown>;
  base?: Record<string, unknown>;
  body?: string;
  today?: string;
  options?: HearingOptions;
  code: string;
};

const HEARING_REFUSALS: HearingCase[] = [
  { name: "a text cut short", options: { truncated: true }, code: "text_truncated" },
  { name: "no hearing read", answer: { ha_audiencia: false }, code: "no_hearing" },
  { name: "a hearing moved", answer: { situacao: "redesignada" }, code: "hearing_moved" },
  { name: "a hearing cancelled", answer: { situacao: "cancelada" }, code: "hearing_cancelled" },
  { name: "no new hearing", answer: { situacao: "outra" }, code: "no_new_hearing" },
  { name: "a day not in ISO form", answer: { data: "10/03/2099" }, code: "date_unread" },
  { name: "a day that does not exist", answer: { data: "2099-02-30" }, code: "date_unread" },
  { name: "an hour not in HH:MM", answer: { hora: "14h30" }, code: "date_unread" },
  {
    name: "words struck through",
    body: HEARING_BODY.replace("10/03/2099", "<del>09/03/2099</del> 10/03/2099"),
    code: "struck_text",
  },
  {
    name: "a session of judgment",
    body: hearingWith("Inclua-se o feito em pauta de julgamento."),
    code: "judgment_session",
  },
  {
    name: "a hearing rescheduled in the text",
    body: HEARING_BODY.replace("Fica designada", "Redesigno a"),
    code: "hearing_changed",
  },
  {
    name: "a hearing said cancelled in the text",
    body: hearingWith("Fica cancelada a audiência anterior."),
    code: "hearing_changed",
  },
  {
    name: "an excerpt not in the text",
    answer: { trecho: "Fica designada audiência de instrução para o dia 10/03/2099, às 14:30" },
    code: "excerpt_not_in_text",
  },
  {
    name: "an excerpt that names no hearing",
    answer: { trecho: "para o dia 10/03/2099, às 14:30" },
    code: "not_a_hearing",
  },
  { name: "a day the excerpt does not write", answer: { data: "2099-03-11" }, code: "date_not_in_excerpt" },
  { name: "an hour the excerpt does not write", answer: { hora: "15:30" }, code: "time_not_in_excerpt" },
  {
    name: "another day to come",
    body: hearingWith("Prazo para a contestação até 20/03/2099."),
    code: "several_dates",
  },
  {
    name: "a day without its year",
    body: hearingWith("Não havendo acordo, fica designada audiência de instrução para o dia 24/11."),
    code: "several_dates",
  },
  { name: "another hour", body: hearingWith("As partes devem chegar às 14h."), code: "several_times" },
  {
    name: "Brasília's hour for a court elsewhere",
    body: HEARING_BODY.replace("às 14:30,", "às 14:30 (horário de Brasília),"),
    options: { courtZone: "America/Manaus" },
    code: "zone_named",
  },
  {
    name: "an hour no hearing is held at",
    body: HEARING_BODY.replace("14:30", "22:00"),
    answer: { hora: "22:00", trecho: HEARING_QUOTE.replace("14:30", "22:00") },
    code: "time_unlikely",
  },
  { name: "a day gone", today: "2099-03-11", code: "past" },
  { name: "the day itself, with no hour given", today: "2099-03-10", code: "past" },
  { name: "an hour gone today", today: "2099-03-10T15:00", code: "past" },
  { name: "a distance the text does not say", answer: { modo: "videoconferencia" }, code: "mode_unclear" },
  {
    name: "a text that says both ways",
    body: hearingWith("Presencial, facultada aos advogados a participação por videoconferência."),
    code: "mode_unclear",
  },
  { name: "a link for a hearing held there", answer: { link: VIDEO_LINK }, code: "mode_unclear" },
  { name: "a place not in the text", answer: { local: "Fórum da Comarca Vizinha" }, code: "place_not_in_text" },
  {
    name: "a link not in the text",
    base: VIDEO_ANSWER,
    body: VIDEO_BODY,
    answer: { link: "https://videoaudiencia.tjxx.example/sala-8" },
    code: "link_not_in_text",
  },
  {
    name: "a link that is not https",
    base: VIDEO_ANSWER,
    body: VIDEO_BODY.replace(VIDEO_LINK, "http://videoaudiencia.tjxx.example/sala-7"),
    answer: {
      link: "http://videoaudiencia.tjxx.example/sala-7",
      trecho: VIDEO_ANSWER.trecho.replace(VIDEO_LINK, "http://videoaudiencia.tjxx.example/sala-7"),
    },
    code: "link_not_in_text",
  },
];

for (const c of HEARING_REFUSALS) {
  test(`acceptHearing refuses ${c.name}: ${c.code}`, () => {
    const answer = { ...(c.base ?? HEARING_ANSWER), ...c.answer };
    const out = acceptHearing(answer, c.body ?? HEARING_BODY, c.today ?? TODAY, c.options ?? {});
    assert.deepEqual(out, { ok: false, code: c.code });
  });
}

test("acceptHearing takes a hearing held at the court", () => {
  assert.deepEqual(acceptHearing(HEARING_ANSWER, HEARING_BODY, TODAY), {
    ok: true,
    status: "scheduled",
    day: "2099-03-10",
    time: "14:30",
    kind: "conciliacao",
    mode: "presencial",
    place: HEARING_PLACE,
    link: null,
    quote: HEARING_QUOTE,
  });
});

test("acceptHearing takes a hearing by video with its link, a closing sign left out", () => {
  const out = acceptHearing({ ...VIDEO_ANSWER, link: `${VIDEO_LINK}.` }, VIDEO_BODY, TODAY);
  assert.deepEqual(out, {
    ok: true,
    status: "scheduled",
    day: "2099-04-12",
    time: "09:00",
    kind: "instrucao",
    mode: "videoconferencia",
    place: null,
    link: VIDEO_LINK,
    quote: VIDEO_ANSWER.trecho,
  });
});

test("acceptHearing passes over a day gone, an hour still to come today, and no day handed in", () => {
  assert.equal(acceptHearing(HEARING_ANSWER, hearingWith("Petição de 05/01/2099."), TODAY).ok, true);
  assert.equal(acceptHearing(HEARING_ANSWER, HEARING_BODY, "2099-03-10T10:00").ok, true);
  assert.equal(acceptHearing(HEARING_ANSWER, HEARING_BODY).ok, true);
  // With no day, every day of the text counts.
  assert.deepEqual(acceptHearing(HEARING_ANSWER, hearingWith("Petição de 05/01/2099.")), {
    ok: false,
    code: "several_dates",
  });
});

test("acceptHearing takes Brasília's hour of a court in Brasília's zone, and a short place of the text", () => {
  const body = HEARING_BODY.replace("às 14:30,", "às 14:30 (horário de Brasília),");
  assert.equal(acceptHearing(HEARING_ANSWER, body, TODAY).ok, true);
  const place = acceptHearing({ ...HEARING_ANSWER, local: "Fórum Central" }, HEARING_BODY, TODAY);
  assert.equal(place.ok && place.place, "Fórum Central");
  const none = acceptHearing({ ...HEARING_ANSWER, local: "  " }, HEARING_BODY, TODAY);
  assert.equal(none.ok && none.place, null);
});

test("acceptHearing names the kind only when the text names it", () => {
  const una = acceptHearing({ ...HEARING_ANSWER, tipo: "una" }, HEARING_BODY, TODAY);
  assert.equal(una.ok && una.kind, "outra");
  const instrucao = acceptHearing({ ...HEARING_ANSWER, tipo: "instrucao" }, HEARING_BODY, TODAY);
  assert.equal(instrucao.ok && instrucao.kind, "outra");
  const body = HEARING_BODY.replace("audiência de conciliação", "audiência una");
  const quote = HEARING_QUOTE.replace("audiência de conciliação", "audiência una");
  const named = acceptHearing({ ...HEARING_ANSWER, tipo: "una", trecho: quote }, body, TODAY);
  assert.equal(named.ok && named.kind, "una");
});

test("acceptHearing reads a text escaped as the gazette writes it", () => {
  const body = HEARING_BODY.replace("audiência de conciliação", "audi&ecirc;ncia de concilia&ccedil;&atilde;o");
  assert.equal(acceptHearing(HEARING_ANSWER, body, TODAY).ok, true);
});
