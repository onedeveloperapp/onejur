// What the Funil's screens read (docs/PLANO.md F12; parity MK-001 to MK-013): one read per part, each in the page's own
// transaction with my_viewer, the database checking who reads (a person of the firm at aal2; a support visit only
// reads). A read never writes.
import { asServer, read, type Claims, type Viewer } from "../../infra/db.ts";
import type {
  ConversationFunnelLine,
  FunnelBoardRead,
  FunnelCardRead,
  FunnelReachRead,
  RemarketingPageRead,
  SegmentsPageRead,
} from "./views/types.ts";
import { contentBoardOf, contentWeekOf, type ContentBoardRead, type ContentWeekRead } from "./views/content.ts";
import { radarStatesOf, type RadarStates } from "./views/radar.ts";
import { resultsOf, type BillChannel, type ResultSpan, type ResultsRead } from "./views/results.ts";
import { siteBoardOf, siteMemberOf, type SiteBoardRead, type SiteMemberCard } from "./views/site.ts";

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

/**
 * Resultados por canal (MK-036, MK-037): the period's numbers by channel and the costs of marketing with their channel,
 * for who reads the books; the others read why there are none. Null when the answer is not one.
 */
export async function readResults(
  claims: Claims,
  span: ResultSpan,
  area: string | null,
): Promise<{ viewer: Viewer; results: ResultsRead | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: unknown }[]>`select api.marketing_results(${span}::int, ${area}::uuid) as v`] as const,
  );
  return { viewer, results: resultsOf(results[0][0]?.v) };
}

/**
 * The channel of marketing of the bills a page of the books shows (MK-038), read apart from them so a failure leaves
 * the bills as they were: only the bills of marketing come back. Null for who does not read the books.
 */
export async function readBillChannels(
  claims: Claims,
  bills: readonly string[],
): Promise<{ viewer: Viewer; channels: BillChannel[] | null }> {
  const ids = [...new Set(bills)].slice(0, 200);
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: BillChannel[] | null }[]>`select api.marketing_bill_channels(${ids}::uuid[]) as v`] as const,
  );
  return { viewer, channels: results[0][0]?.v ?? null };
}

/**
 * The board of the Conteúdo (MK-039, MK-045 to MK-047): the settings, what the person may do, the areas, the lawyers
 * who may approve, the pieces of the area chosen (the firm's own areas by default), what OneJur did this week and how
 * the last reading went. Null when the answer is not one.
 */
/** The Hoje's "Conteúdo da semana" (MK-048): null for whoever is not of a firm; `on` false while it is not set up. */
export async function readContentWeek(claims: Claims): Promise<ContentWeekRead | null> {
  const { results } = await read(claims, (tx) => [tx<{ v: unknown }[]>`select api.content_week() as v`] as const);
  return contentWeekOf(results[0][0]?.v);
}

export async function readContent(
  claims: Claims,
  area: string | null,
): Promise<{ viewer: Viewer; board: ContentBoardRead | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: unknown }[]>`select api.content_board(${area}::uuid) as v`] as const,
  );
  return { viewer, board: contentBoardOf(results[0][0]?.v) };
}

/**
 * The Site of the firm (MK-055 to MK-064): where it stands, what this person may do, the pages with their words and the
 * OAB's findings, who appears, the articles and the subjects asked, the firm's own domain, the latest readings and the
 * reach of the month. Null when the answer is not one.
 */
export async function readSiteBoard(claims: Claims): Promise<{ viewer: Viewer; board: SiteBoardRead | null }> {
  const { viewer, results } = await read(claims, (tx) => [tx<{ v: unknown }[]>`select api.site_board() as v`] as const);
  return { viewer, board: siteBoardOf(results[0][0]?.v) };
}

/** What the preview draws the site from (MK-062): the facts and the pages as they stand, as the worker builds them. */
export async function readSitePreview(claims: Claims): Promise<{ viewer: Viewer; answer: unknown }> {
  const { viewer, results } = await read(claims, (tx) => [tx<{ v: unknown }[]>`select api.site_facts() as v`] as const);
  return { viewer, answer: results[0][0]?.v ?? null };
}

/** A partner's or a lawyer's own card of the site (MK-058, /settings/atuacao); null for whoever is neither. */
export async function readSiteMember(claims: Claims): Promise<SiteMemberCard | null> {
  const { results } = await read(claims, (tx) => [tx<{ v: unknown }[]>`select api.site_member() as v`] as const);
  return siteMemberOf(results[0][0]?.v);
}

/**
 * Whether the edge may ask a certificate for a name (MK-061, Caddy's on-demand TLS): a published site's label, or a
 * firm's own domain OneJur saw pointing at its site. Asked by the server alone; answers nothing of whose it is.
 */
export async function siteHostAllowed(host: string): Promise<boolean> {
  const [row] = await asServer((tx) => tx<{ v: boolean }[]>`select api.site_host_allowed(${host}) as v`);
  return row?.v === true;
}

/** The Radar geral (MK-067): each state's lawyers and people, the public counts anybody of the firm reads. */
export async function readRadar(claims: Claims): Promise<{ viewer: Viewer; radar: RadarStates | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: unknown }[]>`select api.radar_states() as v`] as const,
  );
  return { viewer, radar: radarStatesOf(results[0][0]?.v) };
}
