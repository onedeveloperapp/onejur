// What the Funil's screens read (docs/PLANO.md F12; parity MK-001 to MK-013): one read per part, each in the page's own
// transaction with my_viewer, the database checking who reads (a person of the firm at aal2; a support visit only
// reads). A read never writes.
import { read, type Claims, type Viewer } from "../../infra/db.ts";
import type {
  ConversationFunnelLine,
  FunnelBoardRead,
  FunnelCardRead,
  FunnelReachRead,
  RemarketingPageRead,
  SegmentsPageRead,
} from "./views/types.ts";

const MONTH = /^\d{4}-\d{2}$/u;

/** The day the database reads a month by ("2026-12" gives "2026-12-01"), or null for the month of today. */
function monthDay(month: string | null): string | null {
  return month && MONTH.test(month) ? `${month}-01` : null;
}

/** The board of an area for a month (MK-001), and how far the month's leads went (MK-007), in one transaction. */
export async function readFunnelBoard(
  claims: Claims,
  area: string | null,
  month: string | null,
): Promise<{ viewer: Viewer; board: FunnelBoardRead | null; reach: FunnelReachRead | null }> {
  const day = monthDay(month);
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<{ v: FunnelBoardRead | null }[]>`select api.funnel_board(${area}::uuid, ${day}::date) as v`,
        tx<{ v: FunnelReachRead | null }[]>`select api.funnel_reach(${area}::uuid, ${day}::date) as v`,
      ] as const,
  );
  return { viewer, board: results[0][0]?.v ?? null, reach: results[1][0]?.v ?? null };
}

/** One card for its panel (MK-004); null when it is not of the person's firm. */
export async function readFunnelCard(
  claims: Claims,
  card: string,
): Promise<{ viewer: Viewer; card: FunnelCardRead | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: FunnelCardRead | null }[]>`select api.funnel_card(${card}::uuid) as v`] as const,
  );
  return { viewer, card: results[0][0]?.v ?? null };
}

/** The Funil's lines of a conversation, for the contact's card of the attendance (MK-011). */
export async function readConversationFunnel(
  claims: Claims,
  conversation: string,
): Promise<{ viewer: Viewer; lines: ConversationFunnelLine[] | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<{ v: ConversationFunnelLine[] | null }[]>`select api.conversation_funnel(${conversation}::uuid) as v`,
      ] as const,
  );
  return { viewer, lines: results[0][0]?.v ?? null };
}

/** The Remarketing of an area for a month (MK-017): its stages' rules, the month's numbers and who is in it now. */
export async function readRemarketing(
  claims: Claims,
  area: string | null,
  month: string | null,
): Promise<{ viewer: Viewer; page: RemarketingPageRead | null }> {
  const day = monthDay(month);
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [tx<{ v: RemarketingPageRead | null }[]>`select api.remarketing(${area}::uuid, ${day}::date) as v`] as const,
  );
  return { viewer, page: results[0][0]?.v ?? null };
}

/** The Segments page (MK-029, MK-030): the term, the numbers, the areas and options, and the segments for who makes them. */
export async function readSegments(claims: Claims): Promise<{ viewer: Viewer; page: SegmentsPageRead | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: SegmentsPageRead | null }[]>`select api.segments() as v`] as const,
  );
  return { viewer, page: results[0][0]?.v ?? null };
}

/**
 * How many people a segment's filters hold now (MK-029), for the count the panel shows while it is made: the database
 * answers a refusal as its code (not_allowed, term_missing, filters_invalid), never raises it.
 */
export async function countSegment(
  claims: Claims,
  filters: unknown,
): Promise<{ viewer: Viewer; answer: { ok: true; count: number } | { ok: false; code: string } | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<{ v: { ok: true; count: number } | { ok: false; code: string } | null }[]>`
          select api.segment_count(${tx.json(filters as never)}::jsonb) as v`,
      ] as const,
  );
  return { viewer, answer: results[0][0]?.v ?? null };
}
