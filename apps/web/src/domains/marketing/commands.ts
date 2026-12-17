// What a person of the firm changes on the Funil (docs/PLANO.md F12; parity MK-002, MK-004, MK-005): each a command of
// the database (api.funnel_*), which checks who may again. The limits are the database's (FUNNEL_LIMITS, said once in
// the screen's rules): the schemas below, the forms' maxLength and the columns' checks say the same numbers.
import { z } from "zod";
import { LOSE_MINUTES, REMARKETING_MOST, STEP_MINUTES } from "@onejur/rules/remarketing";
import { action, refusalCode } from "../../infra/action.ts";
import { write, type Claims } from "../../infra/db.ts";
import { CONTENT_LIMITS, requestLine, requestTitle } from "./views/content.ts";
import { FUNNEL_LIMITS } from "./views/funnel.ts";
import { SITE_LIMITS } from "./views/site.ts";
import {
  cleanFilters,
  SEGMENT_COLUMNS,
  SEGMENT_LIMITS,
  SEGMENT_ORIGINS,
  SEGMENT_OUTCOMES,
  type SegmentFilters,
} from "./views/segments.ts";
import type { SegmentExportRead } from "./views/types.ts";

const id = z.string().uuid();

/** A card moved to a stage by a person, or a lost card brought back (MK-004): answers what it did. */
export const moveFunnelCard = action(z.object({ card: id, stage: id }), async (input, { tx }) => {
  const [row] = await tx<{ s: string }[]>`select api.funnel_card_move(${input.card}::uuid, ${input.stage}::uuid) as s`;
  return { did: row?.s ?? null };
});

/** A card marked lost with a reason of the platform's or of the firm's (MK-004). */
export const loseFunnelCard = action(
  z.object({
    card: id,
    reason: z.string().trim().min(FUNNEL_LIMITS.reason.min).max(FUNNEL_LIMITS.reason.max).nullable(),
    reasonId: id.nullable(),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ s: string }[]>`
      select api.funnel_card_lose(${input.card}::uuid, ${input.reason}, ${input.reasonId}::uuid) as s`;
    return { did: row?.s ?? null };
  },
);

/** A move OneJur read, undone: the card goes back and is the person's from then on (MK-004). */
export const undoFunnelMove = action(z.object({ card: id }), async (input, { tx }) => {
  const [row] = await tx<{ s: string }[]>`select api.funnel_card_undo(${input.card}::uuid) as s`;
  return { did: row?.s ?? null };
});

/** OneJur's suggestion taken or turned down (MK-003, MK-004). */
export const answerFunnelSuggestion = action(z.object({ card: id, accept: z.boolean() }), async (input, { tx }) => {
  const [row] = await tx<{ s: string }[]>`
    select api.funnel_suggestion_answer(${input.card}::uuid, ${input.accept}) as s`;
  return { did: row?.s ?? null };
});

/** A card's value, the firm's expected fees, given or taken out (MK-005). */
export const setFunnelValue = action(
  z.object({ card: id, cents: z.number().int().min(0).max(FUNNEL_LIMITS.valueCents).nullable() }),
  async (input, { tx }) => {
    const [row] = await tx<{ s: string }[]>`select api.funnel_card_value(${input.card}::uuid, ${input.cents}) as s`;
    return { did: row?.s ?? null };
  },
);

const STAGE = z.object({
  id: id.nullable(),
  name: z.string().trim().max(FUNNEL_LIMITS.stageName.max),
  rule: z.string().trim().max(FUNNEL_LIMITS.stageRule.max).nullable(),
});

/**
 * An area's stages and the firm's own reasons (MK-002), by who decides for the firm: answers whether they were saved,
 * or the stage taken out whose open cards need a place.
 */
export const saveFunnelStages = action(
  z.object({
    area: id,
    stages: z.array(STAGE).min(1).max(FUNNEL_LIMITS.stages),
    moves: z.record(id, id),
    reasons: z
      .array(z.string().trim().min(FUNNEL_LIMITS.reason.min).max(FUNNEL_LIMITS.reason.max))
      .max(FUNNEL_LIMITS.reasons)
      .nullable(),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ r: { saved: boolean; stage_id?: string; cards?: number } }[]>`
      select api.funnel_stages_save(${input.area}::uuid, ${tx.json(input.stages as never)}::jsonb,
                                    ${tx.json(input.moves as never)}::jsonb,
                                    ${input.reasons === null ? null : tx.json(input.reasons as never)}::jsonb) as r`;
    const result = row?.r ?? { saved: false };
    return { saved: result.saved, stage: result.stage_id ?? null, cards: result.cards ?? 0 };
  },
);

/**
 * A stage's rule of remarketing (MK-014), by who decides for the firm: on or off, the minutes before each message and
 * what follows the last; a null `enabled` gives the stage back to OneJur's proposal.
 */
export const saveRemarketingRule = action(
  z.object({
    stage: id,
    enabled: z.boolean().nullable(),
    steps: z.array(z.number().int().min(STEP_MINUTES.min).max(STEP_MINUTES.max)).max(REMARKETING_MOST),
    loseAfter: z.number().int().min(LOSE_MINUTES.min).max(LOSE_MINUTES.max).nullable(),
    loseReason: z.string().trim().min(FUNNEL_LIMITS.reason.min).max(FUNNEL_LIMITS.reason.max).nullable(),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ s: string }[]>`
      select api.remarketing_rule_save(${input.stage}::uuid, ${input.enabled}, ${input.steps}::int[],
                                       ${input.loseAfter}, ${input.loseReason}) as s`;
    return { did: row?.s ?? null };
  },
);

/** A card's remarketing stopped for this silence (MK-017, MK-018). */
export const stopRemarketing = action(z.object({ card: id }), async (input, { tx }) => {
  const [row] = await tx<{ s: string }[]>`select api.remarketing_stop(${input.card}::uuid) as s`;
  return { did: row?.s ?? null };
});

/** A card's remarketing started again, counted from now (MK-018). */
export const restartRemarketing = action(z.object({ card: id }), async (input, { tx }) => {
  const [row] = await tx<{ s: string }[]>`select api.remarketing_restart(${input.card}::uuid) as s`;
  return { did: row?.s ?? null };
});

/** The loss OneJur recorded for a silence, undone: the card comes back (MK-016, MK-018). */
export const undoRemarketingLoss = action(z.object({ card: id }), async (input, { tx }) => {
  const [row] = await tx<{ s: string }[]>`select api.remarketing_undo(${input.card}::uuid) as s`;
  return { did: row?.s ?? null };
});

const short = (most: number) => z.string().trim().min(1).max(most);
const age = z.number().int().min(SEGMENT_LIMITS.age.min).max(SEGMENT_LIMITS.age.max).nullable().optional();

/** A segment's filters as the panel sends them (MK-029); the database checks again that they fit the firm's areas. */
const segmentFilters = z
  .object({
    area: id.nullable().optional(),
    case_types: z.array(short(80)).max(SEGMENT_LIMITS.caseTypes).optional(),
    origins: z.array(z.enum(SEGMENT_ORIGINS)).max(SEGMENT_ORIGINS.length).optional(),
    age_min: age,
    age_max: age,
    outcomes: z.array(z.enum(SEGMENT_OUTCOMES)).max(SEGMENT_OUTCOMES.length).optional(),
    active: z.boolean().nullable().optional(),
    cities: z.array(short(120)).max(SEGMENT_LIMITS.cities).optional(),
    ufs: z
      .array(z.string().regex(/^[A-Z]{2}$/u))
      .max(SEGMENT_LIMITS.ufs)
      .optional(),
    professions: z.array(short(120)).max(SEGMENT_LIMITS.professions).optional(),
  })
  .strict();

/** A segment made, or one in use changed (MK-029): its name and its filters, kept with no empty one. */
export const saveSegment = action(
  z.object({
    segment: id.nullable(),
    name: z.string().trim().min(SEGMENT_LIMITS.name.min).max(SEGMENT_LIMITS.name.max),
    filters: segmentFilters,
  }),
  async (input, { tx }) => {
    const filters: SegmentFilters = cleanFilters(input.filters);
    const [row] = await tx<{ id: string }[]>`
      select api.segment_save(${input.segment}::uuid, ${input.name}, ${tx.json(filters as never)}::jsonb) as id`;
    return { id: row?.id ?? null };
  },
);

/** A segment archived with its reason: it leaves the list in use and is no longer exported (MK-029). */
export const archiveSegment = action(
  z.object({
    segment: id,
    reason: z.string().trim().min(SEGMENT_LIMITS.reason.min).max(SEGMENT_LIMITS.reason.max),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ s: string }[]>`select api.segment_archive(${input.segment}::uuid, ${input.reason}) as s`;
    return { did: row?.s ?? null };
  },
);

/** An archived segment brought back to the list in use (MK-029). */
export const restoreSegment = action(z.object({ segment: id }), async (input, { tx }) => {
  const [row] = await tx<{ s: string }[]>`select api.segment_archive(${input.segment}::uuid, null) as s`;
  return { did: row?.s ?? null };
});

/** The marketing term in force accepted for the firm, by the version read (MK-030). */
export const acceptMarketingTerm = action(z.object({ term: id }), async (input, { tx }) => {
  const [row] = await tx<{ s: string }[]>`select api.marketing_term_accept(${input.term}::uuid) as s`;
  return { did: row?.s ?? null };
});

/**
 * A segment's people for the spreadsheet the route writes (MK-031): one command, which checks who may, the term, the
 * day's limit and the most a file holds, and puts how many people and which columns on the record before answering. A
 * refusal is its code.
 */
export async function exportSegment(
  claims: Claims,
  input: { segment: string; columns: readonly string[] },
): Promise<{ ok: true; read: SegmentExportRead } | { ok: false; code: string }> {
  const columns = input.columns.filter((column) => (SEGMENT_COLUMNS as readonly string[]).includes(column));
  if (!id.safeParse(input.segment).success || columns.length === 0 || columns.length !== input.columns.length) {
    return { ok: false, code: "columns_invalid" };
  }
  try {
    const { result } = await write(claims, async (tx) => {
      const [row] = await tx<{ v: SegmentExportRead | null }[]>`
        select api.segment_export(${input.segment}::uuid, ${columns}::text[]) as v`;
      return row?.v ?? null;
    });
    return result ? { ok: true, read: result } : { ok: false, code: "failed" };
  } catch (error) {
    return { ok: false, code: refusalCode(error) };
  }
}

/**
 * A person gives the channel of one cost of marketing, or changes it (MK-037, MK-038): Anúncio, Procura direta or
 * Geral, never a referral nor a client who came back. Who enters in the books, at aal2, never in a support visit.
 */
export const setCostChannel = action(
  z.object({ kind: z.enum(["bill", "entry"]), id, channel: z.enum(["ads", "organic", "general"]) }),
  async (input, { tx }) => {
    const [row] = await tx<{ c: string }[]>`
      select api.marketing_cost_channel_set(${input.kind}, ${input.id}::uuid, ${input.channel}) as c`;
    return { channel: row?.c ?? input.channel };
  },
);

/** OneJur's proposals confirmed as it made them, 1 to 200 at once (MK-037): answers how many it confirmed. */
export const confirmCostChannels = action(z.object({ rows: z.array(id).min(1).max(200) }), async (input, { tx }) => {
  const [row] = await tx<{ n: number }[]>`select api.marketing_cost_channels_confirm(${input.rows}::uuid[]) as n`;
  return { count: row?.n ?? 0 };
});

const address = z.string().trim().max(CONTENT_LIMITS.address.max).nullable();

/**
 * The Conteúdo's settings (MK-039), by who decides for the firm: where it publishes, how many pieces a week, who
 * approves and from which areas (null: every area). The first save starts OneJur's reading: answers whether it was.
 */
export const saveContentSettings = action(
  z.object({
    instagram: address,
    linkedin: address,
    youtube: address,
    perWeek: z.number().int().min(CONTENT_LIMITS.perWeek.min).max(CONTENT_LIMITS.perWeek.max),
    approvers: z.enum(["any_lawyer", "listed"]),
    approverIds: z.array(id).max(50),
    areaIds: z.array(id).min(1).max(50).nullable(),
  }),
  async (input, { tx }) => {
    const settings = {
      instagram: input.instagram,
      linkedin: input.linkedin,
      youtube: input.youtube,
      per_week: String(input.perWeek),
      approvers: input.approvers,
      approver_ids: input.approvers === "listed" ? input.approverIds : [],
      area_ids: input.areaIds,
    };
    const [row] = await tx<{ r: { first: boolean } | null }[]>`
      select api.content_settings_save(${tx.json(settings as never)}::jsonb) as r`;
    return { first: row?.r?.first === true };
  },
);

/** The Conteúdo set aside the first time it is asked ("Agora não", MK-039), by who decides for the firm. */
export const declineContent = action(z.object({}), async (_input, { tx }) => {
  await tx`select api.content_decline()`;
  return { declined: true };
});

/** A piece taken out of the board (MK-047): its day is free, and OneJur plans again. */
export const dropContentPiece = action(z.object({ piece: id }), async (input, { tx }) => {
  await tx`select api.content_piece_drop(${input.piece}::uuid)`;
  return { dropped: true };
});

/**
 * A written piece's art asked now, before the five days of its day, or again when OneJur could not draw it (MK-047):
 * OneJur draws it and takes it to the lawyer. Answers the piece's status.
 */
export const askContentArt = action(z.object({ piece: id }), async (input, { tx }) => {
  const [row] = await tx<{ s: string | null }[]>`select api.content_art_ask(${input.piece}::uuid) as s`;
  return { status: row?.s ?? null };
});

/**
 * The theme of the firm's arts (MK-052), by who manages the firm's account: Claro, Escuro, Cor da marca, or OneJur's
 * choice by contrast (null). It holds for the arts asked after it, and the piece in front of the person is drawn again.
 */
export const saveArtTheme = action(
  z.object({ theme: z.enum(["claro", "escuro", "marca"]).nullable(), piece: id.nullable() }),
  async (input, { tx }) => {
    const [row] = await tx<{ s: string | null }[]>`
      select api.content_art_theme_save(${input.theme}, ${input.piece}::uuid) as s`;
    return { did: row?.s ?? null };
  },
);

/**
 * A piece a person asks for in their own words (MK-082): the format (none: OneJur chooses), the network, the area and
 * the day. OneJur writes it now, as every piece, and takes it to its art and to a lawyer; the title is the first sentence
 * asked. Answers the piece, whose panel the page opens.
 */
export const requestContentPiece = action(
  z.object({
    request: z
      .string()
      .transform(requestLine)
      .pipe(z.string().min(CONTENT_LIMITS.request.min).max(CONTENT_LIMITS.request.max)),
    format: z.enum(["post", "carrossel", "story"]).nullable(),
    network: z.enum(["instagram", "linkedin"]),
    area: id.nullable(),
    day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/u),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string }[]>`
      select api.content_piece_request(${input.request}, ${requestTitle(input.request)}, ${input.format},
                                       ${input.network}, ${input.area}::uuid, ${input.day}::date) as id`;
    return { piece: row?.id ?? null };
  },
);

/** What changes in a written piece (MK-045): OneJur rewrites it, checks it again and takes it back to the lawyer. */
export const changeContentPiece = action(
  z.object({ piece: id, note: z.string().trim().min(CONTENT_LIMITS.note.min).max(CONTENT_LIMITS.note.max) }),
  async (input, { tx }) => {
    await tx`select api.content_piece_change(${input.piece}::uuid, ${input.note})`;
    return { changed: true };
  },
);

/** A lawyer's approval of the very texts they read, by their fingerprint (MK-045). */
export const approveContentPiece = action(
  z.object({ piece: id, hash: z.string().regex(/^[0-9a-f]{32}$/u) }),
  async (input, { tx }) => {
    await tx`select api.content_piece_approve(${input.piece}::uuid, ${input.hash})`;
    return { approved: true };
  },
);

/** An approved piece marked as published, with the post's link on its network (MK-046). */
export const publishContentPiece = action(
  z.object({ piece: id, link: z.string().trim().min(10).max(CONTENT_LIMITS.link.max) }),
  async (input, { tx }) => {
    await tx`select api.content_piece_publish(${input.piece}::uuid, ${input.link})`;
    return { published: true };
  },
);

// ---------- The Site (MK-055 to MK-061) ----------

const optionalUrl = z.string().trim().max(SITE_LIMITS.url).nullable();

/**
 * "Montar o site" (MK-056): what the site should say that OneJur does not know, and the site the firm already has when
 * the person confirmed or typed it (never a proposal they did not answer). Answers the site's label.
 */
export const startSite = action(
  z.object({
    note: z.string().trim().max(SITE_LIMITS.note).nullable(),
    currentUrl: optionalUrl,
    currentFrom: z.enum(["profile", "email", "person"]).nullable(),
  }),
  async (input, { tx }) => {
    const note = input.note ? input.note : null;
    const url = input.currentUrl ? input.currentUrl : null;
    const [row] = await tx<{ s: string }[]>`
      select api.site_start(${note}, ${url}, ${url ? input.currentFrom : null}) as s`;
    return { subdomain: row?.s ?? null };
  },
);

/** A page's head as Google shows it (MK-057): the person's words stay through every rewrite of the page. */
export const saveSitePageHead = action(
  z.object({
    page: id,
    title: z.string().trim().min(1).max(SITE_LIMITS.title),
    description: z.string().trim().min(1).max(SITE_LIMITS.description),
  }),
  async (input, { tx }) => {
    await tx`select api.site_page_head_save(${input.page}::uuid, ${input.title}, ${input.description})`;
    return { saved: true };
  },
);

/** An area's page taken out of the site, or brought back (MK-057). */
export const setSitePageHidden = action(z.object({ page: id, hidden: z.boolean() }), async (input, { tx }) => {
  await tx`select api.site_page_hidden(${input.page}::uuid, ${input.hidden})`;
  return { hidden: input.hidden };
});

/** One block of a page, or the whole page, written again by OneJur as the person asked (MK-057). */
export const askSitePageRewrite = action(
  z.object({
    page: id,
    block: z
      .string()
      .regex(/^[a-z0-9-]{1,40}$/u)
      .nullable(),
    request: z.string().trim().min(SITE_LIMITS.request.min).max(SITE_LIMITS.request.max),
  }),
  async (input, { tx }) => {
    await tx`select api.site_page_rewrite(${input.page}::uuid, ${input.block}, ${input.request})`;
    return { asked: true };
  },
);

/** The site published, or the changes since its last publication (MK-060). Answers the version asked. */
export const publishSite = action(z.object({}), async (_input, { tx }) => {
  const [row] = await tx<{ v: number }[]>`select api.site_publish() as v`;
  return { version: row?.v ?? null };
});

/** The site taken off the air (MK-060): its address stops answering at the next reading of the server. */
export const takeDownSite = action(z.object({}), async (_input, { tx }) => {
  await tx`select api.site_take_down()`;
  return { down: true };
});

/** A partner's or a lawyer's own word on the site (MK-058), kept with the text they read. */
export const saveSiteMember = action(
  z.object({
    appear: z.boolean(),
    title: z.string().trim().max(SITE_LIMITS.memberTitle.max).nullable(),
    showPhoto: z.boolean(),
    areaIds: z.array(id).max(50),
    text: z.string().trim().min(40).max(2000),
  }),
  async (input, { tx }) => {
    const title = input.appear && input.title ? input.title : null;
    await tx`select api.site_member_save(${input.appear}, ${title}, ${input.appear && input.showPhoto},
                                         ${input.appear ? input.areaIds : []}::uuid[], ${input.text})`;
    return { appear: input.appear };
  },
);

/** An article asked on a subject the attendance heard, signed by the lawyer chosen (MK-059). */
export const askSiteArticle = action(
  z.object({ area: id, topic: z.string().regex(/^[a-z0-9-]{2,80}$/u), author: id }),
  async (input, { tx }) => {
    const [row] = await tx<{ v: string }[]>`
      select api.site_article_ask(${input.area}::uuid, ${input.topic}, ${input.author}::uuid) as v`;
    return { article: row?.v ?? null };
  },
);

/** A subject the firm does not want an article on, set aside until it is asked more (MK-059). */
export const dismissSiteTopic = action(
  z.object({ area: id, topic: z.string().regex(/^[a-z0-9-]{2,80}$/u) }),
  async (input, { tx }) => {
    await tx`select api.site_topic_dismiss(${input.area}::uuid, ${input.topic})`;
    return { dismissed: true };
  },
);

/**
 * The author's word on the very article they read, by its fingerprint (MK-059): approved, or back to OneJur with what
 * should change.
 */
export const decideSiteArticle = action(
  z.object({
    article: id,
    approve: z.boolean(),
    hash: z.string().regex(/^[0-9a-f]{32}$/u),
    note: z.string().trim().max(SITE_LIMITS.returnNote.max).nullable(),
  }),
  async (input, { tx }) => {
    const note = input.approve ? null : input.note;
    await tx`select api.site_article_decide(${input.article}::uuid, ${input.approve}, ${input.hash}, ${note})`;
    return { approved: input.approve };
  },
);

/** An article taken off the site, or dropped before it was approved (MK-059). */
export const withdrawSiteArticle = action(z.object({ article: id }), async (input, { tx }) => {
  await tx`select api.site_article_withdraw(${input.article}::uuid)`;
  return { withdrawn: true };
});

/** Another lawyer to sign an article still waiting (MK-059). */
export const setSiteArticleAuthor = action(z.object({ article: id, author: id }), async (input, { tx }) => {
  await tx`select api.site_article_author(${input.article}::uuid, ${input.author}::uuid)`;
  return { changed: true };
});

/** The firm's own domain (MK-061): OneJur reads its DNS within minutes. */
export const setSiteDomain = action(
  z.object({ host: z.string().trim().toLowerCase().min(4).max(SITE_LIMITS.host) }),
  async (input, { tx }) => {
    const host = input.host
      .replace(/^https?:\/\//u, "")
      .replace(/\/.*$/u, "")
      .replace(/\.$/u, "");
    const [row] = await tx<{ v: string }[]>`select api.site_domain_set(${host}) as v`;
    return { domain: row?.v ?? null };
  },
);

/** The firm's own domain let go (MK-061): the site keeps its label on the platform's domain. */
export const removeSiteDomain = action(z.object({}), async (_input, { tx }) => {
  await tx`select api.site_domain_remove()`;
  return { removed: true };
});

/** A reading of a site now (MK-055): the address given, else the one OneJur published or the firm's own. */
export const askSiteDiagnosis = action(z.object({ url: optionalUrl }), async (input, { tx }) => {
  const [row] = await tx<{ v: string }[]>`select api.site_diagnosis_ask(${input.url ? input.url : null}) as v`;
  return { diagnosis: row?.v ?? null };
});
