/**
 * What a court's publication (the DJEN) says without doubt, read by OneJur's own words before what the AI read of it
 * is taken: the term it sets for a deadline, or the hearing it sets. Ported from the old platform's SQL (0040, with the
 * session check of 0219); the checks run in the same order and refuse with the same codes, and anything refused is a
 * person's to decide.
 *
 * The AI answers, for a deadline, `{ha_prazo, dias, contagem, a_partir, ato, trecho, observacoes}` and, for a hearing,
 * `{ha_audiencia, situacao, data, hora, tipo, modo, local, link, trecho, observacoes}`. What the database checked
 * besides the words (the triage, the firm's choice, a deadline or a hearing a person recorded first, the agenda's own
 * hearings) is the caller's.
 *
 * The publication's text comes as the gazette writes it, HTML and entities included: `unmarked` reads it as the SQL
 * did (its own entity rules, not `decodeEntities` of `outcome.ts`, which reads an unknown entity differently).
 */

export const PUBLICATION_READING_RULE = "leitura-publicacao-v1";

/** The hours of the day a hearing may start at (the setting `publication_reading` of 0040). */
export const FIRST_HOUR = 6;
export const LAST_HOUR = 21;
/** The court zone whose hour needs no word on its zone. */
export const BRASILIA_ZONE = "America/Sao_Paulo";

// ---------- Text made comparable ----------

const ACCENTED = Array.from("áàâãäåéèêëíìîïóòôõöúùûüçñýÿÁÀÂÃÄÅÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑÝ");
const UNACCENTED = Array.from("aaaaaaeeeeiiiiooooouuuucnyyAAAAAAEEEEIIIIOOOOOUUUUCNY");
const LETTERS = new Map<string, string>(ACCENTED.map((letter, i) => [letter, UNACCENTED[i] ?? letter]));
const SPACES = new Map<string, string>(
  [160, 8239, 8201, 8194, 8195, 8199, 9, 10, 13].map((code) => [String.fromCodePoint(code), " "]),
);

const translate = (source: string, map: Map<string, string>, more?: Map<string, string>): string =>
  Array.from(source.normalize("NFC"), (ch) => map.get(ch) ?? more?.get(ch) ?? ch).join("");

/** PostgreSQL's btrim: spaces only. */
const trimSpaces = (text: string): string => text.replace(/^ +| +$/g, "");

/** The first characters of a text, counted as PostgreSQL's left() counts them. */
const left = (text: string, length: number): string => Array.from(text).slice(0, length).join("");

/** No accents, lower case, every run of anything that is not a letter or a figure one space (`reading_plain`). */
export function plain(source: string | null | undefined): string {
  return trimSpaces(
    translate(source ?? "", LETTERS)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " "),
  );
}

/** No accents, lower case, signs kept, every run of white space one space (`reading_light`). */
export function light(source: string | null | undefined): string {
  return trimSpaces(
    translate(source ?? "", LETTERS, SPACES)
      .toLowerCase()
      .replace(/ {2,}/g, " "),
  );
}

const INLINE_TAGS =
  "a|abbr|acronym|b|bdi|bdo|big|blink|cite|code|data|dfn|em|font|i|ins|kbd|label|mark|nobr|q|rb|rp|rt|rtc|ruby|samp|small|span|strong|sub|sup|time|tt|u|var|wbr";
const BLOCK_TAGS =
  "address|applet|area|article|aside|audio|base|basefont|bgsound|blockquote|body|br|button|canvas|caption|center|col|colgroup|datalist|dd|del|details|dialog|dir|div|dl|dt|embed|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|hgroup|hr|html|iframe|img|input|isindex|keygen|legend|li|link|listing|main|map|marquee|math|menu|meta|meter|multicol|nav|nextid|noframes|noscript|object|ol|optgroup|option|output|p|param|path|picture|plaintext|pre|progress|s|search|section|select|slot|source|spacer|strike|summary|svg|table|tbody|td|template|textarea|tfoot|th|thead|title|tr|track|ul|video|xmp|[a-z][a-z0-9]*:[a-z][a-z0-9]*";
const INLINE = new RegExp(`</?(?:${INLINE_TAGS})(?:[\\s/][^<>]*)?>`, "gi");
const BLOCK = new RegExp(`</?(?:${BLOCK_TAGS})(?:[\\s/][^<>]*)?>`, "gi");
const NAMED: Record<string, string> = {
  nbsp: " ",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
  aacute: "á",
  agrave: "à",
  acirc: "â",
  atilde: "ã",
  auml: "ä",
  aring: "å",
  eacute: "é",
  egrave: "è",
  ecirc: "ê",
  euml: "ë",
  iacute: "í",
  igrave: "ì",
  icirc: "î",
  iuml: "ï",
  oacute: "ó",
  ograve: "ò",
  ocirc: "ô",
  otilde: "õ",
  ouml: "ö",
  uacute: "ú",
  ugrave: "ù",
  ucirc: "û",
  uuml: "ü",
  ccedil: "ç",
  ntilde: "ñ",
  yacute: "ý",
  yuml: "ÿ",
  ordm: "º",
  ordf: "ª",
};
const NAMED_ENTITY = new RegExp(`&(${Object.keys(NAMED).join("|")});`, "gi");

/** The character a numeric entity draws, or null when the SQL kept it as written. */
function characterOf(value: number): string | null {
  if (value === 9 || value === 10 || value === 13) return " ";
  if (value < 32 || value > 0x10ffff || (value >= 0xd800 && value <= 0xdfff)) return null;
  if ([129, 141, 143, 144, 157].includes(value)) return null;
  return String.fromCodePoint(value);
}

/**
 * A court's text with the marks of a page taken out (`reading_unmarked`): scripts, styles and comments with what is
 * inside them; the marks that only dress words joining what they dress, any other parting it; the entities of the
 * letters, the ones by number from 32 on, any other named one a space, and `&amp;` last, once. A sign that opens no
 * element ("<NOME DA PARTE>") stays.
 */
export function unmarked(source: string | null | undefined): string {
  let result = source ?? "";
  result = result.replace(/<script[^>]*?>.*?<\/script[^>]*>/gis, " ");
  result = result.replace(/<style[^>]*?>.*?<\/style[^>]*>/gis, " ");
  result = result.replace(/<!--.*?-->/gs, " ");
  result = result.replace(INLINE, "");
  result = result.replace(BLOCK, " ");
  result = result.replace(/<[!?][^<>]*>/g, " ");
  result = result.replace(NAMED_ENTITY, (whole, name: string) => NAMED[name.toLowerCase()] ?? whole);
  result = result.replace(/&#([0-9]{1,7});/g, (whole, code: string) => characterOf(Number(code)) ?? whole);
  result = result.replace(
    /&#[xX]([0-9a-fA-F]{1,6});/g,
    (whole, code: string) => characterOf(Number.parseInt(code, 16)) ?? whole,
  );
  result = result.replace(/&(?!amp;)[a-z][a-z0-9]{1,9};/gi, " ");
  return result.replace(/&amp;/gi, "&");
}

/** The address the reader writes between parentheses beside a link's words. */
const LINK_IN_PARENS = /\(\s*https?:\/\/[^\s()]*\s*\)/gi;

/**
 * Whether some words are in a court's text word for word (case, accents, punctuation and marks aside), and long
 * enough to say something: an excerpt by default, a place may be shorter (`reading_in_text`).
 */
export function inText(excerpt: string | null | undefined, body: string | null | undefined, shortest = 12): boolean {
  const said = plain((excerpt ?? "").replace(LINK_IN_PARENS, " "));
  const written = plain(unmarked(body).replace(LINK_IN_PARENS, " "));
  return said.length >= Math.max(shortest, 1) && ` ${written} `.includes(` ${said} `);
}

// ---------- The court's words as a person reads them ----------

/** The named entities a court's page writes, as a reader sees them; a letter keeps the case its name gives it. */
const SHOWN: Record<string, string> = {
  ...NAMED,
  amp: "&",
  sect: "§",
  para: "¶",
  deg: "°",
  middot: "·",
  hellip: "…",
  bull: "•",
  ldquo: "“",
  rdquo: "”",
  lsquo: "‘",
  rsquo: "’",
  laquo: "«",
  raquo: "»",
  ndash: "–",
  mdash: "—",
  copy: "©",
  reg: "®",
  euro: "€",
  times: "×",
  sup1: "¹",
  sup2: "²",
  sup3: "³",
  frac12: "½",
  ensp: " ",
  emsp: " ",
  thinsp: " ",
  shy: "",
  zwnj: "",
  zwj: "",
};

function shownEntity(code: string): string {
  if (code.startsWith("#x") || code.startsWith("#X")) return characterOf(Number.parseInt(code.slice(2), 16)) ?? "";
  if (code.startsWith("#")) return characterOf(Number(code.slice(1))) ?? "";
  const found = SHOWN[code.toLowerCase()];
  if (found === undefined) return " ";
  const first = code.charAt(0);
  return found.length === 1 && first !== first.toLowerCase() ? found.toUpperCase() : found;
}

/** The elements whose start and end part lines: a paragraph, a row of a table, an item, a heading. */
const LINE_TAGS =
  "p|div|tr|li|h[1-6]|table|tbody|thead|tfoot|ul|ol|dl|dt|dd|blockquote|center|pre|hr|section|article|header|footer|address|caption|body|html|form|fieldset|main|nav|aside|figure|figcaption|details|summary";
const LINE = new RegExp(`</?(?:${LINE_TAGS})(?:[\\s/][^<>]*)?>`, "gi");
/** An element the page never shows, with what is inside it. */
const UNSHOWN = /<(script|style|head|title|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
/** An element the page hides by its attribute or its style, with what is inside it. */
const HIDDEN =
  /<([a-z][a-z0-9]*)\b[^>]*?(?:\shidden(?=[\s>=/])|display\s*:\s*none|visibility\s*:\s*hidden)[^>]*>[\s\S]*?<\/\1\s*>/gi;
const LINK = /<a\b[^>]*?\bhref\s*=\s*(["']?)(https?:\/\/[^"'\s<>]+)\1[^>]*>([\s\S]*?)<\/a\s*>/gi;
const STRUCK = /<(del|s|strike)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi;
const STRUCK_BY_STYLE = /<([a-z][a-z0-9]*)\b[^>]*?line-through[^>]*>([\s\S]*?)<\/\1\s*>/gi;
const ENTITY = /&(#[0-9]{1,7}|#[xX][0-9a-fA-F]{1,6}|[a-zA-Z][a-zA-Z0-9]{1,9});/g;
const HTML = /<\/?[a-z][a-z0-9]*(?:[\s/][^<>]*)?>/i;

export interface CourtTextOptions {
  /** How struck words are said: they stay, said struck (the screen gives its words). */
  struck?: (words: string) => string;
  /** The text is a window that starts inside a longer text: a mark cut at its start is left out. */
  cutStart?: boolean;
  /** The text is a window that ends inside a longer text: a mark cut at its end is left out. */
  cutEnd?: boolean;
}

/**
 * A court's text as a person reads it, never as markup (ONE's /publicacoes): what the page never shows or hides left
 * out; a paragraph, a row or a line break a new line, a cell a space; where a link leads written beside its words;
 * struck words said struck; every entity its character, a letter in its case; spaces as one, and one blank line at
 * most. A text with no marks keeps its own lines; in a page of marks, a line break of the source is a space. A window
 * cut from a longer text drops the mark, the entity or the hidden element it cuts in two.
 */
export function courtText(source: string | null | undefined, options: CourtTextOptions = {}): string {
  let text = source ?? "";
  const html = HTML.test(text);
  if (options.cutStart) {
    for (const tag of ["style", "script", "head", "title"]) {
      const close = text.search(new RegExp(`</${tag}\\s*>`, "i"));
      const open = text.search(new RegExp(`<${tag}\\b`, "i"));
      if (close >= 0 && (open < 0 || close < open)) text = text.slice(text.indexOf(">", close) + 1);
    }
    const comment = text.indexOf("-->");
    if (comment >= 0 && (text.indexOf("<!--") < 0 || comment < text.indexOf("<!--"))) text = text.slice(comment + 3);
    const close = text.indexOf(">");
    const open = text.indexOf("<");
    if (html && close >= 0 && close < 1000 && (open < 0 || close < open)) text = text.slice(close + 1);
    text = text.replace(/^[a-zA-Z0-9#]{1,10};/, "");
  }
  if (options.cutEnd) {
    text = text.replace(/<(style|script|head|title)\b(?![\s\S]*<\/\1\s*>)[\s\S]*$/i, " ");
    text = text.replace(/<!--(?![\s\S]*-->)[\s\S]*$/, " ");
    text = text.replace(/<[^<>]*$/, "");
    text = text.replace(/&[a-zA-Z0-9#]{0,10}$/, "");
  }
  if (html) text = text.replace(/\r?\n|\r/g, " ");
  text = text.replace(/<!--[\s\S]*?-->/g, " ");
  text = text.replace(UNSHOWN, " ");
  text = text.replace(HIDDEN, " ");
  text = text.replace(LINK, (whole, _quote: string, href: string, words: string) => {
    const address = href.replace(/&amp;/gi, "&");
    return words.includes(href) || words.includes(address) ? words : `${words} (${address})`;
  });
  const struck = options.struck ?? ((words: string) => words);
  const strike = (_whole: string, _tag: string, words: string) => {
    const said = courtText(words).replace(/\s+/g, " ").trim();
    return said ? struck(said) : " ";
  };
  text = text.replace(STRUCK, strike);
  text = text.replace(STRUCK_BY_STYLE, strike);
  text = text.replace(/<br\s*\/?>/gi, "\n");
  text = text.replace(LINE, "\n");
  text = text.replace(/<\/?(?:td|th)(?:[\s/][^<>]*)?>/gi, " ");
  text = text.replace(INLINE, "");
  text = text.replace(BLOCK, " ");
  text = text.replace(/<[!?][^<>]*>/g, " ");
  text = text.replace(ENTITY, (_whole, code: string) => shownEntity(code));
  text = text.replace(/[\u00a0\u202f\u2009\u2002\u2003\u2007\t\f\v]/g, " ").replace(/[\u200b\u200c\ufeff\u00ad]/g, "");
  // The joiner alone: inside a class beside another mark it reads as one joined character.
  text = text.replace(/\u200d/g, "");
  const lines = text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/ {2,}/g, " ").trim());
  return lines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** The start of a text, up to a length, ending on a whole word when one ends near it. */
function startOf(text: string, length: number): string {
  if (text.length <= length) return text;
  const cut = text.slice(0, length);
  const space = cut.search(/\s\S*$/);
  return (space > length - 80 ? cut.slice(0, space) : cut).trimEnd();
}

/** The end of a text, up to a length, starting on a whole word when one starts near it. */
function endOf(text: string, length: number): string {
  if (text.length <= length) return text;
  const cut = text.slice(text.length - length);
  const space = cut.search(/\s/);
  return (space >= 0 && space < 80 ? cut.slice(space) : cut).trimStart();
}

/** How much of a court's text a list shows: its start and its end, or the whole when it is short. */
export const EXCERPT_HEAD = 600;
export const EXCERPT_TAIL = 300;

/**
 * What a list shows of a court's text (`publication_row` gives the text whole when short, else a long start and a long
 * end): the words read by `courtText`, whole when they fit the start and the end together, else their first
 * `EXCERPT_HEAD` and last `EXCERPT_TAIL` characters, each cut on a whole word.
 */
export function courtExcerpt(
  head: string | null | undefined,
  tail: string | null | undefined,
  options: Pick<CourtTextOptions, "struck"> = {},
): { head: string; tail: string | null } {
  if (tail === null || tail === undefined) {
    const whole = courtText(head, options);
    if (whole.length <= EXCERPT_HEAD + EXCERPT_TAIL) return { head: whole, tail: null };
    return { head: startOf(whole, EXCERPT_HEAD), tail: endOf(whole, EXCERPT_TAIL) };
  }
  const start = courtText(head, { ...options, cutEnd: true });
  const end = courtText(tail, { ...options, cutStart: true });
  return { head: startOf(start, EXCERPT_HEAD), tail: endOf(end, EXCERPT_TAIL) || null };
}

// ---------- Numbers and terms ----------

const NUMBER_WORDS: Record<string, number> = {
  um: 1,
  uma: 1,
  dois: 2,
  duas: 2,
  tres: 3,
  quatro: 4,
  cinco: 5,
  seis: 6,
  sete: 7,
  oito: 8,
  nove: 9,
  dez: 10,
  onze: 11,
  doze: 12,
  treze: 13,
  quatorze: 14,
  catorze: 14,
  quinze: 15,
  dezesseis: 16,
  dezasseis: 16,
  dezessete: 17,
  dezassete: 17,
  dezoito: 18,
  dezenove: 19,
  dezanove: 19,
  vinte: 20,
  trinta: 30,
  quarenta: 40,
  cinquenta: 50,
  cincoenta: 50,
  sessenta: 60,
  setenta: 70,
  oitenta: 80,
  noventa: 90,
  cem: 100,
  cento: 100,
  duzentos: 200,
  duzentas: 200,
  trezentos: 300,
  trezentas: 300,
};

/** The value of one word of a number: a figure of up to three digits, or a Portuguese word from one to 300. */
export function numberOf(token: string): number | null {
  if (/^[0-9]{1,3}$/.test(token)) return Number(token);
  return Object.hasOwn(NUMBER_WORDS, token) ? (NUMBER_WORDS[token] ?? null) : null;
}

const isFigure = (word: string): boolean => /^[0-9]/.test(word);
const isTens = (value: number): boolean => value >= 20 && value <= 90 && value % 10 === 0;

/**
 * The numbers a run of words writes, each once (`reading_number_values`): "15 (quinze)" is one, "vinte e cinco" is
 * 25, and each of a list or a range is its own ("15 e 30", "10 ou 15", "15 a 30").
 */
export function numberValues(words: readonly string[]): number[] {
  const seen: number[] = [];
  let current: number | null = null;
  // The largest part the number being read may still take: 99 after the hundreds, 9 after the tens.
  let openTo = 0;
  let joined = false;
  for (const word of words) {
    if (word === "e" || word === "ou" || word === "a") {
      joined = word === "e";
      continue;
    }
    const value = numberOf(word);
    if (value === null) {
      joined = false;
      continue;
    }
    if (!isFigure(word) && joined && current !== null && value <= openTo) {
      current += value;
      openTo = isTens(value) ? 9 : 0;
    } else {
      if (current !== null && !seen.includes(current)) seen.push(current);
      current = value;
      openTo =
        isFigure(word) || word === "cem"
          ? 0
          : value === 100 || value === 200 || value === 300
            ? 99
            : isTens(value)
              ? 9
              : 0;
    }
    joined = false;
  }
  if (current !== null && !seen.includes(current)) seen.push(current);
  return seen;
}

const isJoiner = (word: string): boolean => word === "e" || word === "ou" || word === "a";

/** Where the run of number words that ends right before `end` starts (0-based, end excluded). */
function numberRunStart(words: readonly string[], end: number): number {
  let j = end - 1;
  while (j >= 0 && (isJoiner(words[j] ?? "") || numberOf(words[j] ?? "") !== null)) j -= 1;
  return j;
}

/** The numbers of days a text writes, right before each "dia" or "dias", each once, 1 to 365, in order (`reading_term_values`). */
export function termValues(source: string | null | undefined): number[] {
  const words = plain(source).split(" ");
  const seen: number[] = [];
  words.forEach((word, i) => {
    if (word !== "dia" && word !== "dias") return;
    const j = numberRunStart(words, i);
    for (const value of numberValues(words.slice(j + 1, i))) {
      if (value >= 1 && value <= 365 && !seen.includes(value)) seen.push(value);
    }
  });
  return seen.sort((a, b) => a - b);
}

const NAMED_TERMS = new Set([
  "decendio",
  "decendios",
  "quinquidio",
  "quinquidios",
  "triduo",
  "triduos",
  "quinzena",
  "quinzenas",
  "bimestre",
  "bimestres",
  "trimestre",
  "trimestres",
  "semestre",
  "semestres",
  "bienio",
  "trienio",
  "quinquenio",
]);
const HOUR_WORDS = new Set(["hora", "horas", "h", "hs", "hrs"]);
const UNIT_WORDS = new Set([...HOUR_WORDS, "semana", "semanas", "mes", "meses", "ano", "anos"]);

/**
 * Whether a text sets a term in hours, weeks, months or years, or names one by its length (`reading_other_units`).
 * An hour of the day ("às 14 horas", "das 8h às 18h") is none; any other measure ("menor de 12 anos") is taken for one.
 */
export function otherUnits(source: string | null | undefined): boolean {
  const words = plain(source).split(" ");
  for (let i = 0; i < words.length; i += 1) {
    const word = words[i] ?? "";
    if (NAMED_TERMS.has(word)) return true;
    let amounts: string[] | null = null;
    let hourly = false;
    let j = -1;
    if (UNIT_WORDS.has(word)) {
      hourly = HOUR_WORDS.has(word);
      j = numberRunStart(words, i);
      amounts = words.slice(j + 1, i);
    } else {
      // The hours written onto their figure ("48h").
      const onto = /^([0-9]{1,3})(h|hs|hrs)$/.exec(word);
      if (onto?.[1] !== undefined) {
        hourly = true;
        j = i - 1;
        amounts = [onto[1]];
      }
    }
    if (amounts !== null) {
      const values = numberValues(amounts);
      const before = j >= 0 ? (words[j] ?? "") : "";
      const hourOfDay =
        hourly && (before === "as" || before === "das" || before === "pelas") && values.every((v) => v <= 23);
      if (values.length > 0 && !hourOfDay) return true;
    }
  }
  return false;
}

// ---------- Days and hours ----------

const MONTHS = [
  "janeiro",
  "fevereiro",
  "marco",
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
const MONTH_NAMES = MONTHS.join("|");

/** A day as YYYY-MM-DD when it exists, or null (PostgreSQL's make_date, which refuses year 0). */
function dayOf(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(year) || year < 1 || month < 1 || month > 12 || day < 1) return null;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const lengths = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (day > (lengths[month - 1] ?? 0)) return null;
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** A light text, padded with spaces, with no address of a link. */
const lightWithoutLinks = (source: string | null | undefined): string =>
  ` ${light(source)} `.replace(/https?:\/\/[^\s]+/gi, " ");

const NUMERIC_DATE = /[^0-9.,/-]([0-9]{1,2})([/.-])([0-9]{1,2})\2(19[0-9]{2}|20[0-9]{2}|[0-9]{2})(?=[^0-9])/g;
const WORDED_DATE = new RegExp(
  `[^0-9]([0-9]{1,2})(?:º|o)? de (${MONTH_NAMES}),? de (19[0-9]{2}|20[0-9]{2})(?=[^0-9])`,
  "g",
);

/**
 * The days a text writes, each once, as YYYY-MM-DD in the order written (`reading_dates`): in figures with the same
 * sign between them ("10/11/2099", "5.3.99"), never inside a longer number, and in words ("1º de março de 2099");
 * never in the address of a link.
 */
export function dates(source: string | null | undefined): string[] {
  const text = lightWithoutLinks(source);
  const found: string[] = [];
  const add = (day: string | null) => {
    if (day !== null && !found.includes(day)) found.push(day);
  };
  for (const m of text.matchAll(NUMERIC_DATE)) {
    let year = Number(m[4]);
    if (year < 100) year += 2000;
    add(dayOf(year, Number(m[3]), Number(m[1])));
  }
  for (const m of text.matchAll(WORDED_DATE)) {
    add(dayOf(Number(m[3]), MONTHS.indexOf(m[2] ?? "") + 1, Number(m[1])));
  }
  return found;
}

const CASE_REFERENCE =
  /(?<![\p{L}\p{N}_])(mov|movs|movimentacao|movimentacoes|evento|eventos|seq|fls|fl|folhas?|lt|lote|item|itens|id|arts?|artigos?|inciso|anexos?|docs?|pags?|paginas?|nº|nr|numero|n\.|no\.)\.? [0-9]{1,2}[/.-][0-9]{1,2}/gu;
const LOOSE_NUMERIC = /[^0-9.,/-][0-9]{1,2}[/.-][0-9]{1,2}(?![0-9]|[/.-][0-9])/;
const LOOSE_WORDED = new RegExp(`[^0-9][0-9]{1,2}(?:º|o)? de (${MONTH_NAMES})(?!,? de (19|20)[0-9]{2})`);
const LOOSE_DAY = new RegExp(` dia [0-9]{1,2}(?![0-9]|º? ?[/.-][0-9]|(?:º|o)? de (${MONTH_NAMES}))`);

/**
 * Whether a text writes a day without its year ("24/11", "24 de novembro", "no dia 24") (`reading_loose_days`). A
 * reference to a part of the case ("mov. 12.1", "fls. 12/14") and the address of a link are none.
 */
export function looseDays(source: string | null | undefined): boolean {
  const text = lightWithoutLinks(source).replace(CASE_REFERENCE, " ");
  return LOOSE_NUMERIC.test(text) || LOOSE_WORDED.test(text) || LOOSE_DAY.test(text);
}

const LONG_TIME =
  /[^0-9:/.,]([0-9]{1,2}) ?(?:h|hs|hrs|horas?) e ([0-9]{1,2})(?: ?(?:min|mins|minutos?))?(?! ?(?:dias?|semanas?|mes|meses|anos?|horas?|hs|hrs|h)(?:[^0-9a-z]|$))(?=[^0-9a-z])/g;
const MINUTES_TIME =
  /[^0-9:/.,]([0-9]{1,2}) ?(?::|h ?)([0-9]{2})(?!:[0-9])(?: ?(?:h|hs|hrs|horas?|min|mins|minutos?|m))?(?=[^0-9a-z])/g;
const WORDS_TIME =
  /[^0-9:/.,]([0-9]{1,2}) ?(?:h|hs|hrs|horas?) e (?:meia|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|treze|quatorze|catorze|quinze|dezesseis|dezessete|dezoito|dezenove|vinte|trinta|quarenta|cinquenta|[0-9]{1,2})(?=[^0-9a-z])/g;
const HOUR_TIME = /[^0-9:/.,]([0-9]{1,2}) ?(?:h|hs|hrs|horas?)(?=[^0-9a-z])/g;
const SIGNATURE_TIME = /[0-9]{1,2}:[0-9]{2}:[0-9]{2}/g;

const clock = (hour: number, minute: number, second: number): string =>
  [hour, minute, second].map((n) => String(n).padStart(2, "0")).join(":");

/**
 * The hours a text writes, each once, as HH:MM:SS in the order read (`reading_times`): "14 horas e 30 minutos", then
 * "14:30", "14h30", "14 h 30", then a whole hour ("14h", "14 horas"). Each form is taken out once read. A time with
 * its seconds is a signature's and none; minutes in words ("14h e trinta") are read as the hour and one second, which
 * no answer is. Nothing in the address of a link is an hour.
 */
export function times(source: string | null | undefined): string[] {
  let text = lightWithoutLinks(source);
  const found: string[] = [];
  const add = (moment: string) => {
    if (!found.includes(moment)) found.push(moment);
  };
  for (const m of text.matchAll(LONG_TIME)) {
    const hour = Number(m[1]);
    const minute = Number(m[2]);
    if (hour <= 23 && minute <= 59) add(clock(hour, minute, 0));
  }
  text = text.replace(LONG_TIME, " ").replace(SIGNATURE_TIME, " ");
  for (const m of text.matchAll(MINUTES_TIME)) {
    const hour = Number(m[1]);
    const minute = Number(m[2]);
    if (hour <= 23 && minute <= 59) add(clock(hour, minute, 0));
  }
  text = text.replace(MINUTES_TIME, " ");
  for (const m of text.matchAll(WORDS_TIME)) {
    const hour = Number(m[1]);
    if (hour <= 23) add(clock(hour, 0, 1));
  }
  text = text.replace(WORDS_TIME, " ");
  for (const m of text.matchAll(HOUR_TIME)) {
    const hour = Number(m[1]);
    if (hour <= 23) add(clock(hour, 0, 0));
  }
  return found;
}

/** A day written as YYYY-MM-DD that exists, or null (`reading_date`). */
export function readDay(source: string | null | undefined): string | null {
  const m = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(source ?? "");
  if (m === null) return null;
  return dayOf(Number(m[1]), Number(m[2]), Number(m[3]));
}

// ---------- Where a term starts ----------

const OWN =
  "((sua|seu|efetiva|efetivo|respectiva|respectivo|presente|propria|proprio|data d[aeo]|primeiro dia util seguinte a[o]? d[aeo]) )*(intimacao|intimacoes|publicacao|publicacoes|ciencia|disponibilizacao|leitura|notificacao)";
const STARTS = "(d[aeo]s?|[ao]s?|dest[ae]s?|dess[ae]s?|nest[ae]s?|hoje)";
const BACKWARD = / (antes d[aeo]s?|que antecede|anteriores? a) /;
const COUNTED_FROM = new RegExp(
  ` (a contar|contados?|contadas?|a partir|apos|depois) (a partir )?${STARTS}(?= )(?! (${OWN}|que|partir) )`,
);
const ATTACHED = new RegExp(
  ` (a contar|contados?|contadas?|a partir) (a partir )?${STARTS}(?= )(?! (${OWN}|que|partir) )`,
);
const DAYS_OF = new RegExp(` dias (do|da|dos|das|dest[ae]|dess[ae]|nest[ae]) (?!${OWN} )`);
// A day or a hearing the term runs from.
const HERE_WORDS = / (nesta data|desta data|nesta audiencia|em audiencia|hoje) /;
// What has to happen first, said right before the term.
const BEFORE_WORDS =
  / (nesta data|desta data|nesta audiencia|em audiencia|hoje|apos|depois|transit[a-z]*|decorrid[a-z]*|decurso|cumprid[a-z]*|juntad[a-z]*|retorn[a-z]*|vinda|sobrevind[a-z]*|findo|finda|esgotad[a-z]*|ultrapassad[a-z]*|havendo|uma vez|tao logo|assim que) /;

/**
 * Whether a term is counted from something other than the publication (`reading_other_start`): in the excerpt, in
 * the twelve words right after it, or in the fifteen right before it, at every place the excerpt is in the text.
 * "Da intimação", "da publicação", "da ciência" are the publication's. An excerpt not found in the text fails closed.
 */
export function otherStart(excerpt: string | null | undefined, body: string | null = null): boolean {
  const said = ` ${plain((excerpt ?? "").replace(LINK_IN_PARENS, " "))} `;
  const beforeTerm = /^(.*?) dias? /.exec(said)?.[1] ?? "";
  if (
    COUNTED_FROM.test(said) ||
    DAYS_OF.test(said) ||
    BACKWARD.test(said) ||
    HERE_WORDS.test(said) ||
    BEFORE_WORDS.test(`${beforeTerm} `)
  ) {
    return true;
  }
  if (body === null) return false;
  if (trimSpaces(said).length === 0) return true;
  const written = ` ${plain(unmarked(body).replace(LINK_IN_PARENS, " "))} `;
  let rest = written;
  let index = rest.indexOf(said);
  if (index < 0) return true;
  while (index >= 0) {
    const end = index + said.length;
    const after = trimSpaces(rest.slice(end, end + 600)).split(" ");
    const head = ` ${after.slice(0, 12).join(" ")} `;
    if (ATTACHED.test(head) || BACKWARD.test(head)) return true;
    // The window before it, as the SQL's substring took it (positions are 1-based there).
    const at = index + 1;
    const from = Math.max(at - 600, 1) - 1;
    const before = trimSpaces(rest.slice(from, from + Math.min(at, 600))).split(" ");
    const tail = ` ${before.slice(Math.max(before.length - 15, 0)).join(" ")} `;
    if (BEFORE_WORDS.test(tail)) return true;
    rest = rest.slice(end - 1);
    index = rest.indexOf(said);
  }
  return false;
}

/** The text compared as words, with a space at each end. */
const spaced = (body: string | null | undefined): string => ` ${plain(unmarked(body))} `;

const IN_HEARING =
  / ((saem|saindo|sairam|saiam) (as partes|os presentes|as partes presentes|os advogados|as partes e seus advogados|as partes e os advogados|os procuradores)( [a-z]+){0,3} (intimad|cientes|cientificad)|(os presentes|as partes presentes|os advogados presentes) (saem|sairam|ficam|restam|ficaram|estao)( [a-z]+){0,2} (intimad|cientes|cientificad)|(ficam|restam|ficaram) (os presentes|as partes presentes|os advogados presentes)( [a-z]+){0,3} (intimad|cientes|cientificad)|(intimad|cientes|cientificad)[a-z]* (em|na|nesta) (audiencia|sessao)|(intimados|intimadas|cientes|cientificados|cientificadas) (os presentes|as partes presentes)|(proferida|publicada|prolatada|dada|lida) em audiencia)/;
const HEARING_RECORD =
  / ((termo|ata|assentada) d[aeo] (audiencia|sessao)|aberta a (audiencia|sessao)|(nesta|neste) (audiencia|sessao)|presentes? (as partes|a parte|o autor|a autora|o reu|a re|os advogados|o advogado|a advogada|o preposto|a preposta|o requerente|a requerente|o requerido|a requerida))/;

/**
 * Whether a court's text tells the parties in the hearing itself, or is the record of a hearing or a session
 * (`reading_hearing_intimation`): a term of it may have started before the publication.
 */
export function hearingIntimation(body: string | null | undefined): boolean {
  const text = spaced(body);
  return IN_HEARING.test(text) || HEARING_RECORD.test(text);
}

// ---------- How and where a hearing is held ----------

export type HearingMode = "presencial" | "videoconferencia" | "hibrida";
export type TextMode = HearingMode | "mista";

const DISTANCE =
  / (video ?conferencia|video ?chamada|telepresencia|por video|(salas?|audiencias?|sessao|sessoes|forma|modo|modalidade|formato|ambiente|meio|plataforma|sera)( [a-z]+){0,3} virtua|virtualmente|online|on line|zoom|teams|meet|webex|(forma|modo|modalidade|formato|audiencia|sessao) remot|remotamente)/;

/**
 * How a court's text says a hearing is held (`reading_mode`): `hibrida`, `videoconferencia` (any word of a distance),
 * `presencial` (none), or `mista` when it speaks of both without saying hybrid. An electronic case says nothing of it.
 */
export function mode(body: string | null | undefined): TextMode {
  const text = spaced(body).replace(/ (processos?|autos|feitos?) (virtua|eletronic)[a-z]*/g, " ");
  if (/ (hibrid|semipresencial)/.test(text)) return "hibrida";
  if (DISTANCE.test(text)) return / presencia/.test(text) ? "mista" : "videoconferencia";
  return "presencial";
}

/** Whether a court's text has words struck through (`reading_struck`), read in its marks. */
export function struck(body: string | null | undefined): boolean {
  return /<(del|s|strike)([\s/>]|$)/i.test(body ?? "");
}

const CHANGE_WORDS =
  / (redesign|remarc|reagend|reapraz|desmarc|adiad|adiament|adio |posterg|nova data|novo horario|nova audiencia|novas audiencias|sem efeito(?! suspensivo)|retir[a-z]*( se)? de pauta|transfir|transferid|convert|conversao|altero |alterad|alteracao|revog|readequ|leia se|onde se le|retific|errat|erro material)/;
const HEARING_STRUCK_OFF = / audiencias? (cancelada|desmarcada|suspensa|antecipada|prejudicada)s? /;
const HEARING_SAID_STRUCK_OFF =
  / audiencias?( [a-z0-9]+){0,20}(?<! (passagem|passagens|reserva|reservas|viagem|viagens|compra|conexao|rota|escala|bagagem|mala|operacao|linha|tarifa|emissao|venda|autorizacao|tutela|liminar|medida)) (fica|ficam|esta|estao|foi|foram|resta|restam|sera|seja) (cancelada|desmarcada|suspensa|antecipada|prejudicada)s? /;
const STRIKES_HEARING = / (cancel|suspend|suspens|antecip|prejudic)[a-z]*( se)? (a|as|da|das|esta|essa) audiencias?/;

/**
 * Whether a court's text speaks of a hearing moved, adjourned, cancelled, converted, made void or corrected, or of a
 * new hearing in the place of another (`reading_changes_hearing`); never of the cancelled flight a lawsuit is about.
 */
export function changesHearing(body: string | null | undefined): boolean {
  const text = spaced(body);
  return (
    CHANGE_WORDS.test(text) ||
    HEARING_STRUCK_OFF.test(text) ||
    HEARING_SAID_STRUCK_OFF.test(text) ||
    STRIKES_HEARING.test(text)
  );
}

/** Whether a court's text names the zone its hour is in ("horário de Brasília", "UTC-3") (`reading_names_zone`). */
export function namesZone(body: string | null | undefined): boolean {
  return / (brasilia|fuso|fusos|utc|gmt|horario oficial|hora oficial)(?= )/.test(spaced(body));
}

/** Whether a court's text sets a session of judgment, no hearing of the client's (`reading_judgment_session`). */
export function judgmentSession(body: string | null | undefined): boolean {
  return / (sessao( virtual| presencial| telepresencial| ordinaria| extraordinaria)? (de|do) julgamento|pauta de julgamento|julgamento virtual|plenario virtual)/.test(
    spaced(body),
  );
}

/** Whether a court's text sets a virtual session (`reading_session_virtual`, 0219). */
export function sessionVirtual(body: string | null | undefined): boolean {
  return / (sessao( de julgamento)? virtual|julgamento virtual|plenario virtual|ambiente virtual)/.test(spaced(body));
}

/** Whether an excerpt names a hearing, or a session of conciliation or mediation (`reading_names_hearing`). */
export function namesHearing(excerpt: string | null | undefined): boolean {
  return / (audiencia|sessao de (conciliacao|mediacao))/.test(` ${plain(excerpt)} `);
}

/** The https addresses a text links to, whole, each once and sorted, a closing sign left out (`reading_links`). */
export function links(body: string | null | undefined): string[] {
  const text = (body ?? "").replaceAll("&amp;", "&");
  const found = new Set<string>();
  for (const m of text.matchAll(/https:\/\/[^\s"'<>]+/gi)) found.add(m[0].replace(/[.,;:)\]}]+$/, ""));
  return [...found].sort();
}

const ACT_STOP_WORDS = new Set(["das", "dos", "aos", "sobre", "para", "com", "que", "por"]);

/**
 * Whether a court's text names an act of the list (`reading_act_in_text`): each word of its name longer than two
 * letters (what is between parentheses and the common ones aside), by its first seven letters.
 */
export function actInText(actName: string | null | undefined, body: string | null | undefined): boolean {
  const words = plain((actName ?? "").replace(/\([^)]*\)/g, " "))
    .split(" ")
    .filter((w) => w.length > 2 && !ACT_STOP_WORDS.has(w));
  const written = spaced(body);
  return words.length > 0 && words.every((w) => written.includes(` ${w.slice(0, 7)}`));
}

export type HearingKind = "conciliacao" | "instrucao" | "una" | "outra";

/** The kind of hearing the AI read, when the text names it; any other is `outra`. */
export function hearingKind(said: string | null | undefined, body: string | null | undefined): HearingKind {
  const written = spaced(body);
  if (
    said === "una" &&
    (written.includes(" una ") ||
      written.includes(" concentrada ") ||
      (written.includes(" concilia") && written.includes(" instrucao")))
  ) {
    return "una";
  }
  if (said === "conciliacao" && written.includes(" concilia")) return "conciliacao";
  if (said === "instrucao" && written.includes(" instrucao")) return "instrucao";
  return "outra";
}

// ---------- The deciders ----------

/** A field of the AI's answer as text, as PostgreSQL's `->>` reads it. */
function field(answer: unknown, key: string): string | null {
  if (answer === null || typeof answer !== "object" || Array.isArray(answer)) return null;
  const value = (answer as Record<string, unknown>)[key];
  if (value === undefined || value === null) return null;
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
}

/** Whether a field of the AI's answer is the JSON `true`. */
function isTrue(answer: unknown, key: string): boolean {
  return answer !== null && typeof answer === "object" && (answer as Record<string, unknown>)[key] === true;
}

export type DeadlineRefusal =
  | "text_truncated"
  | "no_term"
  | "days_unread"
  | "other_start"
  | "struck_text"
  | "excerpt_not_in_text"
  | "days_not_in_excerpt"
  | "several_terms"
  | "other_units"
  | "intimated_in_hearing";

export type DeadlineAct = { code: string; name: string; days: number };

export type DeadlineVerdict =
  | { ok: true; days: number; counting: "business" | "calendar"; act: string | null; quote: string }
  | { ok: false; code: DeadlineRefusal };

/**
 * Whether the term the AI read of a publication is taken (the deadline part of `record_publication_reading`). The
 * acts are the active ones of the list: the act the AI named is kept only when the text names it. `truncated` is a
 * text the gazette keeps cut short.
 */
export function acceptDeadline(
  answer: unknown,
  body: string,
  acts: readonly DeadlineAct[],
  options: { truncated?: boolean } = {},
): DeadlineVerdict {
  const quote = left(field(answer, "trecho") ?? "", 600);
  const daysText = field(answer, "dias") ?? "";
  const days = /^[0-9]{1,3}$/.test(daysText) ? Number(daysText) : null;
  const text = unmarked(body);
  const refuse = (code: DeadlineRefusal): DeadlineVerdict => ({ ok: false, code });

  if (options.truncated === true) return refuse("text_truncated");
  if (!isTrue(answer, "ha_prazo")) return refuse("no_term");
  if (days === null || days < 1 || days > 365) return refuse("days_unread");
  if (field(answer, "a_partir") !== "publicacao") return refuse("other_start");
  if (struck(body)) return refuse("struck_text");
  if (!inText(quote, body)) return refuse("excerpt_not_in_text");
  if (!termValues(quote).includes(days)) return refuse("days_not_in_excerpt");
  if (termValues(text).length > 1) return refuse("several_terms");
  if (otherUnits(text)) return refuse("other_units");
  if (hearingIntimation(body)) return refuse("intimated_in_hearing");
  if (otherStart(quote, body)) return refuse("other_start");

  // Calendar days when the AI or the text says so anywhere ("corridos", never "decorrido").
  const counting =
    field(answer, "contagem") === "corridos" || / corridos? /.test(` ${plain(text)} `) ? "calendar" : "business";
  const named = field(answer, "ato");
  const act = acts.find((a) => a.code === named && actInText(a.name, body))?.code ?? null;
  return { ok: true, days, counting, act, quote };
}

export type HearingRefusal =
  | "text_truncated"
  | "no_hearing"
  | "hearing_moved"
  | "hearing_cancelled"
  | "no_new_hearing"
  | "date_unread"
  | "struck_text"
  | "judgment_session"
  | "hearing_changed"
  | "excerpt_not_in_text"
  | "not_a_hearing"
  | "date_not_in_excerpt"
  | "time_not_in_excerpt"
  | "several_dates"
  | "several_times"
  | "zone_named"
  | "time_unlikely"
  | "past"
  | "mode_unclear"
  | "place_not_in_text"
  | "link_not_in_text";

export type HearingOptions = {
  truncated?: boolean;
  /** The court's zone; an hour said in Brasília's time of a court elsewhere is a person's. */
  courtZone?: string;
  firstHour?: number;
  lastHour?: number;
};

export type HearingVerdict =
  | {
      ok: true;
      status: "scheduled" | "rescheduled" | "cancelled";
      day: string;
      time: string;
      kind: HearingKind;
      mode: HearingMode;
      place: string | null;
      link: string | null;
      quote: string;
    }
  | { ok: false; code: HearingRefusal };

const sameList = (list: readonly string[], only: string): boolean => list.length === 1 && list[0] === only;

/**
 * Whether the hearing the AI read of a publication is taken (the hearing part of `record_publication_reading`; the
 * agenda's own hearings are the caller's). `today` is the court's day, "YYYY-MM-DD", or its moment,
 * "YYYY-MM-DDTHH:MM": days before it do not count as another day set, and a hearing at or before it is past. With a
 * day only, a hearing on that very day is taken as past (a person sees it); with none, every day counts and nothing
 * is past. Only a new hearing (`marcada`) is ever taken, so `status` is always `scheduled`.
 */
export function acceptHearing(
  answer: unknown,
  body: string,
  today?: string,
  options: HearingOptions = {},
): HearingVerdict {
  const quote = left(field(answer, "trecho") ?? "", 600);
  const situation = field(answer, "situacao");
  const day = readDay(field(answer, "data"));
  const hour = field(answer, "hora") ?? "";
  const time = /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(hour) ? hour : null;
  const said = field(answer, "modo");
  const wayHeld: HearingMode =
    said === "presencial" || said === "videoconferencia" || said === "hibrida" ? said : "presencial";
  const place = trimSpaces(left(field(answer, "local") ?? "", 300)) || null;
  const link = trimSpaces(left(field(answer, "link") ?? "", 500)).replace(/[.,;:)\]}]+$/, "") || null;
  const zone = options.courtZone ?? BRASILIA_ZONE;
  const first = options.firstHour ?? FIRST_HOUR;
  const last = options.lastHour ?? LAST_HOUR;
  const todayDay = today === undefined ? null : today.slice(0, 10);
  const todayMoment = today !== undefined && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(today) ? today.slice(0, 16) : null;
  const text = unmarked(body);
  const refuse = (code: HearingRefusal): HearingVerdict => ({ ok: false, code });

  if (options.truncated === true) return refuse("text_truncated");
  if (!isTrue(answer, "ha_audiencia")) return refuse("no_hearing");
  if (situation === "redesignada") return refuse("hearing_moved");
  if (situation === "cancelada") return refuse("hearing_cancelled");
  if (situation !== "marcada") return refuse("no_new_hearing");
  if (day === null || time === null) return refuse("date_unread");
  if (struck(body)) return refuse("struck_text");
  if (judgmentSession(body)) return refuse("judgment_session");
  if (changesHearing(body)) return refuse("hearing_changed");
  if (!inText(quote, body)) return refuse("excerpt_not_in_text");
  if (!namesHearing(quote)) return refuse("not_a_hearing");
  // The day and the hour are read in the excerpt and in the text itself.
  if (!sameList(dates(quote), day) || !dates(text).includes(day)) return refuse("date_not_in_excerpt");
  const moment = `${time}:00`;
  if (!sameList(times(quote), moment) || !times(text).includes(moment)) return refuse("time_not_in_excerpt");
  if (dates(text).filter((d) => todayDay === null || d >= todayDay).length > 1 || looseDays(text)) {
    return refuse("several_dates");
  }
  if (times(text).length > 1) return refuse("several_times");
  if (zone !== BRASILIA_ZONE && namesZone(body)) return refuse("zone_named");
  const hourOfDay = Number(time.slice(0, 2));
  if (hourOfDay < first || hourOfDay > last) return refuse("time_unlikely");
  if (todayMoment !== null ? `${day}T${time}` <= todayMoment : todayDay !== null && day <= todayDay) {
    return refuse("past");
  }
  // How the client is to be there: as the text says it, or a person does.
  if (wayHeld !== mode(body) || (wayHeld === "presencial" && (link !== null || links(quote).length > 0))) {
    return refuse("mode_unclear");
  }
  if (place !== null && !inText(place, body, 2)) return refuse("place_not_in_text");
  // The link is the text's, whole, and the only one the excerpt writes.
  if (
    link !== null &&
    (!/^https:\/\/\S+$/i.test(link) || !links(body).includes(link) || !sameList(links(quote), link))
  ) {
    return refuse("link_not_in_text");
  }
  return {
    ok: true,
    status: "scheduled",
    day,
    time,
    kind: hearingKind(field(answer, "tipo"), body),
    mode: wayHeld,
    place,
    link,
    quote,
  };
}
