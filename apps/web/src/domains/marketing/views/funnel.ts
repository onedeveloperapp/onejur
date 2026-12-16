// The Funil's screen rules (docs/PLANO.md F12; parity MK-001, MK-004, MK-007): the column a card is in, the line it says
// under its name, the months a person may pick, the page's address and a value typed in reais. Pure, read by the page
// and by its islands alike.
import type { FunnelCardView } from "./types.ts";

/**
 * The limits of what a person writes on the Funil, the same as the columns' checks of migration 0136: the commands'
 * schemas, the forms' maxLength and the database say the same numbers.
 */
export const FUNNEL_LIMITS = {
  stages: 12,
  stageName: { min: 2, max: 40 },
  stageRule: { min: 8, max: 300 },
  reasons: 20,
  reason: { min: 2, max: 60 },
  /** A card's value, in cents: up to a billion reais. */
  valueCents: 100_000_000_000,
} as const;

export const WON_COLUMN = "won";
export const LOST_COLUMN = "lost";
/** How many cards a column draws before "e mais N" (MK-001). */
export const COLUMN_SHOWN = 3;
/** The most of an excerpt a card shows; the panel shows it whole. */
const EXCERPT_ON_CARD = 120;

/** The column of a card: its stage while open, else how it ended. */
export const columnOf = (card: Pick<FunnelCardView, "outcome" | "stage_id">): string => card.outcome ?? card.stage_id;

const MONEY = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** An amount in cents, in reais as people write it ("R$ 1.500,00"). */
export const reais = (cents: number): string => MONEY.format(cents / 100);

/**
 * A value typed in reais ("1.500", "1500,50", "R$ 2.000,00") in cents: null for an empty field, undefined for what is
 * not an amount (the field then says so).
 */
export function centsOf(text: string): number | null | undefined {
  const clean = text.replace(/R\$|\s/gu, "");
  if (!clean) return null;
  if (!/^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/u.test(clean)) return undefined;
  const value = Number(clean.replace(/\./gu, "").replace(",", "."));
  return Number.isFinite(value) ? Math.round(value * 100) : undefined;
}

/** The value of a card as a field shows it to be changed ("1500,00"), or empty. */
export function valueText(cents: number | null): string {
  if (cents === null) return "";
  return (cents / 100).toFixed(2).replace(".", ",");
}

/** What the page's address holds: the area, the month (none for this one), a card's panel, the stages' panel. */
export interface FunnelAddress {
  area: string | null;
  month: string | null;
  card: string | null;
  stages: boolean;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/u;

const one = (value: string | string[] | undefined): string | null =>
  typeof value === "string" ? value : Array.isArray(value) ? (value[0] ?? null) : null;

/** The address read from the page's search, anything malformed left out. */
export function funnelAddressOf(params: Readonly<Record<string, string | string[] | undefined>>): FunnelAddress {
  const area = one(params.area);
  const month = one(params.mes);
  const card = one(params.cartao);
  return {
    area: area && UUID.test(area) ? area : null,
    month: month && MONTH.test(month) ? month : null,
    card: card && UUID.test(card) ? card : null,
    stages: one(params.etapas) === "1",
  };
}

/** The page's address with a change: the same area and month unless said, and a panel only when asked. */
export function funnelHref(address: FunnelAddress, change: Partial<FunnelAddress> = {}): string {
  const next = { ...address, ...change };
  const params = new URLSearchParams();
  if (next.area) params.set("area", next.area);
  if (next.month) params.set("mes", next.month);
  if (next.card) params.set("cartao", next.card);
  if (next.stages) params.set("etapas", "1");
  const query = params.toString();
  return query ? `/marketing/funil?${query}` : "/marketing/funil";
}

/** The last months a person may pick, this one first, as yyyy-mm, from today's day in Brasília (yyyy-mm-dd). */
export function recentMonths(today: string, count = 12): string[] {
  const [year, month] = today.split("-").map(Number);
  if (!year || !month) return [];
  const out: string[] = [];
  for (let back = 0; back < count; back += 1) {
    const index = year * 12 + (month - 1) - back;
    out.push(`${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`);
  }
  return out;
}

const MONTH_NAME = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });

/** "dezembro de 2026", from "2026-12" or "2026-12-01". */
export function monthName(month: string): string {
  return MONTH_NAME.format(new Date(`${month.slice(0, 7)}-01T12:00:00Z`));
}

/** The line a card says under its name: where it stands now, the most telling first. */
export type CardLine =
  | { key: "card.case"; number: number }
  | { key: "card.lost"; reason: string }
  | { key: "card.suggested"; stage: string }
  | { key: "card.read"; excerpt: string }
  | { key: "card.wrote" | "card.wrote_one" | "card.with_one" | "card.waiting" }
  | { key: "card.with"; who: string }
  | null;

export function cardLine(card: FunnelCardView, stageName: (id: string) => string | null): CardLine {
  if (card.outcome === "won") return card.case_number ? { key: "card.case", number: card.case_number } : null;
  if (card.outcome === "lost") return card.lost_reason ? { key: "card.lost", reason: card.lost_reason } : null;
  const suggested = card.suggested ? stageName(card.suggested.stage_id) : null;
  if (suggested) return { key: "card.suggested", stage: suggested };
  if (card.moved?.how === "reading" && card.moved.undoable && card.moved.excerpt) {
    const excerpt = card.moved.excerpt.replace(/\s+/gu, " ").trim();
    return {
      key: "card.read",
      excerpt: excerpt.length > EXCERPT_ON_CARD ? `${excerpt.slice(0, EXCERPT_ON_CARD - 1).trimEnd()}…` : excerpt,
    };
  }
  if (card.last_direction === "in") return { key: card.with_one ? "card.wrote_one" : "card.wrote" };
  if (card.with) return { key: "card.with", who: card.with };
  if (card.with_one) return { key: "card.with_one" };
  if (card.last_direction === "out") return { key: "card.waiting" };
  return null;
}

/** The one act a card offers in place, by what it still asks of a person (MK-004). */
export type CardAct = "answer" | "undo" | "value" | null;

export function cardAct(card: FunnelCardView, firstStage: string | null, mayMove: boolean): CardAct {
  if (!mayMove || card.outcome !== null) return null;
  if (card.suggested) return "answer";
  if (card.moved?.undoable) return "undo";
  if (card.value_cents === null && card.stage_id !== firstStage) return "value";
  return null;
}
