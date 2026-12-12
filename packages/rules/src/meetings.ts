// A meeting with a lawyer, booked in the conversation (parity AT-032; the owner's concordo on the canvas, 2026-12-04),
// as pure rules: the free times as the client reads and taps them, which of them the client's words choose, and whether
// the client's words may ask for a lawyer. The times are the system's (the lawyer's hours less what is busy), never the
// AI's; the AI only marks whether the person wants to talk with a lawyer and whether that stops the rest. Carried from
// OneJur (lib/conversations/meetings.ts).

/** A free time, as the database lists it. */
export type MeetingTime = { startsAt: string; endsAt: string };

// ---------- Times as the client reads them (Brasília) ----------

const ZONE = "America/Sao_Paulo";
const DAY_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const DAY_LONG = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const MONTHS = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

/** The parts of a moment in Brasília. */
function partsOf(iso: string): { weekday: number; day: number; month: number; hour: string; minute: string } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: ZONE,
      weekday: "short",
      day: "numeric",
      month: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(iso))
      .map((part) => [part.type, part.value]),
  );
  return {
    weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday ?? ""),
    day: Number(parts.day),
    month: Number(parts.month),
    hour: parts.hour ?? "00",
    minute: parts.minute ?? "00",
  };
}

/** A free time as the client taps it: "Qui, 5/12, 10:00" (at most the 24 characters of a list's row). */
export function timeLabel(iso: string): string {
  const at = partsOf(iso);
  return `${DAY_SHORT[at.weekday] ?? ""}, ${at.day}/${at.month}, ${at.hour}:${at.minute}`;
}

/** The day of a moment in Brasília, as the Agenda's address says a day ("2099-12-05"). */
export function brasiliaDay(iso: string): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(new Date(iso))
      .map((part) => [part.type, part.value]),
  );
  return `${parts.year ?? ""}-${parts.month ?? ""}-${parts.day ?? ""}`;
}

/** A moment as OneJur says it: "quinta, 5 de dezembro, às 10:00". */
export function momentWords(iso: string): string {
  const at = partsOf(iso);
  return `${DAY_LONG[at.weekday] ?? ""}, ${at.day} de ${MONTHS[at.month - 1] ?? ""}, às ${at.hour}:${at.minute}`;
}

// ---------- Which time the client chose ----------

/** What the client taps for none of the times: a person agrees on another. */
export const OTHER_TIME = "Outro horário";

const plain = (words: string): string =>
  words
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\s*[.!?;]+$/g, "");

/** A number of the list, alone or in a short phrase of choice ("2", "o 2", "pode ser a opção 2, por favor"). */
const NUMBER_CHOSEN =
  /^(?:(?:pode ser|prefiro|quero|fico com|escolho|vou de) )?(?:(?:o|a) )?(?:(?:opcao|horario|numero) )?(\d{1,2})(?: (?:por favor|obrigad[oa]))?$/;

/** An hour written with its mark: "9h30", "9h", "09:30", "10 h", "9h e meia". */
const HOUR_MARKED = /\b(\d{1,2}) ?(?:h|:) ?(\d{2})?( e meia)?/g;
/** An hour after "às": "às 10", "das 9 e meia"; never a day ("às 8/12") nor an hour with its mark, read above. */
const HOUR_AFTER = /\b(?:as|das|pelas) (\d{1,2})( e meia)?\b(?! ?[/:h])/g;
const DAY_SAID = /\b(domingo|segunda|terca|quarta|quinta|sexta|sabado)\b/g;
const DATE_SAID = /\b(\d{1,2})\/(\d{1,2})\b/g;
/** Words that choose: a time written beside them is the client's choice ("pode ser às 9h30"). */
const CHOOSING = /\b(pode ser|podemos|prefiro|quero|queria|fico com|escolho|vou de|marca|marque|confirmo|melhor)\b/;
/** What a choice is written with besides its time and its day; a message of nothing else chooses too. */
const FILLER =
  /\b(o|a|as|de|do|da|das|no|na|e|em|para|pra|pelas?|sim|ok|entao|esse|essa|horario|opcao|numero|dia|feira|por favor|pf|obrigad[oa]|perfeito|otimo|certo|\d{1,2})\b/g;
const DAYS_PLAIN = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"];

/**
 * A time the client wrote in their own words ("Pode ser o 2, terça às 9h30", "9:30", "às 10 e meia"), read only where
 * it names exactly one of the times offered: its hour and minutes, and the day where they write one ("terça", "8/12").
 * Only a message that chooses (a word of choice, or nothing besides the time and the day) is read so: "meu voo era às
 * 10h" tells of the trip. The walk of 2026-12-07 found a choice written so read as none, and OneJur called a person.
 */
function timeInWords(said: string, offered: readonly MeetingTime[]): MeetingTime | null {
  const words = said.replace(/,/g, " ").replace(/\s+/g, " ");
  const hours: { hour: number; minute: number }[] = [];
  for (const match of words.matchAll(HOUR_MARKED)) {
    hours.push({ hour: Number(match[1]), minute: match[2] ? Number(match[2]) : match[3] ? 30 : 0 });
  }
  for (const match of words.matchAll(HOUR_AFTER)) hours.push({ hour: Number(match[1]), minute: match[2] ? 30 : 0 });
  if (hours.length === 0) return null;
  const days = [...words.matchAll(DAY_SAID)].map((match) => DAYS_PLAIN.indexOf(match[1] ?? ""));
  const dates = [...words.matchAll(DATE_SAID)].map((match) => ({ day: Number(match[1]), month: Number(match[2]) }));
  const rest = words
    .replace(HOUR_MARKED, " ")
    .replace(HOUR_AFTER, " ")
    .replace(DATE_SAID, " ")
    .replace(DAY_SAID, " ")
    .replace(FILLER, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  if (rest && !CHOOSING.test(words)) return null;
  const fits = offered.filter((time) => {
    const at = partsOf(time.startsAt);
    return (
      hours.some((hour) => hour.hour === Number(at.hour) && hour.minute === Number(at.minute)) &&
      (days.length === 0 || days.includes(at.weekday)) &&
      (dates.length === 0 || dates.some((date) => date.day === at.day && date.month === at.month))
    );
  });
  return fits.length === 1 ? (fits[0] ?? null) : null;
}

/**
 * Which of the times offered the client's words choose: the row they tapped (its title comes back as the words), its
 * number, or the time written in their own words (`timeInWords`); "Outro horário" or its number asks a person. Null
 * for anything else, which the conversation answers. A number is read as a choice only while the offer is OneJur's last
 * message (`numbers`): after it, another of OneJur's questions may have numbered options of its own.
 */
export function chosenTime(
  words: string,
  offered: readonly MeetingTime[],
  numbers = true,
): { kind: "time"; startsAt: string } | { kind: "other" } | null {
  const said = plain(words);
  if (!said || offered.length === 0) return null;
  const byLabel = offered.find((time) => plain(timeLabel(time.startsAt)) === said);
  if (byLabel) return { kind: "time", startsAt: byLabel.startsAt };
  if (said === plain(OTHER_TIME) || said === "outro") return { kind: "other" };
  const number = numbers ? NUMBER_CHOSEN.exec(said.replace(/,/g, " ").replace(/\s+/g, " "))?.[1] : undefined;
  if (number) {
    const index = Number(number) - 1;
    const picked = offered[index];
    if (index >= 0 && picked) return { kind: "time", startsAt: picked.startsAt };
    if (index === offered.length) return { kind: "other" };
  }
  const written = timeInWords(said, offered);
  return written ? { kind: "time", startsAt: written.startsAt } : null;
}

/**
 * Whether the client's words may ask for a lawyer, a meeting, another time or none: such words go to the
 * conversation's AI before any step of the chat takes them as an answer, so OneJur never reads "quero falar com o
 * advogado antes de assinar" as an answer to the question that waits. The AI decides; this only routes, and only a
 * request routes: what a passenger tells of the trip ("perdi uma reunião de trabalho", "tentei falar com a
 * companhia", "tive que remarcar o hotel") stays the answer to the question that waits. A bare "remarcar" or
 * "desmarcar" routes only while a meeting of theirs is set or offered (`meetingOn`).
 */
export function mayAskForLawyer(words: string, meetingOn = false): boolean {
  const said = plain(words);
  return (
    /\badvogad|\bdoutora?\b|\bdra?\b/.test(said) ||
    /\b(marcar|agendar|remarcar|desmarcar|cancelar|adiar) (a |o |uma |um )?(reuniao|conversa|hora|horario|atendimento|ligacao)\b/.test(
      said,
    ) ||
    /\b(quero|queria|gostaria|preciso|posso|podemos|pode|poderia|da pra|consigo|seria possivel)\b[^.?!]{0,30}\b(reuniao|conversar|falar com (alguem|uma pessoa|voces|o escritorio))\b/.test(
      said,
    ) ||
    /\breuniao com (voces|o escritorio)\b/.test(said) ||
    /\bme (liga|ligue|liguem|ligar)\b|\blig(a|ue|uem|ar) (pra|para) mim\b|\b(uma|por) ligacao\b/.test(said) ||
    (meetingOn &&
      /\b(remarcar|desmarcar|cancelar|adiar|outro (dia|horario)|nao (vou )?(poder|conseguir) (ir|participar|comparecer))\b/.test(
        said,
      ))
  );
}

/** The numbered list the client taps (WhatsApp shows it as a list: `choicesOf` of @onejur/whatsapp/rules). */
export const timesList = (times: readonly MeetingTime[]): string =>
  [...times.map((time) => timeLabel(time.startsAt)), OTHER_TIME]
    .map((label, index) => `${index + 1}. ${label}`)
    .join("\n");

/** Whether one of OneJur's messages is an offer of free times: its last line is "Outro horário", numbered. */
export const isOfferMessage = (text: string): boolean => {
  const lines = text.trimEnd().split("\n");
  const last = lines[lines.length - 1] ?? "";
  return lines.length > 1 && /^\d{1,2}\. /.test(last) && last.endsWith(OTHER_TIME);
};
