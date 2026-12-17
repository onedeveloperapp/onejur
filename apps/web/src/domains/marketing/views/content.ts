// The screen's rules of the Conteúdo (docs/PLANO.md F12; parity MK-045 to MK-047, MK-053): what the page's address
// holds, where a piece stands in one line with whose turn it is (its art too), what waits for a person ("Só você decide", the same pieces
// the bell's lines count), what OneJur did this week in lines, and the days as a person reads them, in Brasília. Pure:
// the page and its islands say the words from the catalog by the keys these return.
import {
  artDayOf,
  CONTENT_COLUMNS,
  type ContentFormat,
  type ContentNetwork,
  type ContentSlide,
  type ContentStatus,
  REQUEST_MAX,
  REQUEST_MIN,
  requestBounds,
  requestDay,
  requestDayFits,
  requestLine,
  requestTitle,
} from "@onejur/rules/conteudo";
import { artOf, isArtTheme, type ArtBrandRead, type ArtRead } from "./art.ts";
import type { ContentTurn } from "./content-turn.ts";

export {
  CONTENT_COLUMNS,
  type ContentStatus,
  type ContentTurn,
  requestBounds,
  requestDay,
  requestDayFits,
  requestLine,
  requestTitle,
};

/** The catalog, as the page or an island says it. */
type Say = (key: string, values?: Record<string, string | number>) => string;

/** A finding of the OAB's rule, as the database keeps it (check_result.findings). */
export interface ContentFinding {
  code: string;
  article: string;
  excerpt: string;
  where: string;
}

/** The check of a piece's texts: the rule's findings, what OneJur swapped and what the AI pointed. */
export interface ContentCheck {
  version: string;
  findings: ContentFinding[];
  swapped: { de: string; para: string }[];
  ai: { pontos: { trecho: string; motivo: string }[] } | null;
}

/** One piece of the board (api.content_board's pieces). */
export interface ContentPieceRead {
  id: string;
  status: ContentStatus;
  origin: "atendimento" | "roteiro" | "pessoa";
  title: string;
  area_id: string | null;
  area_name: string | null;
  asked: number;
  asked_from: string | null;
  asked_to: string | null;
  examples: string[] | null;
  network: ContentNetwork | null;
  format: ContentFormat | null;
  ratio: string | null;
  planned_on: string | null;
  hook: string | null;
  hook_type: string | null;
  caption: string | null;
  slides: ContentSlide[] | null;
  written_at: string | null;
  work: "write" | "rewrite" | "shorten" | null;
  work_failed: boolean;
  change_note: string | null;
  check: ContentCheck | null;
  art_state: "pedida" | "pronta" | "nao_coube" | "falhou" | "sem_arte" | null;
  /** The rounds OneJur shortened the texts for the art since the last change a person asked. */
  art_rounds: number;
  /** The art's latest version not replaced, with its files; null before any was asked. */
  art: ArtRead | null;
  approved_art_version: number | null;
  approved_by_name: string | null;
  approved_oab: string | null;
  approved_at: string | null;
  published_link: string | null;
  published_at: string | null;
  /** A piece a person of the firm asked for (MK-082): their words, the format they chose, who asked and when. */
  request: string | null;
  format_asked: ContentFormat | null;
  requested_by_name: string | null;
  requested_at: string | null;
  hash: string;
  updated_at: string;
}

export interface ContentSettingsRead {
  since: string | null;
  off_at: string | null;
  instagram: string | null;
  linkedin: string | null;
  youtube: string | null;
  per_week: number;
  approvers: "any_lawyer" | "listed";
  approver_ids: string[] | null;
  area_ids: string[] | null;
}

export interface ContentDid {
  conversations: number;
  areas: number;
  topics: number;
  written: number;
  shortened: number;
  drawn: number;
  checked: number;
  swapped: number;
}

/** The board of the Conteúdo (api.content_board). */
export interface ContentBoardRead {
  settings: ContentSettingsRead | null;
  may: { settings: boolean; approve: boolean; act: boolean };
  area: string | null;
  areas: { id: string; name: string; own: boolean }[];
  /** The areas a piece asked for may be of: the ones the Conteúdo reads (MK-082). */
  request_areas: { id: string; name: string; own: boolean }[];
  /** The days from today on that hold a piece, in any area: a piece asked for takes another. */
  taken: string[];
  lawyers: { user_id: string; name: string; oab: string | null }[];
  pieces: ContentPieceRead[];
  did: ContentDid;
  /** The firm's brand as the Artes draw it, and whether this person chooses the theme. */
  brand: ArtBrandRead;
  reading: { state: "due" | "done" | "empty" | "failed"; period_to: string; area_name: string } | null;
}

/** What the Conteúdo page's address holds: the area, a piece's panel, the settings' panel, the panel of a request. */
export interface ContentAddress {
  area: string | null;
  piece: string | null;
  settings: boolean;
  request: boolean;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const one = (value: string | string[] | undefined): string | null =>
  typeof value === "string" ? value : Array.isArray(value) ? (value[0] ?? null) : null;

/** The address read from the page's search, anything malformed left out. */
export function contentAddressOf(params: Readonly<Record<string, string | string[] | undefined>>): ContentAddress {
  const area = one(params.area);
  const piece = one(params.peca);
  return {
    area: area && UUID.test(area) ? area : null,
    piece: piece && UUID.test(piece) ? piece : null,
    settings: one(params.ajustes) === "1",
    request: one(params.pedir) === "1",
  };
}

/** The page's address with a change: the same area unless said, a panel only when asked. */
export function contentHref(address: ContentAddress, change: Partial<ContentAddress> = {}): string {
  const next = { ...address, ...change };
  const params = new URLSearchParams();
  if (next.area) params.set("area", next.area);
  if (next.piece) params.set("peca", next.piece);
  else if (next.settings) params.set("ajustes", "1");
  else if (next.request) params.set("pedir", "1");
  const query = params.toString();
  return query ? `/marketing/conteudo?${query}` : "/marketing/conteudo";
}

/** Today in Brasília, yyyy-mm-dd, as the database counts the days. */
export const brasiliaDay = (now: Date): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(now);

/** Where a piece stands, in words of the catalog, and whose turn it is: a person of the firm's, OneJur's, or done. */
export interface Standing {
  key: string;
  values: Record<string, string | number>;
  turn: ContentTurn;
}

/** How many the OAB's rule still finds in a piece's texts. */
export const findingsOf = (piece: Pick<ContentPieceRead, "check">): number => piece.check?.findings.length ?? 0;

/**
 * Where a piece stands, in one line, with whose turn it is: the work OneJur owes on it first, then the lawyer's
 * approval (or what the rule still finds), then the publication. Days come as yyyy-mm-dd, said by the page.
 */
/** What says where a piece stands: the board's piece, or the Hoje's (api.content_week). */
export type StandingPiece = Pick<
  ContentPieceRead,
  | "status"
  | "work"
  | "work_failed"
  | "written_at"
  | "planned_on"
  | "check"
  | "art_state"
  | "approved_by_name"
  | "published_at"
>;

export function pieceStanding(piece: StandingPiece, today: string): Standing {
  switch (piece.status) {
    case "ideia":
      return { key: "standing.idea", values: {}, turn: "onejur" };
    case "em_fila":
    case "produzindo": {
      if (piece.work === "rewrite") {
        return { key: piece.work_failed ? "standing.failed" : "standing.rewriting", values: {}, turn: "onejur" };
      }
      if (piece.work === "shorten") return { key: "standing.shortening", values: {}, turn: "onejur" };
      if (piece.work === "write" || !piece.written_at) {
        return { key: piece.work_failed ? "standing.failed" : "standing.writing", values: {}, turn: "onejur" };
      }
      if (piece.status === "produzindo") return { key: "standing.drawing", values: {}, turn: "onejur" };
      const day = piece.planned_on ? artDayOf(piece.planned_on) : today;
      return day <= today
        ? { key: "standing.to_art_today", values: {}, turn: "onejur" }
        : { key: "standing.to_art_on", values: { day }, turn: "onejur" };
    }
    case "em_validacao": {
      const found = findingsOf(piece);
      if (found > 0) return { key: "standing.findings", values: { found }, turn: "person" };
      // OneJur tried: a text that did not fit after its rounds is the lawyer's to shorten; an art it could not draw
      // leaves the texts to approve, the image the firm's.
      if (piece.art_state === "nao_coube") return { key: "standing.lawyer_over", values: {}, turn: "person" };
      if (piece.art_state === "falhou") return { key: "standing.lawyer_no_art", values: {}, turn: "person" };
      return { key: "standing.lawyer", values: {}, turn: "person" };
    }
    case "aguardando": {
      const day = piece.planned_on ?? today;
      // Who approved may have left the firm: the piece stays approved, said without a name.
      if (!piece.approved_by_name) {
        return {
          key: day <= today ? "standing.approved_today" : "standing.approved_on",
          values: { day },
          turn: "person",
        };
      }
      return {
        key: day <= today ? "standing.publish_today" : "standing.publish_on",
        values: { name: piece.approved_by_name, day },
        turn: "person",
      };
    }
    case "publicado":
      return { key: "standing.published", values: { day: (piece.published_at ?? "").slice(0, 10) }, turn: "done" };
  }
}

const byDay = (a: ContentPieceRead, b: ContentPieceRead) =>
  (a.planned_on ?? "9999").localeCompare(b.planned_on ?? "9999") || a.id.localeCompare(b.id);

/**
 * What waits for a person on the board, the first to go out first: the pieces a lawyer approves (the bell's
 * "mkt.peca_validacao") and the approved ones to publish (its "mkt.peca_publicar").
 */
export function contentWaits(pieces: readonly ContentPieceRead[]): {
  approve: ContentPieceRead[];
  publish: ContentPieceRead[];
} {
  return {
    approve: pieces.filter((piece) => piece.status === "em_validacao").sort(byDay),
    publish: pieces.filter((piece) => piece.status === "aguardando").sort(byDay),
  };
}

/** A piece of the Hoje's "Conteúdo da semana" (api.content_week). */
export type ContentWeekPiece = StandingPiece & Pick<ContentPieceRead, "id" | "title" | "network" | "format">;

/** The Hoje's week: whether the firm has its Conteúdo on and, when it has, the week's pieces of its own areas. */
export interface ContentWeekRead {
  on: boolean;
  from: string | null;
  to: string | null;
  pieces: ContentWeekPiece[];
}

export function contentWeekOf(raw: unknown): ContentWeekRead | null {
  if (!raw || typeof raw !== "object") return null;
  const read = raw as Partial<ContentWeekRead>;
  return {
    on: read.on === true,
    from: typeof read.from === "string" ? read.from : null,
    to: typeof read.to === "string" ? read.to : null,
    pieces: Array.isArray(read.pieces) ? read.pieces : [],
  };
}

/** The day of a piece on the Agenda and the Hoje: the day planned, or the day a published one went out (Brasília). */
export function pieceDay(piece: Pick<ContentPieceRead, "status" | "planned_on" | "published_at">): string | null {
  if (piece.status === "publicado" && piece.published_at) return brasiliaDay(new Date(piece.published_at));
  return piece.planned_on;
}

/**
 * The Hoje's lines in the order of their days, the next to go out marked (the first not published on today or after);
 * and how many fall in the week (those still waiting from before it are not counted, only shown).
 */
export function contentWeekLines(
  week: ContentWeekRead,
  today: string,
): { lines: { piece: ContentWeekPiece; day: string | null; next: boolean }[]; inWeek: number } {
  const dated = week.pieces
    .map((piece) => ({ piece, day: pieceDay(piece) }))
    .sort((a, b) => (a.day ?? "9999").localeCompare(b.day ?? "9999") || a.piece.id.localeCompare(b.piece.id));
  const next = dated.find(({ piece, day }) => piece.status !== "publicado" && day !== null && day >= today);
  const inWeek = dated.filter(
    ({ day }) => day !== null && (!week.from || day >= week.from) && (!week.to || day <= week.to),
  ).length;
  return { lines: dated.map((line) => ({ ...line, next: line === next })), inWeek };
}

/** The lines of "O que o OneJur fez esta semana", each with its counts; a line of zero is not said. */
export function contentDidLines(did: ContentDid): { key: string; values: Record<string, number> }[] {
  const lines: { key: string; values: Record<string, number> }[] = [];
  // A reading that ended this week is said even when it found nothing: "still reading" would be a state long gone.
  if (did.areas > 0 && did.conversations > 0) {
    lines.push({
      key: did.topics > 0 ? "did.read" : "did.read_nothing",
      values: { conversations: did.conversations, areas: did.areas, topics: did.topics },
    });
  } else if (did.areas > 0) {
    lines.push({ key: "did.read_empty", values: { areas: did.areas } });
  }
  if (did.written > 0) lines.push({ key: "did.written", values: { pautas: did.written } });
  if (did.shortened > 0) lines.push({ key: "did.shortened", values: { pautas: did.shortened } });
  if (did.drawn > 0) lines.push({ key: "did.drawn", values: { arts: did.drawn } });
  if (did.checked > 0) {
    lines.push({
      key: did.swapped > 0 ? "did.checked_swapped" : "did.checked",
      values: { texts: did.checked, swaps: did.swapped },
    });
  }
  return lines;
}

/** The catalog's keys of a counted noun, by the name of the value it fills: one, and more than one. */
const COUNTED: Readonly<Record<string, string>> = {
  conversations: "n.conversation",
  areas: "n.area",
  topics: "n.topic",
  pautas: "n.pauta",
  arts: "n.art",
  texts: "n.text",
  swaps: "n.swap",
  found: "n.excerpt",
};

/** Each counted value said with its noun: "1 conversa", "12 conversas" (the catalog has no plural of its own). */
export function countedValues(
  values: Readonly<Record<string, string | number>>,
  say: Say,
): Record<string, string | number> {
  const out: Record<string, string | number> = { ...values };
  for (const [name, value] of Object.entries(values)) {
    const key = COUNTED[name];
    if (key && typeof value === "number") out[name] = value === 1 ? say(`${key}_one`) : say(key, { count: value });
  }
  return out;
}

/** A line of what OneJur did, in words. */
export const didWords = (line: { key: string; values: Record<string, number> }, say: Say): string =>
  say(line.key, countedValues(line.values, say));

const dayOf = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`);
const shortDay = (iso: string) => {
  const day = dayOf(iso);
  return `${day.getUTCDate()}/${day.getUTCMonth() + 1}`;
};
const addDays = (iso: string, days: number) => {
  const day = dayOf(iso);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
};

/** A card's day: "ter 15/12", "hoje, 7/12"; "sem dia" with none. */
export function cardDay(iso: string | null, today: string, say: Say): string {
  if (!iso) return say("day.none");
  if (iso.slice(0, 10) === today) return say("day.today_short", { day: shortDay(iso) });
  const weekday = new Intl.DateTimeFormat("pt-BR", { weekday: "short", timeZone: "UTC" })
    .format(dayOf(iso))
    .replace(".", "");
  return `${weekday} ${shortDay(iso)}`;
}

/** A day in a sentence: "hoje", "amanhã", "na quinta, 10/12", "no sábado, 12/12". */
export function sentenceDay(iso: string, today: string, say: Say): string {
  const day = iso.slice(0, 10);
  if (day === today) return say("day.today");
  if (day === addDays(today, 1)) return say("day.tomorrow");
  const date = dayOf(day);
  const weekday = new Intl.DateTimeFormat("pt-BR", { weekday: "long", timeZone: "UTC" }).format(date).split("-")[0]!;
  const weekend = date.getUTCDay() === 0 || date.getUTCDay() === 6;
  return say(weekend ? "day.on_weekend" : "day.on", { weekday, day: shortDay(day) });
}

/** A day as dd/mm/aaaa, for a fact of the panel. */
export const fullDay = (iso: string): string => {
  const day = dayOf(iso);
  return `${String(day.getUTCDate()).padStart(2, "0")}/${String(day.getUTCMonth() + 1).padStart(2, "0")}/${day.getUTCFullYear()}`;
};

/** A standing in words, its days said in a sentence (or as dd/mm/aaaa for a piece published). */
export function standingWords(standing: Standing, today: string, say: Say): string {
  const values = countedValues(standing.values, say);
  if (typeof values.day === "string" && values.day) {
    values.day = standing.key === "standing.published" ? fullDay(values.day) : sentenceDay(values.day, today, say);
  }
  return say(standing.key, values);
}

/**
 * Who approves a piece, for the panel's line when the person reading may not: the lawyers the firm listed, or any of
 * its lawyers at the OAB; none when the firm has no lawyer at the OAB yet.
 */
export function approversOf(board: Pick<ContentBoardRead, "settings" | "lawyers">): {
  kind: "listed" | "any" | "none";
  names: string[];
} {
  if (board.lawyers.length === 0) return { kind: "none", names: [] };
  if (board.settings?.approvers === "listed") {
    const ids = new Set(board.settings.approver_ids ?? []);
    const names = board.lawyers.filter((lawyer) => ids.has(lawyer.user_id)).map((lawyer) => lawyer.name);
    return names.length > 0 ? { kind: "listed", names } : { kind: "none", names: [] };
  }
  return { kind: "any", names: board.lawyers.map((lawyer) => lawyer.name) };
}

/** A piece's board read back from the database's answer, or null when it is not one. */
export function contentBoardOf(raw: unknown): ContentBoardRead | null {
  if (typeof raw !== "object" || raw === null) return null;
  const board = raw as Partial<ContentBoardRead>;
  if (!Array.isArray(board.pieces) || !Array.isArray(board.areas) || !board.may || !board.did) return null;
  return {
    ...(board as ContentBoardRead),
    did: { ...board.did, drawn: board.did.drawn ?? 0 },
    brand: {
      color: board.brand?.color ?? null,
      theme: isArtTheme(board.brand?.theme) ? board.brand.theme : null,
      logo_file_id: board.brand?.logo_file_id ?? null,
      firm_name: board.brand?.firm_name ?? null,
      may_theme: board.brand?.may_theme === true,
    },
    pieces: board.pieces.map((piece) => ({
      ...piece,
      slides: Array.isArray(piece.slides) ? piece.slides : null,
      examples: Array.isArray(piece.examples) ? piece.examples : null,
      art_rounds: piece.art_rounds ?? 0,
      approved_art_version: piece.approved_art_version ?? null,
      art: artOf(piece.art),
    })),
  };
}

/** The limits a person types within, the database's own (api.content_*). */
export const CONTENT_LIMITS = {
  address: { min: 2, max: 200 },
  note: { min: 3, max: 1000 },
  request: { min: REQUEST_MIN, max: REQUEST_MAX },
  link: { max: 500 },
  perWeek: { min: 1, max: 7 },
} as const;
