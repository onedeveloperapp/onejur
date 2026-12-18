// What the Funil's screens read (docs/PLANO.md F12; parity MK-001 to MK-013), as the database gives it
// (api.funnel_board, api.funnel_reach, api.funnel_card, api.conversation_funnel). Plain types: the page and its islands
// read them both.
import type { FunnelKey, FunnelOrigin } from "@onejur/rules/funil";
import type { RemarketingRule, RemarketingStateName } from "@onejur/rules/remarketing";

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
  /** Where its remarketing stands, as the rule last said (MK-018); null until the worker first read it. */
  followup: RemarketingView | null;
}

/** A card's remarketing as the database stores it (rule remarketing-v1), with what a person may do of it. */
export interface RemarketingView {
  state: RemarketingStateName;
  /** How many messages went in this silence, of how many the stage has. */
  step: number;
  total: number;
  next_at: string | null;
  lose_at: string | null;
  reason: string | null;
  stoppable?: boolean;
  restartable?: boolean;
  undoable: boolean;
}

export interface FunnelNumbers {
  open: number;
  open_with_value: number;
  open_value_cents: number;
  leads: number;
  alone: number;
  /** The month's meetings with the area's people, held and set (D37, MK-081): the Agenda's cut by the area lists them. */
  meetings: { done: number; scheduled: number };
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
  /** How many of the firm's areas have no board (an area a module brought; its board comes with the module). */
  unboarded: number;
  area: { id: string; name: string; script: boolean; proposed: boolean } | null;
  stages: FunnelStage[];
  /** Each column's count: a stage's id, "won" or "lost". */
  columns: Record<string, number>;
  cards: FunnelCardView[];
  numbers: FunnelNumbers;
  origins: FunnelOriginLine[];
  /** The people referred to a colleague in the month, of areas the firm does not serve: the whole firm's (D37, MK-080). */
  referred: number;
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
  followup: RemarketingView | null;
}

/** A stage as the Remarketing page reads it (MK-014): the rule the firm saved there, if any. */
export interface RemarketingStageRead {
  id: string;
  key: FunnelKey | null;
  name: string;
  /** OneJur's own stage of an area with a script: it follows the platform's proposal until the firm changes it. */
  proposed: boolean;
  saved: RemarketingRule | null;
  /** Who changed it, and when. */
  by: string | null;
  at: string | null;
  /** How many of its cards are in remarketing now. */
  live: number;
}

/** The Remarketing of an area for a month (api.remarketing; parity MK-017, MK-020). */
export interface RemarketingPageRead {
  /** The first day of the month read, as yyyy-mm-dd. */
  month: string;
  areas: { id: string; name: string }[];
  area: { id: string; name: string; script: boolean } | null;
  /** The platform's proposal as its settings write it (hours), read by the rule. */
  proposal: unknown;
  stages: RemarketingStageRead[];
  numbers: { sent: number; people: number; answered: number; lost: number };
  live: (FunnelCardView & { stage: string })[];
  live_count: number;
  reasons: string[];
  firm_reasons: { id: string; name: string }[];
  /** The provider of the firm's active number, or null with none. */
  number: "meta" | "openwa" | "simulator" | null;
  /** OneJur's replies wait for a person's approval: no message of remarketing goes on its own. */
  approval: boolean;
  may: { rules: boolean; act: boolean };
}

/** The marketing term in force and the firm's word on it (MK-030), as private.marketing_term gives it. */
export interface MarketingTermRead {
  /** Whether the operator published a version: with none, no segment is made. */
  published: boolean;
  id: string | null;
  version: number | null;
  title: string | null;
  body: string | null;
  publishedAt: string | null;
  /** Whether the firm accepted the version in force. */
  accepted: boolean;
  acceptedAt: string | null;
  acceptedBy: string | null;
  /** Whether the firm accepted a version before the one in force. */
  acceptedBefore: boolean;
}

/** A segment as its list reads it (MK-029). */
export interface SegmentRead {
  id: string;
  name: string;
  /** As the database kept them; read by filtersOf. */
  filters: unknown;
  /** How many people it holds now; null while the term is not accepted, when archived or when it fits no more. */
  count: number | null;
  /** Whether its filters still fit the firm's areas (an area taken out leaves it with none). */
  fits: boolean;
  by: string | null;
  at: string;
  archivedAt: string | null;
  archivedReason: string | null;
}

/** An option of the cities, states or professions the people a segment may take have, with how many. */
export interface SegmentOption {
  value: string;
  count: number;
}

/** The Segments page (MK-029, MK-030), as api.segments gives it. */
export interface SegmentsPageRead {
  may: { manage: boolean; accept: boolean };
  term: MarketingTermRead;
  numbers: { reachable: number; refused: number; minors: number };
  areas: { id: string; name: string; own: boolean; types: { key: string; name: string }[] }[];
  options: { cities: SegmentOption[]; ufs: SegmentOption[]; professions: SegmentOption[] };
  /** The segments, for who makes them; null for anybody else. */
  segments: SegmentRead[] | null;
}

/** A segment's people for the spreadsheet (MK-031), as api.segment_export gives them. */
export interface SegmentExportRead {
  name: string;
  columns: string[];
  rows: Record<string, string | number | string[] | null>[];
  count: number;
  left: number;
}
