/**
 * The bar's rules on advertising for what a firm writes to a person (CFOAB, Provimento 205/2021), as words to look
 * at (`publicidade-v1`): a promise of a result, a price, a fee, a gratuity or a discount, and pressure to decide now.
 * A rule of words: it says what to look at and decides nothing by itself. An answer of OneJur's own that it flags
 * never goes out and calls a person with why; a person is shown what it flags before sending, and sends it only by
 * "Enviar mesmo assim", recorded with the codes, never with the text.
 *
 * And the check of a template before it is submitted to the vendor: the vendor's limits are errors (it would be
 * refused); the words to weigh are warnings for the lawyer.
 *
 * The rule of a firm's content (a post, a slide, a form, a page) is wider, by the articles of the same Provimento: it
 * follows, below (F12).
 */

export const MESSAGE_RULE = "publicidade-v1";

/** The text without accents, in lower case, for looking words up. */
const plain = (value: string): string => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Words that promise a result. The Provimento forbids promising one; whether a given sentence does is the lawyer's to
 * say.
 */
const PROMISES_RESULT =
  /\b(garantid[oa]s?|garantimos|garantia de|causa ganha|ganho certo|vitoria certa|com certeza (voce )?(recebe|ganha))\b|\b100\s?%/;

/**
 * Fees, gratuity or discounts used to attract a client, which the same rules restrict. A message to somebody who is
 * already a client may well speak of fees: a person weighs it.
 */
const SPEAKS_OF_PRICE = /\b(gratis|gratuit[oa]s?|sem custo|nao cobramos|desconto|promocao|honorarios?)\b/;

/** Words that press the person to decide now, which the same rules count as soliciting. */
const PRESSES =
  /\b(so hoje|somente hoje|ultima chance|ultimas vagas|vagas limitadas|por tempo limitado|corra|nao perca|aproveite)\b/;

export const MESSAGE_FINDINGS = ["promises_result", "speaks_of_price", "presses"] as const;
export type MessageFinding = (typeof MESSAGE_FINDINGS)[number];

/** What a message to a person says that the bar's rules on advertising weigh, in a fixed order. */
export function checkMessage(body: string): MessageFinding[] {
  const words = plain(body);
  const findings: MessageFinding[] = [];
  if (PROMISES_RESULT.test(words)) findings.push("promises_result");
  if (SPEAKS_OF_PRICE.test(words)) findings.push("speaks_of_price");
  if (PRESSES.test(words)) findings.push("presses");
  return findings;
}

const PLACEHOLDER = /\{\{\s*(\d{1,2})\s*\}\}/g;

/** The numbers of the placeholders a text carries, in the order they appear: `{{1}}`, `{{2}}`. */
export const placeholdersOf = (body: string): number[] =>
  [...body.matchAll(PLACEHOLDER)].map((match) => Number(match[1]));

/** How many values a text asks for: its distinct placeholders. */
export const paramCountOf = (body: string): number => new Set(placeholdersOf(body)).size;

/** The text as the person will read it, with each value in its place. A missing value leaves its placeholder. */
export const renderTemplate = (body: string, params: readonly string[]): string =>
  body.replace(PLACEHOLDER, (whole, number: string) => params[Number(number) - 1] ?? whole);

export interface TemplateDraft {
  name: string;
  /** `marketing`, `utility` or `authentication`. */
  category: string;
  body: string;
  headerText?: string | null;
  footerText?: string | null;
}

/**
 * What a check found in a template. An `error` is a limit of the vendor: the template would be refused. A `warning`
 * is for the lawyer to weigh: OneJur points at it and decides nothing.
 */
export type TemplateFinding = { code: string; severity: "error" | "warning" };

const CATEGORIES = ["marketing", "utility", "authentication"];

/**
 * Checks a template before it is submitted to the vendor. The limits are the vendor's (its template reference, read
 * on 2026-10-09): a name of lower-case letters, digits and underscores, up to 512 characters; a body of up to 1024; a
 * header and a footer of up to 60; one value at most in the header and none in the footer. That the placeholders run
 * from 1 with no gap is OneJur's own rule: the values are given in order.
 */
export function checkTemplate(draft: TemplateDraft): TemplateFinding[] {
  const findings: TemplateFinding[] = [];
  const error = (code: string) => findings.push({ code, severity: "error" });
  const warning = (code: string) => findings.push({ code, severity: "warning" });

  if (!/^[a-z0-9_]+$/.test(draft.name) || draft.name.length > 512) error("invalid_name");
  if (!CATEGORIES.includes(draft.category)) error("invalid_category");

  const body = draft.body.trim();
  if (!body) error("empty_body");
  if (body.length > 1024) error("body_too_long");

  const numbers = [...new Set(placeholdersOf(body))].sort((a, b) => a - b);
  if (numbers.some((number, index) => number !== index + 1)) error("placeholders_not_in_sequence");

  const header = (draft.headerText ?? "").trim();
  if (header.length > 60) error("header_too_long");
  if (paramCountOf(header) > 1) error("header_too_many_values");

  const footer = (draft.footerText ?? "").trim();
  if (footer.length > 60) error("footer_too_long");
  if (paramCountOf(footer) > 0) error("footer_with_value");

  const words = plain(`${header} ${body} ${footer}`);
  if (PROMISES_RESULT.test(words)) warning("promises_result");
  if (SPEAKS_OF_PRICE.test(words)) warning("speaks_of_price");
  if (PRESSES.test(words)) warning("presses");
  if (draft.category === "marketing") warning("marketing_category");

  return findings;
}

// ---------- The rule of a firm's content (F12) ----------

/**
 * The OAB's rule for a firm's content (F12; carried from the old packages/rules/src/publicity.ts, migration 0383): what a post, a carousel's slide, a form or a
 * broadcast of a law firm may not say, read from the Provimento 205/2021 of the Conselho Federal da OAB on
 * 2026-12-07. OneJur writes the firm's content and checks every text with this rule before a lawyer reads it; the rule
 * only finds, it never approves: what it finds is rewritten by OneJur and read by the lawyer, who alone approves.
 *
 * What it reads, by its articles:
 * - art. 3º, I: no fee, form of payment, gratuity or discount;
 * - art. 3º, III and IV: no specialty the lawyer holds no title of, and no persuasive, self-aggrandizing or comparing
 *   expression;
 * - art. 3º, § 1º: no incitement to a lawsuit nor to hiring;
 * - art. 4º, § 2º, and art. 5º, § 3º: no result, decision, client or concrete case of the firm (a lawsuit's number
 *   included);
 * - art. 6º: no promise of a result;
 * - art. 3º, II: a number on a slide says its source, or it may mislead.
 *
 * And one rule of OneJur's until the legal opinion on soliciting clients: the call of a social post is informative only
 * (save, share, follow), never a way to reach the firm.
 *
 * Pure and narrow on purpose: it flags what its patterns read, so a text with no finding still goes to a lawyer, and
 * a finding the lawyer judges wrong is answered by asking OneJur for another wording.
 */

export const PUBLICITY_RULE = "publicidade-v1";

/**
 * Where a text is shown: a post's caption, a slide of a piece, a public form, a broadcast to authorized people, a page
 * of the firm's own site.
 */
export const PUBLICITY_KINDS = ["caption", "slide", "form", "broadcast", "page"] as const;
export type PublicityKind = (typeof PUBLICITY_KINDS)[number];

export const PUBLICITY_CODES = [
  "price",
  "persuasive",
  "specialty",
  "incitement",
  "hiring",
  "results",
  "personal",
  "promise",
  "call",
  "source",
] as const;
export type PublicityCode = (typeof PUBLICITY_CODES)[number];

/** The article each code reads, as the screen cites it. */
export const PUBLICITY_ARTICLES: Record<PublicityCode, string> = {
  price: "art. 3º, I",
  persuasive: "art. 3º, IV",
  specialty: "art. 3º, III",
  incitement: "art. 3º, § 1º",
  hiring: "art. 3º, § 1º",
  results: "art. 4º, § 2º, e art. 5º, § 3º",
  personal: "art. 5º, § 3º, e LGPD",
  promise: "art. 6º",
  call: "até o parecer",
  source: "art. 3º, II",
};

/**
 * The lines of the check as a lawyer reads them, in order: each passes when none of its codes was found. The screen
 * words each line by its key.
 */
export const PUBLICITY_LINES: readonly { key: string; codes: readonly PublicityCode[]; article: string }[] = [
  { key: "valores", codes: ["price"], article: "art. 3º, I" },
  { key: "persuasao", codes: ["persuasive", "specialty"], article: "art. 3º, III e IV" },
  { key: "chamado", codes: ["incitement", "hiring"], article: "art. 3º, § 1º" },
  { key: "resultados", codes: ["results", "personal"], article: "art. 4º, § 2º, e art. 5º, § 3º" },
  { key: "promessa", codes: ["promise"], article: "art. 6º" },
  { key: "fontes", codes: ["source"], article: "art. 3º, II" },
  { key: "chamada", codes: ["call"], article: "até o parecer" },
];

export interface PublicityFinding {
  code: PublicityCode;
  article: string;
  /** The words found, as the text writes them. */
  excerpt: string;
}

export interface PublicityCheck {
  version: string;
  /** Empty: the rule found nothing. */
  findings: PublicityFinding[];
}

interface Pattern {
  code: PublicityCode;
  re: RegExp;
  /** The kinds it reads; all when absent. */
  kinds?: readonly PublicityKind[];
}

/**
 * A pattern over the folded text (lowercase, no accents), as whole words: nothing of a letter or a digit may touch
 * either end. Written with character classes, so a pattern needs no escape.
 */
function words(source: string): RegExp {
  return new RegExp(`(?<![a-z0-9])(?:${source})(?![a-z0-9])`, "g");
}

/**
 * Each pattern is narrow on purpose: a word the law uses itself (the "justiça gratuita" a post explains, the right
 * a statute "garante", what a right allows said in the infinitive) informs, and is not the firm's offer.
 */
const PATTERNS: readonly Pattern[] = [
  // art. 3º, I: fees, payment, gratuity, discounts.
  { code: "price", re: words("honorarios?") },
  {
    code: "price",
    re: words("(consulta|atendimento|analise|avaliacao|orcamento)s? (gratis|gratuit[ao]s?|sem custo|de graca)"),
  },
  { code: "price", re: words("gratis|de graca|sem custo( nenhum| algum)?|sem cobranca") },
  { code: "price", re: words("descontos?|promoc(ao|oes)|precos? (baixos?|justos?|acessive(l|is)|especia(l|is))") },
  { code: "price", re: words("parcelamos|parcelamento|parcelas sem juros|em ate [0-9]+ ?x") },
  { code: "price", re: words("(forma|formas|condic(ao|oes)) de pagamento|pagamento facilitado") },
  { code: "price", re: words("so (paga|cobra|cobramos|cobrar|pagar)[^.]{0,30}(ganhar|ganho|receber|final|exito)") },
  { code: "price", re: words("cobramos|nossos valores") },
  // art. 3º, IV: persuasive, self-aggrandizing, comparing.
  {
    code: "persuasive",
    re: words(
      "(o|a|os|as) melhor(es)? (forma|formas|caminho|caminhos|escritorio|escritorios|advogad[ao]s?|equipe|opcao|escolha|solucao|maneira|jeito|defesa)",
    ),
  },
  { code: "persuasive", re: words("melhor(es)? (escritorio|escritorios|advogad[ao]s?|equipe)") },
  {
    code: "persuasive",
    re: words("numero 1|n[º°][.]? ?1|lider(es)? (em|de mercado|no mercado|nacional)|referencia (em|nacional)"),
  },
  {
    code: "persuasive",
    re: words("imbative(l|is)|incomparave(l|is)|sem igual|insuperave(l|is)|renomad[ao]s?|excelencia|infalive(l|is)"),
  },
  { code: "persuasive", re: words("(mais|maior|melhor) (do|que) (outros|os outros|qualquer)|ao contrario de outros") },
  { code: "persuasive", re: words("mais experientes?|maior escritorio|o mais (rapido|completo|preparado|experiente)") },
  { code: "persuasive", re: words("ultimas vagas|garanta (ja|agora|o seu|a sua|seu|sua)") },
  { code: "persuasive", re: words("(mais de|ha) [0-9]+ anos de (experiencia|atuacao|mercado)|milhares de clientes") },
  // art. 3º, III: a specialty the firm claims (a physician's specialty in a post on medical evidence is not the firm's).
  {
    code: "specialty",
    re: words(
      "(somos|sou|advogad[ao]s?|escritorio|equipe) ([a-z]+ )?(especialistas?|especializad[ao]s?)|(especialistas?|especializad[ao]s?) em direito",
    ),
  },
  // art. 3º, § 1º: incitement to a lawsuit, in the imperative.
  { code: "incitement", re: words("(entre|ingresse) (com (uma |a )?(acao|processo)|na justica)|processe") },
  { code: "incitement", re: words("processar (a empresa|o patrao|o empregador|o banco|a companhia|o inss)") },
  {
    code: "incitement",
    re: words("acione (a justica|o judiciario|a empresa|o inss|o banco|a companhia)|va (a|para a) justica"),
  },
  { code: "incitement", re: words("nao deixe (barato|de processar|de entrar)|busque (ja|agora) (os )?seus direitos") },
  { code: "incitement", re: words("cobre na justica|nao aceite (isso|calad[ao])") },
  // art. 3º, § 1º: incitement to hiring.
  {
    code: "hiring",
    re: words("contrate|contrate-nos|contratar (um|uma|o|nosso|nossa) (advogad[ao]|escritorio|equipe)"),
  },
  {
    code: "hiring",
    re: words("(agende|marque) (ja |agora )?(uma |sua |a sua |seu |o seu )?(consulta|reuniao|conversa)"),
  },
  {
    code: "hiring",
    re: words(
      "(fale|converse) com (um|uma|o|a|nosso|nossa|nossos|nossas) (advogad[ao]s?|especialistas?|equipe|escritorio)",
    ),
  },
  {
    code: "hiring",
    re: words(
      "(nos|nossa equipe|nosso escritorio) (resolve|resolvemos|cuida|cuidamos|defende|defendemos)|conte com (a gente|nos|nossa equipe)",
    ),
  },
  // art. 4º, § 2º, and art. 5º, § 3º: the firm's results, decisions, clients, cases.
  { code: "results", re: words("ganhamos|vencemos|conseguimos|obtivemos|recuperamos|revertemos|garantimos para") },
  {
    code: "results",
    re: words(
      "noss[oa]s? clientes?|clientes? (noss[oa]s?|do escritorio)|um caso (nosso|do escritorio|que atendemos)|caso real",
    ),
  },
  { code: "results", re: words("mais uma vitoria") },
  { code: "results", re: words("[0-9]{7}-[0-9]{2}[.][0-9]{4}[.][0-9][.][0-9]{2}[.][0-9]{4}") },
  // Personal data never goes into content.
  { code: "personal", re: words("[0-9]{3}[.][0-9]{3}[.][0-9]{3}-[0-9]{2}|[0-9]{11}") },
  // art. 6º: a promise of a result.
  {
    code: "promise",
    re: words("garantimos|(resultado|ganho|sucesso|vitoria|indenizacao|aprovacao|exito) garantid[ao]"),
  },
  { code: "promise", re: words("garantia de (ganho|resultado|sucesso|vitoria|indenizacao|aprovacao|exito)") },
  {
    code: "promise",
    re: words("100 ?% (garantido|de sucesso|de exito|de aprovacao|certo)|(sucesso|exito|aprovacao) de 100 ?%"),
  },
  { code: "promise", re: words("risco zero|sem risco nenhum|causa ganha|ganho certo|resultado certo|sucesso certo") },
  {
    code: "promise",
    re: words("(com certeza|certamente) (voce )?(vai|ira) (ganhar|receber|conseguir)|voce (vai|ira) ganhar"),
  },
  // Until the legal opinion: a social post's call is informative, never a way to reach the firm.
  {
    code: "call",
    re: words(
      "(chame|chama|me chama|nos chame|fale|escreva|mande|envie) (a gente |pra gente |para nos |uma mensagem )?(no|pelo|por|na) (whats ?app|zap|direct|dm|inbox)",
    ),
    kinds: ["caption", "slide"],
  },
  {
    code: "call",
    re: words(
      "link (na|da) bio|clique no link|acesse o link|entre em contato|fale conosco|fale com a gente|comente (eu quero|quero|sim)",
    ),
    kinds: ["caption", "slide"],
  },
  {
    code: "call",
    re: words(
      "(mande|envie) (uma )?mensagem (pra gente|para nos|para o escritorio)|ligue (pra gente|para nos|para o escritorio|agora)|nosso (whats ?app|telefone|contato)",
    ),
    kinds: ["caption", "slide"],
  },
  { code: "call", re: words("[(]?[0-9]{2}[)]? ?9?[0-9]{4}-[0-9]{4}"), kinds: ["caption", "slide"] },
];

/** What the law itself names: never the firm's offer. */
const LAW_TERMS = words(
  "justica gratuita|gratuidade (da|de) justica|assistencia judiciaria gratuita|defensoria publica",
);

interface Folded {
  text: string;
  /** The index in the original text of each character of the folded one. */
  at: number[];
}

const SPACE = /\s/;
const MARKS = /\p{M}/gu;

/** Lowercase, no accents, any run of whitespace as one space; each character remembers where it came from. */
export function foldText(original: string): Folded {
  let text = "";
  const at: number[] = [];
  let lastSpace = false;
  for (let i = 0; i < original.length; i += 1) {
    const char = original[i] ?? "";
    if (SPACE.test(char)) {
      if (lastSpace) continue;
      text += " ";
      at.push(i);
      lastSpace = true;
      continue;
    }
    lastSpace = false;
    const folded = char.normalize("NFD").replace(MARKS, "").toLowerCase();
    for (const piece of folded) {
      text += piece;
      at.push(i);
    }
  }
  return { text, at };
}

function excerptOf(original: string, folded: Folded, start: number, end: number): string {
  const from = folded.at[start] ?? 0;
  const to = (folded.at[end - 1] ?? from) + 1;
  return original.slice(from, to).trim();
}

/**
 * What the rule finds in one text. `kind` says where it is shown: the call rule reads a post's caption and slides
 * only, since a form, a broadcast or the firm's own site is where a person reaches the firm by their own choice.
 */
export function checkPublicity(text: string, options: { kind: PublicityKind }): PublicityCheck {
  const findings: PublicityFinding[] = [];
  const original = text ?? "";
  const folded = foldText(original);
  // The law's own words are blanked (same length) so no pattern reads them.
  const readable = folded.text.replace(LAW_TERMS, (match) => " ".repeat(match.length));
  for (const pattern of PATTERNS) {
    if (pattern.kinds && !pattern.kinds.includes(options.kind)) continue;
    pattern.re.lastIndex = 0;
    for (const match of readable.matchAll(pattern.re)) {
      const start = match.index ?? 0;
      const excerpt = excerptOf(original, folded, start, start + match[0].length);
      if (!excerpt) continue;
      const lower = excerpt.toLowerCase();
      // The same words, or wider words of the same code already found ("o melhor escritório" holds "melhor escritório").
      if (findings.some((f) => f.code === pattern.code && f.excerpt.toLowerCase().includes(lower))) continue;
      findings.push({ code: pattern.code, article: PUBLICITY_ARTICLES[pattern.code], excerpt });
    }
  }
  return { version: PUBLICITY_RULE, findings };
}

/** A slide as OneJur writes it (the shape the Artes draw). */
export interface PublicitySlide {
  role?: string | null;
  label?: string | null;
  title?: string | null;
  lines?: readonly (string | null | undefined)[] | null;
  cards?: readonly ({ title?: string | null; text?: string | null } | null | undefined)[] | null;
  figure?: { value?: string | null; caption?: string | null; source?: string | null } | null;
}

/** A piece's texts: its hook (the first line of the caption and the first slide), its caption and its slides. */
export interface PublicityPiece {
  hook?: string | null;
  caption?: string | null;
  slides?: readonly PublicitySlide[] | null;
}

export interface PieceFinding extends PublicityFinding {
  /** Where it was found: "gancho", "legenda" or "slide N" (counted from 1). */
  where: string;
}

export interface PieceCheck {
  version: string;
  findings: PieceFinding[];
}

/** Every word a slide shows, in its reading order. */
export function slideText(slide: PublicitySlide): string {
  const parts: string[] = [];
  for (const value of [slide.label, slide.title, ...(slide.lines ?? [])]) if (value) parts.push(value);
  for (const card of slide.cards ?? []) {
    if (card?.title) parts.push(card.title);
    if (card?.text) parts.push(card.text);
  }
  if (slide.figure?.value) parts.push(slide.figure.value);
  if (slide.figure?.caption) parts.push(slide.figure.caption);
  return parts.join("\n");
}

/**
 * The check of a whole piece: each text by the rule above, and a figure on a slide (a number, a deadline, a share)
 * with no source, which may mislead (art. 3º, II).
 */
export function checkPiece(piece: PublicityPiece): PieceCheck {
  const findings: PieceFinding[] = [];
  const add = (where: string, check: PublicityCheck) => {
    for (const finding of check.findings) findings.push({ ...finding, where });
  };
  if (piece.hook) add("gancho", checkPublicity(piece.hook, { kind: "slide" }));
  if (piece.caption) add("legenda", checkPublicity(piece.caption, { kind: "caption" }));
  (piece.slides ?? []).forEach((slide, index) => {
    const where = `slide ${index + 1}`;
    add(where, checkPublicity(slideText(slide), { kind: "slide" }));
    const figure = slide.figure;
    if (figure?.value && figure.value.trim() && !(figure.source ?? "").trim()) {
      findings.push({ code: "source", article: PUBLICITY_ARTICLES.source, excerpt: figure.value.trim(), where });
    }
  });
  return { version: PUBLICITY_RULE, findings };
}

/** Each line of the check with what was found under it, in the order a lawyer reads them. */
export function publicityLines(findings: readonly PublicityFinding[]): {
  key: string;
  article: string;
  findings: PublicityFinding[];
}[] {
  return PUBLICITY_LINES.map((line) => ({
    key: line.key,
    article: line.article,
    findings: findings.filter((finding) => line.codes.includes(finding.code)),
  }));
}
