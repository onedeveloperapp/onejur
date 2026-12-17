// The kinds of work of marketing (docs/PLANO.md 4.5, F12). Data only: read by the generator of ops.job_kinds.
import type { KindDeclaration } from "../../../infra/worker/types.ts";

export const kinds: readonly KindDeclaration[] = [
  {
    // The Funil follows a conversation into its card (parity MK-001, MK-003, MK-006, MK-009): the rule funil-v1 reads
    // what the conversation records (the subject's area, its triage, who holds it, the case opened) and the card opens,
    // moves forward or ends. Enqueued by each event of the conversation that the funnel reads (E: OneJur's turn, a
    // message of the person, a person of the firm who took it, a case opened); the hourly net asks again a
    // conversation still due a minute later. Keyed by the conversation.
    kind: "mkt.funnel_follow",
    lane: "core",
    trigger: "E",
    reconciler: "worker.reconcile_funnel_follow",
    leaseSeconds: 60,
    maxAttempts: 5,
    backoffSeconds: [10, 60, 300],
  },
  {
    // The reading of a card's conversation with the firm's own stages ahead of it (parity MK-003; atendimento.funil):
    // a stage the conversation shows, with its excerpt, moves the card, or waits as a suggestion where the firm wants a
    // person to decide. Enqueued by the follow when the person wrote after the last reading (E), twenty seconds later
    // so a burst of messages is read once; the hourly net asks again a card whose person wrote and was not read.
    // Keyed by the card.
    kind: "mkt.funnel_read",
    lane: "ai-background",
    trigger: "E",
    reconciler: "worker.reconcile_funnel_read",
    leaseSeconds: 120,
    maxAttempts: 3,
    backoffSeconds: [60, 600],
  },
  {
    // The Remarketing looks at a card again (parity MK-015, MK-016, MK-018): the rule remarketing-v1 says where it
    // stands, the card OneJur lost for the silence is lost with the stage's reason, and the state is stored on the card
    // with the instant it changes by itself, which the next message (mkt.followup_send) or this job wakes at. Enqueued
    // by each event of the card or its conversation (E: a message, a person who took it, a move, a rule saved, a stop),
    // and at the instant of the loss (I); the net asks again a card due for a minute or waiting to be lost with no job.
    // Keyed by the card.
    kind: "mkt.followup_settle",
    lane: "core",
    trigger: "I",
    reconciler: "worker.reconcile_followup_settle",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [10, 60, 300],
  },
  {
    // A message of remarketing goes (parity MK-015): at the instant the card stored, OneJur writes it from the
    // conversation in the voice of the firm's attendant (atendimento.retomada), checked before it goes, else its own
    // words; the database writes each step of each silence once and the outbox sends it. Enqueued by the store at that
    // instant (I); the net gives a job to a waiting card with none. Keyed by the card.
    kind: "mkt.followup_send",
    lane: "ai-background",
    trigger: "I",
    reconciler: "worker.reconcile_followup_send",
    leaseSeconds: 120,
    maxAttempts: 3,
    backoffSeconds: [60, 300],
  },
  {
    // OneJur proposes the channel of a cost of marketing (parity MK-037; marketing.canal_custo): the channel a person
    // gave before to the same payee, the vendors' list, or the AI reading who charged and the description, three
    // readings at most, then a person chooses, told why. In the batch lane, where nobody waits. Enqueued by the command
    // of the books that writes the cost, at the end of its transaction (E), and by a reading that gave nothing, ten
    // minutes later; the hourly net asks again a cost with no proposal and no job, never asked or asked a day ago.
    // Keyed by the cost ("bill:<id>" or "entry:<id>").
    kind: "mkt.cost_channel_propose",
    lane: "ai-batch",
    trigger: "E",
    reconciler: "worker.reconcile_cost_channel_propose",
    leaseSeconds: 120,
    maxAttempts: 3,
    backoffSeconds: [60, 600],
  },
  {
    // The Conteúdo plans a firm's weeks (parity MK-040, MK-041): the week's readings of its areas opened (each to
    // mkt.topics_read), and the rule conteudo-v1 puts the most asked ideas in the free days of the next two weeks, as
    // many as the firm publishes, each with its pauta owed (mkt.content_write). At the instant the firm stores
    // (mkt.settings.plan_at: the next day at six in Brasília, or now when its settings are saved, an area was read or a
    // day was freed); the net gives a job to a firm due with none. Keyed by the firm.
    kind: "mkt.content_plan",
    lane: "core",
    trigger: "I",
    reconciler: "worker.reconcile_content_plan",
    leaseSeconds: 60,
    maxAttempts: 5,
    backoffSeconds: [10, 60, 300],
  },
  {
    // The week's reading of an area's questions (parity MK-040; conteudo.temas): the inbound texts of the 30 days and
    // the doubts its script answers, identifiers masked, become the subjects asked; an area with nothing to read is
    // recorded with no AI. In the batch lane, where nobody waits. Enqueued by the plan that opens the reading (E); the
    // hourly net asks again a reading due with no job, or held a day ago. Keyed by the reading.
    kind: "mkt.topics_read",
    lane: "ai-batch",
    trigger: "E",
    reconciler: "worker.reconcile_topics_read",
    leaseSeconds: 180,
    maxAttempts: 3,
    backoffSeconds: [600, 600],
  },
  {
    // OneJur writes a piece's pauta (parity MK-042 to MK-044; conteudo.pauta, conteudo.leitura_oab): in the firm's
    // voice, checked by the OAB's rule and rewritten where it finds something (twice at most), measured against the art
    // and shortened where a slide would not fit (twice at most), then read by the AI, which only points. In the batch
    // lane: the week's writing, where nobody waits. Enqueued by the plan (E); the hourly net asks again a piece owed
    // with no job, six hours after a writing that failed. Keyed by the piece.
    kind: "mkt.content_write",
    lane: "ai-batch",
    trigger: "E",
    reconciler: "worker.reconcile_content_write",
    leaseSeconds: 300,
    maxAttempts: 3,
    backoffSeconds: [600, 600],
  },
  {
    // The same writing for a change a person asked (parity MK-045), in the background lane, where the person waits for
    // it. Enqueued by the command that asked it (E); the hourly net as the writing's. Keyed by the piece.
    kind: "mkt.content_rewrite",
    lane: "ai-background",
    trigger: "E",
    reconciler: "worker.reconcile_content_rewrite",
    leaseSeconds: 300,
    maxAttempts: 3,
    backoffSeconds: [600, 600],
  },
  {
    // A written piece's day is five days away (parity MK-041): OneJur asks its art (mkt.art_draw), which takes it to the
    // lawyer once drawn. At the instant the writing stored (I: the day minus five, at six in Brasília); the net gives a
    // job to a piece due with none. Keyed by the piece.
    kind: "mkt.art_ask",
    lane: "core",
    trigger: "I",
    reconciler: "worker.reconcile_art_ask",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [10, 60, 300],
  },
  {
    // A piece's art drawn in the firm's brand (parity MK-050 to MK-052): its slides checked by the OAB's rule, laid out
    // and painted in OneJur's own browser beside the worker (the service render, never the court's), each the JPEG a
    // feed takes, a carousel also as its PDF and ZIP, kept as the firm's files; what did not fit goes back to OneJur to
    // shorten. In the render lane, one at a time, woken by the database when the art is asked (E). Keyed by the
    // version: never two drawings of it. Three tries of ten minutes at most, the last recording why it failed.
    kind: "mkt.art_draw",
    lane: "render",
    trigger: "E",
    reconciler: "worker.reconcile_art_draw",
    leaseSeconds: 600,
    maxAttempts: 3,
    backoffSeconds: [60, 300],
  },
  {
    // An art asked and not drawn in 48 hours (parity MK-041): given up as failed, and the piece goes to the lawyer with
    // its texts. At the instant it was asked plus the platform's hours (I); the net gives a job to an art asked with
    // none. Keyed by the version.
    kind: "mkt.art_timeout",
    lane: "core",
    trigger: "I",
    reconciler: "worker.reconcile_art_timeout",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [60, 300, 900],
  },
  {
    // The map of a firm's site (parity MK-056): @onejur/site draws its pages from the firm's facts (one per area in
    // use, the team once a lawyer agreed to appear, the contact, the vacancies, the articles, the privacy page), each
    // with a title and a description no other page has; a page new or back is owed its words (site.page_write). After
    // the build is asked, and whenever a fact the site shows changes (E); the hourly net draws again a map whose facts
    // changed since. Keyed by the firm.
    kind: "site.map_sync",
    lane: "core",
    trigger: "E",
    reconciler: "worker.reconcile_site_map",
    leaseSeconds: 60,
    maxAttempts: 5,
    backoffSeconds: [10, 60, 300],
  },
  {
    // A page of the firm's site written (parity MK-056, MK-057; site.pagina, site.secao): its words in blocks, mended
    // by the copy rules and checked by the OAB's rule, written again while the rule finds something (two passes); a
    // block or the whole page rewritten as a person asked. In the background lane, where nobody waits. Enqueued when the
    // map owes a page its words or a person asks again (E); the hourly net asks again a page owed with no job, a failed
    // one six hours later. Keyed by the page.
    kind: "site.page_write",
    lane: "ai-background",
    trigger: "E",
    reconciler: "worker.reconcile_site_page_write",
    leaseSeconds: 300,
    maxAttempts: 3,
    backoffSeconds: [60, 600],
  },
  {
    // An article of the firm's site written (parity MK-059; site.artigo): the direct answer to a subject people asked
    // the attendance, the questions that come next and the sources, checked by the OAB's rule, for the lawyer who signs
    // to approve. Enqueued when who publishes asks it or the lawyer returns it (E); the hourly net asks again one owed
    // with no job. Keyed by the article.
    kind: "site.article_write",
    lane: "ai-background",
    trigger: "E",
    reconciler: "worker.reconcile_site_article_write",
    leaseSeconds: 300,
    maxAttempts: 3,
    backoffSeconds: [60, 600],
  },
  {
    // The version of a firm's site a person published built (parity MK-060): an index.html per page, the 404, the
    // sitemap and the robots.txt, the logo and the photos of who agreed to show one (2 MB each at most), in one ZIP
    // kept as the firm's file; the last two versions kept. Enqueued by the publication, and by a domain seen live (E);
    // the hourly net builds one asked with no job. Keyed by the firm.
    kind: "site.build",
    lane: "core",
    trigger: "E",
    reconciler: "worker.reconcile_site_build",
    leaseSeconds: 300,
    maxAttempts: 4,
    backoffSeconds: [30, 300, 900],
  },
  {
    // The edge's folder follows what is published (parity MK-060): each site's version written under builds/ and its
    // names swapped by a rename under hosts/, the ones taken down or no longer served removed. Only where the server
    // has the folder (SITES_ROOT); elsewhere it writes nothing. Enqueued by a build, a take-down and a domain's change
    // (E); the hourly net asks again a version not on disk. One job for the disk.
    kind: "site.sync_disk",
    lane: "maintenance",
    trigger: "E",
    reconciler: "worker.reconcile_site_sync",
    leaseSeconds: 300,
    maxAttempts: 5,
    backoffSeconds: [30, 300, 900],
  },
  {
    // A site read as Google and the AI search engines read it (parity MK-055; @onejur/presence): what blocks them,
    // what to fix, what to improve, accessibility and Google's three measures by Google's limits (PageSpeed, with the
    // platform's key when it has one), never a score; the address read only after the guard against private networks.
    // Enqueued by a person's ask and by the site's week (E); the hourly net asks again a reading waiting with no job.
    // Up to ten pages and two of Google's measures, each under 90 seconds. Keyed by the firm.
    kind: "site.diagnose",
    lane: "external",
    trigger: "E",
    reconciler: "worker.reconcile_site_diagnose",
    leaseSeconds: 420,
    maxAttempts: 3,
    backoffSeconds: [60, 600],
  },
  {
    // A firm's own domain read (parity MK-061): who serves its DNS, its e-mail entries, where its www points, and the
    // site answering by it once it points. At the instant stored (I: ten minutes for its first three days, then once a
    // day); the net gives a job to a domain due with none. Keyed by the domain.
    kind: "site.domain_check",
    lane: "external",
    trigger: "I",
    reconciler: "worker.reconcile_site_domain",
    leaseSeconds: 60,
    maxAttempts: 3,
    backoffSeconds: [60, 300],
  },
  {
    // The week of a firm's site (parity MK-055, MK-059): the questions of every area read (mkt.topics_read, the
    // subjects of the articles) and the site read (site.diagnose). At the instant stored (I: a week after the last); the
    // net gives a job to a week due with none. Keyed by the firm.
    kind: "site.weekly",
    lane: "core",
    trigger: "I",
    reconciler: "worker.reconcile_site_weekly",
    leaseSeconds: 60,
    maxAttempts: 5,
    backoffSeconds: [60, 300, 900],
  },
  {
    // The Radar's public counts (parity MK-068; @onejur/radar): the bar's table of lawyers per seccional, after it
    // counts at 00:01 each day, and the IBGE's estimate of each municipality's population, once a month; a source not
    // read now keeps its numbers and is asked again later. At the instant each source stores (I); the net gives a job to
    // a source due with none. Keyed by the source ("oab", "ibge"). Platform work, of no firm.
    kind: "ref.radar_read",
    lane: "external",
    trigger: "I",
    reconciler: "worker.reconcile_radar_read",
    leaseSeconds: 180,
    maxAttempts: 3,
    backoffSeconds: [600, 3600],
  },
];
