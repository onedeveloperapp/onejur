// What the Funil's screens read (docs/PLANO.md F12; parity MK-001 to MK-013), as the database gives it
// (api.funnel_board, api.funnel_reach, api.funnel_card, api.conversation_funnel). Plain types: the page and its islands
// read them both.
import type { FunnelKey, FunnelOrigin } from "@onejur/rules/funil";

export type FunnelOutcome = "won" | "lost";

/** How a card came to where it is: what the conversation records, OneJur's reading, a person, and the rest. */
export type FunnelMoveHow = "record" | "reading" | "suggestion" | "person" | "reopen" | "undo" | "stage_removed";

export interface FunnelStage {
  id: string;
  /** OneJur's own stage (moved only by place, never taken out), or null for the firm's own. */
  key: FunnelKey | null;
  name: string;
  /** When a card enters the firm's own stage, the line OneJur reads the conversation with. */
  rule: string | null;
}

export interface FunnelCardView {
  id: string;
  stage_id: string;
  outcome: FunnelOutcome | null;
  /** The person's name by their record, the name the firm saved or the WhatsApp's: never a copy on the card. */
  name: string | null;
  /** The last four digits of the number, when the card has no name. */
  wa_end: string | null;
  case_type: string | null;
  origin: FunnelOrigin;
  origin_detail: string | null;
  value_cents: number | null;
  value_by: "person" | null;
  lost_reason: string | null;
  opened_at: string;
  stage_at: string;
  closed_at: string | null;
  conversation_id: string | null;
  case_id: string | null;
  case_number: number | null;
  /** OneJur attends the conversation now. */
  with_one: boolean | null;
  /** Who of the firm holds the conversation. */
  with: string | null;
  last_at: string | null;
  last_direction: "in" | "out" | null;
  /** Nobody of the team wrote in the conversation while the card was open. */
  alone: boolean;
  held_by_person: boolean;
  suggested: { stage_id: string; excerpt: string | null; at: string } | null;
  moved: {
    how: FunnelMoveHow;
    by: string | null;
    by_one: boolean;
    from: string | null;
    excerpt: string | null;
    at: string;
    undoable: boolean;
  } | null;
}

export interface FunnelNumbers {
  open: number;
  open_with_value: number;
  open_value_cents: number;
  leads: number;
  alone: number;
  won: number;
  lost: number;
}

export interface FunnelOriginLine {
  origin: FunnelOrigin;
  leads: number;
  qualified: number;
  cases: number;
}

export interface FunnelBoardRead {
  /** The first day of the month read, as yyyy-mm-dd. */
  month: string;
  areas: { id: string; name: string }[];
  area: { id: string; name: string; script: boolean; proposed: boolean } | null;
  stages: FunnelStage[];
  /** Each column's count: a stage's id, "won" or "lost". */
  columns: Record<string, number>;
  cards: FunnelCardView[];
  numbers: FunnelNumbers;
  origins: FunnelOriginLine[];
  /** The platform's reasons a card is lost. */
  reasons: string[];
  firm_reasons: { id: string; name: string }[];
  /** How OneJur moves the cards: alone, or suggesting where a person decides. */
  mode: "auto" | "approval" | "sampled";
  may: { stages: boolean; move: boolean };
}

export interface FunnelReachRead {
  month: string;
  area_id: string | null;
  stages: { id: string; name: string; reached: number }[];
  leads: number;
  won: number;
  lost: number;
}

export interface FunnelEvent {
  kind: string;
  at: string;
  by: string | null;
  by_one: boolean;
  detail: Record<string, unknown>;
}

export interface FunnelCardRead {
  card: FunnelCardView;
  area: { id: string; name: string } | null;
  stages: { id: string; key: FunnelKey | null; name: string }[];
  /** Every stage's name the timeline may name, a stage taken out included. */
  names: Record<string, string>;
  events: FunnelEvent[];
  reasons: string[];
  firm_reasons: { id: string; name: string }[];
  may: { move: boolean };
}

/** The Funil on the contact's card of the attendance (MK-011). */
export interface ConversationFunnelLine {
  card_id: string;
  area_id: string;
  area: string;
  stage: string;
  outcome: FunnelOutcome | null;
  case_number: number | null;
}
