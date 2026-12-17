/**
 * The rule of the Conteúdo (docs/PLANO.md F12; parity MK-039 to MK-047), carried from the old lib/marketing/content.ts
 * and migration 0383: the firm's posts, from the questions that reach its attendance to a lawyer's approval. What is
 * decided here, the database only stores with the rule's version (rule 1):
 * - the days of the week a firm that publishes n pieces a week publishes on, and how its next two weeks are filled
 *   with the ideas most asked, each with its network (Instagram and LinkedIn by turns when the firm has both);
 * - the day OneJur takes a written piece to its art, five days before its own;
 * - the AI's answers (the subjects asked, the pauta, the reading under the OAB's rule) kept within the copy rules and
 *   the shape the Artes draw, and the OAB's rule over a pauta (`./publicity`);
 * - whether a link is a post of the piece's network, as the database checks it too.
 * Pure: the caller hands in what the database answered and the day it is in Brasília.
 */
import { checkPiece, type PieceFinding, PUBLICITY_RULE, type PublicitySlide } from "./publicity.ts";

export const CONTENT_RULE = "conteudo-v1";

export const CONTENT_TOPICS_TASK = "conteudo.temas";
export const CONTENT_PAUTA_TASK = "conteudo.pauta";
export const CONTENT_READING_TASK = "conteudo.leitura_oab";

export const CONTENT_COLUMNS = ["ideia", "em_fila", "produzindo", "em_validacao", "aguardando", "publicado"] as const;
export type ContentStatus = (typeof CONTENT_COLUMNS)[number];

export const CONTENT_NETWORKS = ["instagram", "linkedin"] as const;
export type ContentNetwork = (typeof CONTENT_NETWORKS)[number];
export const CONTENT_FORMATS = ["post", "carrossel", "story"] as const;
export type ContentFormat = (typeof CONTENT_FORMATS)[number];

export interface ContentSlide {
  role: "gancho" | "ponto" | "chamada";
  label: string;
  title: string;
  lines: string[];
  cards: { title: string; text: string }[];
  figure: { value: string; caption: string; source: string } | null;
}

// ---------- The week ----------

/** The weekdays (ISO, Monday 1) a firm that publishes n pieces a week publishes on: a fixed pattern. */
export function contentWeekDays(perWeek: number): number[] {
  const n = Math.min(Math.max(Math.round(Number.isFinite(perWeek) ? perWeek : 3), 1), 7);
  return (
    {
      1: [2],
      2: [2, 4],
      3: [1, 3, 5],
      4: [1, 2, 4, 5],
      5: [1, 2, 3, 4, 5],
      6: [1, 2, 3, 4, 5, 6],
      7: [1, 2, 3, 4, 5, 6, 7],
    } as Record<number, number[]>
  )[n]!;
}

const dayAt = (day: string, plus: number): string => {
  const at = new Date(`${day}T12:00:00Z`);
  at.setUTCDate(at.getUTCDate() + plus);
  return at.toISOString().slice(0, 10);
};

/** The ISO weekday of a day (Monday 1). */
const isoDay = (day: string): number => {
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
  return weekday === 0 ? 7 : weekday;
};

/** The day OneJur takes a written piece to its art: five days before its own. */
export const artDayOf = (plannedOn: string): string => dayAt(plannedOn, -5);

/** The first and the last day ahead that the plan fills: from two days on, so a piece has time to be written. */
export const PLAN_FROM = 2;
export const PLAN_TO = 14;

export interface PlanIdea {
  id: string;
}

export interface PlannedSlot {
  id: string;
  day: string;
  network: ContentNetwork;
}

/**
 * The firm's next two weeks: each free day of its pattern, from two days on, takes the next idea (the caller gives them
 * most asked first), until there is none. With both networks, the second, fourth and sixth days of the pattern go to
 * LinkedIn and the others to Instagram; with one, every day is that one's. A day already holding a piece stays as it is.
 */
export function planWeek({
  today,
  perWeek,
  networks,
  taken,
  ideas,
}: {
  today: string;
  perWeek: number;
  networks: readonly ContentNetwork[];
  taken: readonly string[];
  ideas: readonly PlanIdea[];
}): PlannedSlot[] {
  const days = contentWeekDays(perWeek);
  const nets = CONTENT_NETWORKS.filter((network) => networks.includes(network));
  if (nets.length === 0) return [];
  const busy = new Set(taken);
  const slots: PlannedSlot[] = [];
  let next = 0;
  for (let plus = PLAN_FROM; plus <= PLAN_TO && next < ideas.length; plus += 1) {
    const day = dayAt(today, plus);
    const position = days.indexOf(isoDay(day));
    if (position < 0 || busy.has(day)) continue;
    const network: ContentNetwork = nets.length === 2 && (position + 1) % 2 === 0 ? "linkedin" : nets[0]!;
    slots.push({ id: ideas[next]!.id, day, network });
    next += 1;
  }
  return slots;
}

// ---------- A piece a person asks for (MK-082) ----------

/** How far ahead a piece asked for may go: from tomorrow to 60 days, as the database checks it. */
export const REQUEST_FROM = 1;
export const REQUEST_TO = 60;
/** The words asked, as the database keeps them: on one line, 10 to 1000 characters. */
export const REQUEST_MIN = 10;
export const REQUEST_MAX = 1000;

/** The words asked on one line, as the database keeps them. */
export const requestLine = (typed: string): string => typed.replace(/[\s\p{Cc}]+/gu, " ").trim();

/**
 * The day OneJur proposes for a piece a person asks for: the first free day from two days on, so it has time to be
 * written, drawn and approved, Monday to Friday (any day when the firm publishes six or seven a week), within the
 * 60 days a request may go; null when every one is taken. The person may choose another free day.
 */
export function requestDay(today: string, taken: readonly string[], perWeek: number): string | null {
  const busy = new Set(taken);
  const weekend = contentWeekDays(perWeek).some((weekday) => weekday > 5);
  for (let plus = PLAN_FROM; plus <= REQUEST_TO; plus += 1) {
    const day = dayAt(today, plus);
    if (busy.has(day) || (!weekend && isoDay(day) > 5)) continue;
    return day;
  }
  return null;
}

/** The first and the last day a piece asked for may take: tomorrow and 60 days ahead. */
export const requestBounds = (today: string): { first: string; last: string } => ({
  first: dayAt(today, REQUEST_FROM),
  last: dayAt(today, REQUEST_TO),
});

/** Whether a day may hold a piece asked for: from tomorrow to 60 days, and free. */
export function requestDayFits(day: string, today: string, taken: readonly string[]): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(day)) return false;
  const { first, last } = requestBounds(today);
  return day >= first && day <= last && !taken.includes(day);
}

/**
 * The title of a piece asked for, on the board and its panel: the first sentence of the words asked, cut after the last
 * whole word within 140 characters, with no closing comma, colon or semicolon.
 */
export function requestTitle(request: string): string {
  const line = requestLine(request);
  const first = /^(.+?[.?!])(\s|$)/u.exec(line)?.[1] ?? line;
  const sentence = first.length >= 3 ? first : line;
  const cut = sentence.length <= 140 ? sentence : sentence.slice(0, 141).replace(/\s+\S*$/u, "");
  return cut.replace(/[\s,;:]+$/u, "").slice(0, 140);
}

/** The art's ratio of a piece: a story 9:16, LinkedIn 1:1, else 4:5 (the database keeps the same). */
export function ratioOf(format: ContentFormat, network: ContentNetwork | null): "4:5" | "1:1" | "9:16" {
  if (format === "story") return "9:16";
  return network === "linkedin" ? "1:1" : "4:5";
}

/** Whether a link is a post of the network the piece goes to, as the database checks it. */
export function linkFitsNetwork(link: string, network: ContentNetwork | null): boolean {
  const trimmed = link.trim();
  const match = /^https:\/\/([^/?#:\s]+)/i.exec(trimmed);
  if (!match || /\s/.test(trimmed) || trimmed.length > 500) return false;
  const host = match[1]!.toLowerCase();
  if (network === "instagram") return host === "instagram.com" || host === "www.instagram.com";
  if (network === "linkedin") return host === "linkedin.com" || host === "www.linkedin.com";
  return false;
}

// ---------- The AI's answers ----------

/**
 * A text kept within the rules for everybody (CLAUDE.md, rule 18): a dash becomes a comma, an exclamation mark a full
 * stop, an emoji nothing; one line, single spaces.
 */
export function keepRules(value: string): string {
  return value
    .replace(/\s*[–—]\s*/gu, ", ")
    .replace(/!+/gu, ".")
    .replace(/\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|\u{FE0F}|\u{200D}|\u{20E3}/gu, "")
    .replace(/\s+([,.;:?])/gu, "$1")
    .replace(/\s+/gu, " ")
    .trim();
}

const text = (value: unknown): string => (typeof value === "string" ? value : "");
const records = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value)
    ? value.filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null)
    : [];
const count = (value: unknown): number => {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : 0;
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
};
const oneOf = <T extends string>(value: unknown, allowed: readonly T[]): T | null =>
  allowed.includes(value as T) ? (value as T) : null;
const cut = (value: unknown, most: number): string => keepRules(text(value)).slice(0, most).trim();

/** A slide as the database keeps it, every field in its place; null for one that is none. */
export function slideOf(raw: unknown): ContentSlide | null {
  if (typeof raw !== "object" || raw === null) return null;
  const row = raw as Record<string, unknown>;
  const role = oneOf(row.role, ["gancho", "ponto", "chamada"] as const);
  if (!role) return null;
  const figure = typeof row.figure === "object" && row.figure !== null ? (row.figure as Record<string, unknown>) : null;
  return {
    role,
    label: text(row.label),
    title: text(row.title),
    lines: Array.isArray(row.lines) ? row.lines.map(text).filter(Boolean) : [],
    cards: records(row.cards).map((card) => ({ title: text(card.title), text: text(card.text) })),
    figure:
      figure && text(figure.value)
        ? { value: text(figure.value), caption: text(figure.caption), source: text(figure.source) }
        : null,
  };
}

export interface ContentTheme {
  titulo: string;
  chave: string;
  perguntas: number;
  exemplos: string[];
  de: "atendimento" | "roteiro";
  ideia: string | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

/** A subject's key: its words without accents, lower case, joined by hyphens. */
export function topicKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-+|-+$/gu, "")
    .slice(0, 80)
    .replace(/-+$/u, "");
}

/**
 * The subjects the AI found, kept within the copy rules: at most fifteen, and at most three of the script that nobody
 * asked; a question summed up keeps no run of digits (a phone, a CPF, a lawsuit) nor an address. Null for an answer
 * that is none.
 */
export function themesOf(raw: unknown): ContentTheme[] | null {
  if (typeof raw !== "object" || raw === null || !Array.isArray((raw as { temas?: unknown }).temas)) return null;
  let fromScript = 0;
  const themes: ContentTheme[] = [];
  const seen = new Set<string>();
  for (const theme of records((raw as { temas: unknown[] }).temas)) {
    const titulo = cut(theme.titulo, 140);
    const chave = topicKey(text(theme.chave));
    if (titulo.length < 3 || chave.length < 2 || seen.has(chave)) continue;
    const de = theme.de === "roteiro" ? "roteiro" : "atendimento";
    const perguntas = count(theme.perguntas);
    if (de === "roteiro" && perguntas === 0) {
      if (fromScript >= 3) continue;
      fromScript += 1;
    }
    seen.add(chave);
    themes.push({
      titulo,
      chave,
      perguntas,
      exemplos: (Array.isArray(theme.exemplos) ? theme.exemplos : [])
        .map((example) =>
          keepRules(
            text(example)
              .replace(/[0-9][0-9 ./-]{5,}[0-9]/gu, "")
              .replace(/\S+@\S+/gu, ""),
          ).slice(0, 200),
        )
        .filter((example) => example.length >= 8)
        .slice(0, 3),
      de,
      ideia: typeof theme.ideia === "string" && UUID.test(theme.ideia) ? theme.ideia.toLowerCase() : null,
    });
    if (themes.length >= 15) break;
  }
  return themes;
}

export interface ContentPauta {
  formato: ContentFormat;
  gancho: string;
  tipo_gancho: string;
  legenda: string;
  slides: ContentSlide[];
  trocas: { de: string; para: string }[];
}

/**
 * Keeps the line breaks of a caption, which `keepRules` folds into one: each paragraph kept within the rules apart.
 */
export function captionOf(raw: string): string {
  return raw
    .replace(/\r/gu, "")
    .split(/\n+/u)
    .map((paragraph) => keepRules(paragraph))
    .filter(Boolean)
    .join("\n")
    .slice(0, 2200)
    .trim();
}

/**
 * A pauta the AI wrote, kept within the copy rules and the limits the Artes draw in (a title of 80 characters, three
 * lines, three cards, ten slides); null for one that is none (no hook, no caption, no slide, a story on LinkedIn). A
 * post and a story are one slide: one of more slides is a carousel. A piece a person asked for in a format (`wanted`,
 * MK-082) takes only a pauta in that format: another is none, and OneJur asks again.
 */
export function pautaOf(
  raw: unknown,
  network: ContentNetwork | null,
  wanted: ContentFormat | null = null,
): ContentPauta | null {
  if (typeof raw !== "object" || raw === null) return null;
  const row = raw as Record<string, unknown>;
  const asked = oneOf(row.formato, CONTENT_FORMATS);
  if (!asked || (network === "linkedin" && asked === "story")) return null;
  const slides = records(row.slides)
    .slice(0, 10)
    .map((slide): ContentSlide | null => {
      const role = oneOf(slide.role, ["gancho", "ponto", "chamada"] as const);
      if (!role) return null;
      const figure =
        typeof slide.figure === "object" && slide.figure !== null ? (slide.figure as Record<string, unknown>) : null;
      const value = figure ? cut(figure.value, 24) : "";
      return {
        role,
        label: cut(slide.label, role === "chamada" ? 16 : 40),
        title: cut(slide.title, 80),
        lines: (Array.isArray(slide.lines) ? slide.lines : [])
          .map((line) => cut(line, 120))
          .filter(Boolean)
          .slice(0, 3),
        cards: records(slide.cards)
          .map((card) => ({ title: cut(card.title, 40), text: cut(card.text, 120) }))
          .filter((card) => card.title || card.text)
          .slice(0, 3),
        figure: value ? { value, caption: cut(figure?.caption, 80), source: cut(figure?.source, 120) } : null,
      };
    })
    .filter((slide): slide is ContentSlide => slide !== null && Boolean(slide.title));
  const gancho = cut(row.gancho, 220);
  const legenda = captionOf(text(row.legenda));
  if (gancho.length < 3 || legenda.length < 10 || slides.length === 0) return null;
  const formato: ContentFormat = slides.length > 1 ? "carrossel" : asked;
  if (wanted && formato !== wanted) return null;
  return {
    formato,
    gancho,
    tipo_gancho: cut(row.tipo_gancho, 40),
    legenda,
    slides,
    trocas: records(row.trocas)
      .map((swap) => ({ de: cut(swap.de, 200), para: cut(swap.para, 200) }))
      .filter((swap) => swap.de)
      .slice(0, 20),
  };
}

/** What the AI pointed to in its reading under the OAB's rule; null for an answer that is none. */
export function readingPointsOf(raw: unknown): { trecho: string; motivo: string }[] | null {
  if (typeof raw !== "object" || raw === null || !Array.isArray((raw as { pontos?: unknown }).pontos)) return null;
  return records((raw as { pontos: unknown[] }).pontos)
    .map((point) => ({ trecho: cut(point.trecho, 200), motivo: cut(point.motivo, 300) }))
    .filter((point) => point.trecho && point.motivo)
    .slice(0, 10);
}

/** The OAB's rule over a pauta: its hook, its caption and every slide. */
export function checkPauta(pauta: Pick<ContentPauta, "gancho" | "legenda" | "slides">): PieceFinding[] {
  return checkPiece({ hook: pauta.gancho, caption: pauta.legenda, slides: pauta.slides as PublicitySlide[] }).findings;
}

/** What the database records of a pauta written and checked (worker.content_written). */
export function recordedPauta(
  pauta: ContentPauta,
  swapped: readonly { de: string; para: string }[],
  points: readonly { trecho: string; motivo: string }[] | null,
): Record<string, unknown> {
  return {
    formato: pauta.formato,
    gancho: pauta.gancho,
    tipo_gancho: pauta.tipo_gancho || null,
    legenda: pauta.legenda,
    slides: pauta.slides,
    check: {
      version: PUBLICITY_RULE,
      findings: checkPauta(pauta),
      swapped: swapped.slice(0, 20),
      ai: points === null ? null : { pontos: points },
    },
  };
}
