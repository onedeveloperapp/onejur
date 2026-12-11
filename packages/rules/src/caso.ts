/**
 * The state of a case (docs/PLANO.md 4.2, rule 1; parity CA-015 to CA-018): with whom the case is, why, at which step
 * of its path and since when, and the lines of its top (what OneJur does, what it will do, what holds the case and
 * whose turn it is). One rule, the only implementation: the worker loads the facts (`worker.case_facts`), runs it and
 * stores what it decided with its version (`cases.case_state`); SQL checks only the shape of what was stored.
 *
 * Each line names its owner, a code the screen turns into words and the place where it is solved (a tab of the case
 * and a card in it). OneJur's own work is never a line of the firm's (the owner, 2026-11-03).
 */

export const CASE_RULE_VERSION = "caso-v1";

/** Where a case is before the court, set by OneJur as it advances and, as the exception, by a person. */
export const CASE_STAGES = [
  "intake",
  "documents",
  "signature",
  "drafting",
  "ready",
  "filed",
  "closed",
  "refused",
] as const;
export type CaseStage = (typeof CASE_STAGES)[number];

/** The steps of the path a person reads, from the first contact to the end. */
export const CASE_STEPS = [
  "intake",
  "documents",
  "signature",
  "drafting",
  "filing",
  "hearing",
  "judgment",
  "payment",
  "closed",
] as const;
export type CaseStep = (typeof CASE_STEPS)[number];

/** With whom the case is: the client, the firm, OneJur, the court, or nobody once it ended. */
export const HOLDERS = ["client", "firm", "platform", "court", "closed"] as const;
export type Holder = (typeof HOLDERS)[number];

/** The tabs of a case, where each line is solved. */
export const CASE_TABS = ["cliente", "documentos", "acao", "historico"] as const;
export type CaseTab = (typeof CASE_TABS)[number];

/** The client's link, as the case knows it. */
export interface LinkFacts {
  /** none: never made; open: the client may use it; ended: OneJur or the firm ended it. */
  state: "none" | "open" | "ended";
  /** When the link in force was made. */
  madeAt: string | null;
  /** When a person of the firm sent it (copied it, or opened it on their WhatsApp); null while only made. */
  sentAt: string | null;
  /** The first time the client opened it. */
  openedAt: string | null;
  /** When an open link stops opening: the case changes then, by itself. */
  expiresAt?: string | null;
}

/** What the rule reads of a case: ids and instants, never a person's words. */
export interface CaseFacts {
  stage: CaseStage;
  /** When the stage last changed. */
  stageSince: string;
  openedAt: string;
  isTest: boolean;
  /** The people the case is for (the claimants) and, of them, how many are minors. */
  authors: number;
  minors: number;
  link: LinkFacts;
  /** Set when the case ended: whether OneJur ended it and whether a person of the firm acknowledged it. */
  closed: { byOne: boolean; acknowledged: boolean } | null;
}

/** One line of the top of a case. */
export interface CaseLine {
  /** doing: OneJur does it now; will: OneJur will do it; holds: it holds the case until its owner acts. */
  kind: "doing" | "will" | "holds";
  owner: Holder;
  /** The reason, turned into words by the screen (`case.line.<code>`). */
  code: string;
  tab: CaseTab;
  /** The card of the tab where it is solved. */
  card: string;
  /** Since when, where it has an instant. */
  since: string | null;
}

export interface CaseState {
  holder: Holder;
  /** The code of the reason; a wait is `wait:<code>`. */
  why: string;
  step: CaseStep;
  stepSince: string;
  /** From when the case counts as stopped where it is, if nothing moves it. */
  stagnantAfter: string | null;
  /** The next instant at which the state changes with time alone. */
  nextChangeAt: string | null;
  flags: string[];
  lines: CaseLine[];
  /** The tabs that ask for the firm, with how many lines each. */
  tabMarks: Partial<Record<CaseTab, number>>;
  ruleVersion: string;
}

const DAY_MS = 86_400_000;
/** A case that waits for the client this long counts as stopped there. */
export const CLIENT_STALE_DAYS = 7;
/** A case that waits for the firm this long counts as stopped there. */
export const FIRM_STALE_DAYS = 3;

const plusDays = (iso: string, days: number) => new Date(Date.parse(iso) + days * DAY_MS).toISOString();

/** The step of the path a stage shows before the court reads the case. */
export function stepOf(stage: CaseStage): CaseStep {
  switch (stage) {
    case "ready":
    case "filed":
      return "filing";
    case "refused":
      return "closed";
    default:
      return stage;
  }
}

/**
 * The state of a case from its facts. `now` is given, never read: the rule has no clock of its own. The same facts
 * and instant always give the same state.
 */
export function caseState(facts: CaseFacts, now: string): CaseState {
  const flags: string[] = [];
  if (facts.isTest) flags.push("test");
  if (facts.minors > 0) flags.push("minor");
  const step = stepOf(facts.stage);
  const base = { step, stepSince: facts.stageSince, ruleVersion: CASE_RULE_VERSION, flags, nextChangeAt: null };

  if (facts.stage === "closed" || facts.stage === "refused") {
    const lines: CaseLine[] =
      facts.closed?.byOne && !facts.closed.acknowledged
        ? [
            {
              kind: "holds",
              owner: "firm",
              code: "closed_by_one",
              tab: "historico",
              card: "encerramento",
              since: facts.stageSince,
            },
          ]
        : [];
    return { ...base, holder: "closed", why: facts.stage, stagnantAfter: null, lines, tabMarks: marksOf(lines) };
  }

  const lines: CaseLine[] = [];
  let holder: Holder;
  let why: string;
  let since: string;
  if (facts.authors === 0) {
    holder = "firm";
    why = "wait:author_missing";
    since = facts.openedAt;
    lines.push({ kind: "holds", owner: "firm", code: "author_missing", tab: "cliente", card: "pessoas", since });
  } else if (facts.link.state !== "open" || (facts.link.sentAt === null && facts.link.openedAt === null)) {
    // Until OneJur writes to clients on the firm's WhatsApp, the firm sends the link it copies: a link made and not yet
    // sent is still the firm's to send.
    holder = "firm";
    why = facts.link.state === "ended" ? "wait:link_ended" : "wait:link_to_send";
    since = facts.link.state === "open" ? (facts.link.madeAt ?? facts.openedAt) : (facts.link.sentAt ?? facts.openedAt);
    lines.push({
      kind: "holds",
      owner: "firm",
      code: facts.link.state === "ended" ? "link_ended" : "link_to_send",
      tab: "cliente",
      card: "link",
      since,
    });
  } else if (facts.link.openedAt === null) {
    holder = "client";
    why = "wait:link_not_opened";
    since = facts.link.sentAt ?? facts.openedAt;
    lines.push({ kind: "holds", owner: "client", code: "link_not_opened", tab: "cliente", card: "link", since });
  } else {
    holder = "client";
    why = "wait:client_documents";
    since = facts.link.openedAt;
    lines.push({
      kind: "holds",
      owner: "client",
      code: "client_documents",
      tab: "documentos",
      card: "documentos",
      since,
    });
  }

  const stagnantAfter = plusDays(since, holder === "client" ? CLIENT_STALE_DAYS : FIRM_STALE_DAYS);
  if (Date.parse(stagnantAfter) <= Date.parse(now)) flags.push("stagnant");
  return {
    ...base,
    holder,
    why,
    stagnantAfter,
    nextChangeAt: nextOf(now, [stagnantAfter, facts.link.state === "open" ? (facts.link.expiresAt ?? null) : null]),
    lines,
    tabMarks: marksOf(lines),
  };
}

/** The soonest instant after now at which the state changes by time alone, or null. */
function nextOf(now: string, instants: readonly (string | null)[]): string | null {
  const after = instants.filter((at): at is string => at !== null && Date.parse(at) > Date.parse(now));
  return after.length === 0 ? null : after.reduce((a, b) => (Date.parse(a) <= Date.parse(b) ? a : b));
}

/** The tabs where the firm has something to do, counted. */
function marksOf(lines: readonly CaseLine[]): Partial<Record<CaseTab, number>> {
  const marks: Partial<Record<CaseTab, number>> = {};
  for (const line of lines) {
    if (line.owner === "firm" && line.kind === "holds") marks[line.tab] = (marks[line.tab] ?? 0) + 1;
  }
  return marks;
}

/** Facts as the database gives them (`worker.case_facts`), read; anything that is not a case's facts is null. */
export function caseFactsOf(raw: unknown): CaseFacts | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const stage = r.stage;
  if (typeof stage !== "string" || !(CASE_STAGES as readonly string[]).includes(stage)) return null;
  const iso = (value: unknown) => (typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value : null);
  const stageSince = iso(r.stage_since);
  const openedAt = iso(r.opened_at);
  if (!stageSince || !openedAt) return null;
  const link = (r.link && typeof r.link === "object" ? r.link : {}) as Record<string, unknown>;
  const linkState = link.state === "open" || link.state === "ended" ? link.state : "none";
  const closed = r.closed && typeof r.closed === "object" ? (r.closed as Record<string, unknown>) : null;
  const count = (value: unknown) => (typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : 0);
  return {
    stage: stage as CaseStage,
    stageSince,
    openedAt,
    isTest: r.is_test === true,
    authors: count(r.authors),
    minors: count(r.minors),
    link: {
      state: linkState,
      madeAt: iso(link.made_at),
      sentAt: iso(link.sent_at),
      openedAt: iso(link.opened_at),
      expiresAt: iso(link.expires_at),
    },
    closed: closed ? { byOne: closed.by_one === true, acknowledged: closed.acknowledged === true } : null,
  };
}
