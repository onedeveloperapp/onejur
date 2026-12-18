/**
 * The state of a case (docs/PLANO.md 4.2, rule 1; parity CA-015 to CA-018): with whom the case is, why, at which step
 * of its path and since when, and the lines of its top (what OneJur does, what it will do, what holds the case and
 * whose turn it is). One rule, the only implementation: the worker loads the facts (`worker.case_facts`), runs it and
 * stores what it decided with its version (`cases.case_state`); SQL checks only the shape of what was stored.
 *
 * Each line names its owner, a code the screen turns into words and the place where it is solved (a tab of the case
 * and a card in it). OneJur's own work is never a line of the firm's (the owner, 2026-11-03).
 */

export const CASE_RULE_VERSION = "caso-v4";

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

/** The tabs of a case, in the order of its way, where each line is solved (app-ux.md, "The case in tabs"). */
export const CASE_TABS = ["cliente", "documentos", "acao", "processo", "dinheiro", "historico"] as const;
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
  /**
   * Whether OneJur writes the link on the firm's WhatsApp to a claimant who never had one (parity AT-047), or why not:
   * sending (the client's conversation is inside its 24 hours), on_message (OneJur writes it once the client writes),
   * no_whatsapp (the firm has no number connected), by_person (the firm asks a person to send it), no_phone (no
   * claimant has a WhatsApp), stopped (the client wrote SAIR), with_person (a person of the firm holds the
   * conversation). Absent for facts read before it existed: no_whatsapp.
   */
  byOne?: LinkByOne;
}

export const LINK_BY_ONE = [
  "sending",
  "on_message",
  "no_whatsapp",
  "by_person",
  "no_phone",
  "stopped",
  "with_person",
] as const;
export type LinkByOne = (typeof LINK_BY_ONE)[number];

/** What the case asks of its client, counted by where it stands (parity CA-037). */
export interface NeedsFacts {
  total: number;
  /** Essential documents still owed (never sent, refused, or on their way). */
  essentialOwed: number;
  /** Documents that are not essential, still owed: waited for until `dispensableUntil`, then the case goes on. */
  dispensableOwed: number;
  /** Documents OneJur is checking. */
  checking: number;
  /** Documents whose check waits for a person of the firm. */
  toDecide: number;
  /** Documents whose check could not be done: a person looks at them. */
  failed: number;
  /** Since when the oldest owed document is owed (or was refused). */
  owedSince: string | null;
  /** Since when the oldest document waits for a person. */
  decideSince: string | null;
  /** Until when a document that is not essential is waited for; null before the client opened the link. */
  dispensableUntil: string | null;
}

export const NO_NEEDS: NeedsFacts = {
  total: 0,
  essentialOwed: 0,
  dispensableOwed: 0,
  checking: 0,
  toDecide: 0,
  failed: 0,
  owedSince: null,
  decideSince: null,
  dispensableUntil: null,
};

/** The papers the client signs, counted by where they stand (parity CA-047); a cancelled one counts in none. */
export interface PapersFacts {
  total: number;
  issuing: number;
  /** Waiting for a fact the record lacks: the firm gives it. */
  incomplete: number;
  failed: number;
  issued: number;
  /** Since when the oldest paper waits for the firm (incomplete or failed). */
  heldSince: string | null;
  /**
   * The issued ones by their newest request to sign the version they are at (parity CA-049): none yet, reserved,
   * open at the provider, signed, ended by the client or a person (refused, expired, cancelled), or stuck (no answer
   * when sent, or refused by the provider). Optional for facts read before the signatures existed: none.
   */
  toSend?: number;
  sending?: number;
  signing?: number;
  signed?: number;
  ended?: number;
  stuck?: number;
  signingSince?: string | null;
  endedSince?: string | null;
  /** Whether the firm has a signature account connected, and whether OneJur sends the papers alone. */
  account?: boolean;
  sendAuto?: boolean;
}

export const NO_PAPERS: PapersFacts = { total: 0, issuing: 0, incomplete: 0, failed: 0, issued: 0, heldSince: null };

/**
 * The client's account of what happened and the order of its facts (parity CA-030, CA-031): how many accounts came,
 * how many are being transcribed, are ready or could not be transcribed; where the order OneJur writes from them stands
 * (none yet, being written, waiting for a person of the firm to check it, ready, failed, or refused by the firm); and
 * whether the client confirmed it or said something is wrong. It comes after the papers are signed (CA-048).
 */
export interface AccountFacts {
  total: number;
  transcribing: number;
  ready: number;
  failed: number;
  order: "none" | "ordering" | "to_approve" | "ready" | "failed" | "rejected";
  clientAnswer: "confirmed" | "contested" | null;
  /** Since when the order stands where it is. */
  since: string | null;
  /** Questions about what the account lacks that the client has not answered yet (CA-032). */
  questionsOpen?: number;
  /** The account still lacks something past the rounds of questions: a sócio or an advogado goes on or completes it. */
  unanswered?: boolean;
}

export const NO_ACCOUNT: AccountFacts = {
  total: 0,
  transcribing: 0,
  ready: 0,
  failed: 0,
  order: "none",
  clientAnswer: null,
  since: null,
};

/**
 * The case's lawsuit and its petition (parity TB-016, IA-032 to IA-039): how many lawsuits are planned, how many wait
 * for a person to confirm the plan, how many lack the opposing party; where the petition stands, and since when.
 */
export interface LawsuitFacts {
  planned: number;
  toConfirm: number;
  noOpponent: number;
  piece: "none" | "writing" | "review" | "approved" | "issue_missing" | "issued" | "failed" | "discarded";
  pieceSince: string | null;
}

export const NO_LAWSUIT: LawsuitFacts = { planned: 0, toConfirm: 0, noOpponent: 0, piece: "none", pieceSince: null };

/**
 * The filing of the case's lawsuits once their petition is issued (parity TB-072, TB-085, TB-092 to TB-097): lawsuits
 * whose package nobody asked yet and whether OneJur asks it alone (request_package); packages being built or checked,
 * that failed, that something holds, whose files wait for a lawyer's signature, ready; and their newest filing:
 * OneJur filing it, waiting for the court's code, for the lawyer's confirmation of OneJur's first filing at a system,
 * stopped, sent with no answer read, or refused by the court.
 */
export interface FilingFacts {
  toRequest: number;
  alone: boolean;
  building: number;
  checking: number;
  failed: number;
  held: number;
  toSign: number;
  ready: number;
  running: number;
  code: number;
  confirm: number;
  stopped: number;
  unknown: number;
  refused: number;
  /** Since when the newest package or filing stands where it is. */
  since: string | null;
}

export const NO_FILING: FilingFacts = {
  toRequest: 0,
  alone: false,
  building: 0,
  checking: 0,
  failed: 0,
  held: 0,
  toSign: 0,
  ready: 0,
  running: 0,
  code: 0,
  confirm: 0,
  stopped: 0,
  unknown: 0,
  refused: 0,
  since: null,
};

/**
 * What the lawsuits in court ask (parity TB-032, TB-046, TB-049; caso-4 of the review): publications whose awareness
 * the firm owes, deadlines OneJur counts, that wait for a person to confirm, and open ones with the soonest day; the
 * hearings ahead (the next one's start, those whose client OneJur could not tell, those with nobody going) and those
 * past with no word of what they gave.
 */
export interface CourtFacts {
  ackOwed: number;
  ackSince: string | null;
  counting: number;
  toConfirm: number;
  toConfirmSince: string | null;
  open: number;
  nextDue: string | null;
  nextHearing: string | null;
  unnotified: number;
  noAttendee: number;
  unreported: number;
  unreportedSince: string | null;
  /**
   * What the lawsuits show of the court's side of the way (caso-v3; parity CA-015, ONE's `courtStep`): the latest
   * hearing held, the first decision published that was said to be the judgment, and the first publication of a
   * payment. Optional for facts read before caso-v3: none.
   */
  heldAt?: string | null;
  decidedAt?: string | null;
  paidAt?: string | null;
}

export const NO_COURT: CourtFacts = {
  ackOwed: 0,
  ackSince: null,
  counting: 0,
  toConfirm: 0,
  toConfirmSince: null,
  open: 0,
  nextDue: null,
  nextHearing: null,
  unnotified: 0,
  noAttendee: 0,
  unreported: 0,
  unreportedSince: null,
};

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
  needs: NeedsFacts;
  /** Optional for facts read before the papers existed: none. */
  papers?: PapersFacts;
  /** Optional for facts read before the account existed: none. */
  account?: AccountFacts;
  /** Optional for facts read before the lawsuit existed: none. */
  lawsuit?: LawsuitFacts;
  /** Optional for facts read before the filing was read by the rule: none. */
  filing?: FilingFacts;
  /** Optional for facts read before the court was read by the rule: none. */
  court?: CourtFacts;
  /** Set when the case ended: whether OneJur ended it and whether a person of the firm acknowledged it. */
  closed: { byOne: boolean; acknowledged: boolean } | null;
}

/** One line of the top of a case. */
export interface CaseLine {
  /**
   * doing: OneJur does it now; will: OneJur will do it next, said apart and never whose turn it is; holds: it holds the
   * case until its owner acts.
   */
  kind: "doing" | "will" | "holds";
  owner: Holder;
  /** The reason, turned into words by the screen (`case.line.<code>`). */
  code: string;
  tab: CaseTab;
  /** The card of the tab where it is solved. */
  card: string;
  /** Since when, where it has an instant. */
  since: string | null;
  /** When it falls due (a deadline's day, a hearing's start), where it has one. */
  due?: string | null;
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

/**
 * The step a case in court is at, by what its lawsuits show (caso-v3; ONE's `courtStep`): the hearing while none was
 * held or while another one is set ahead, then the judgment, then the payment once a decision said to be the judgment
 * was published, then closing the case once a payment was published. Since when stays the day the case went to court:
 * the board and the cuts count a case in court from it.
 */
export function courtStepOf(court: CourtFacts): CaseStep {
  if (court.paidAt) return "closed";
  if (court.decidedAt) return "payment";
  if (court.heldAt && !court.nextHearing) return "judgment";
  return "hearing";
}

/** The step of the path a stage shows before the court reads the case (a case in court: `courtStepOf`). */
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
              tab: "processo",
              card: "encerramento",
              since: facts.stageSince,
            },
          ]
        : [];
    return { ...base, holder: "closed", why: facts.stage, stagnantAfter: null, lines, tabMarks: marksOf(lines) };
  }
  const needs = facts.needs;
  const nowMs = Date.parse(now);
  const later = (a: string | null, b: string | null) =>
    a === null ? b : b === null ? a : Date.parse(a) >= Date.parse(b) ? a : b;
  // A document that is not essential holds the case while it is waited for: before the client opened the link, and
  // until its days end after that.
  const dispensableWaits =
    needs.dispensableOwed > 0 && (needs.dispensableUntil === null || Date.parse(needs.dispensableUntil) > nowMs);
  const docsOwed = needs.essentialOwed > 0 || dispensableWaits;

  // A lawsuit already in court (filed by the firm, or brought by the import of a portfolio): the court has it, never
  // counted as the case stopped; what its lawsuits ask is a line each, with its owner (caso-4 of the review): a
  // publication's awareness, a deadline to confirm or to meet, a hearing whose client OneJur could not tell, with
  // nobody going or with no word of what it gave, and what the client still owes.
  if (facts.stage === "filed") {
    const lines = [...courtLines(facts.court ?? NO_COURT), ...documentLines(needs)];
    if (docsOwed) {
      const wait = linkWait(facts, true);
      lines.push(
        wait?.line ?? {
          kind: "holds",
          owner: "client",
          code: needs.essentialOwed > 0 ? "client_documents" : "client_dispensable",
          tab: "documentos",
          card: "documentos",
          since: later(facts.link.openedAt, needs.owedSince),
        },
      );
    }
    const court = facts.court ?? NO_COURT;
    return {
      ...base,
      step: courtStepOf(court),
      holder: "court",
      why: "in_court",
      stagnantAfter: null,
      // A hearing that passes asks what it gave: the state is read again at its start.
      nextChangeAt: nextOf(now, [court.nextHearing]),
      lines,
      tabMarks: marksOf(lines),
    };
  }

  const lines: CaseLine[] = [];
  const papers = facts.papers ?? NO_PAPERS;
  const account = facts.account ?? NO_ACCOUNT;
  const papersSigned = papers.issued > 0 && (papers.signed ?? 0) >= papers.issued;
  // Once the papers are signed, the client tells what happened (CA-048): with no account yet, the client owes it.
  const accountOwed = !docsOwed && papersSigned && account.total === 0;
  const clientOwes = docsOwed || accountOwed;
  const linkHold = linkWait(facts, clientOwes);

  lines.push(...documentLines(needs));

  let holder: Holder;
  let why: string;
  let since: string;
  // The step of the path before the court follows what holds the case now (caso-v4); a case with nobody to act for
  // keeps the step of its stage.
  let at: CaseStep = stepOf(facts.stage);
  if (facts.authors === 0) {
    holder = "firm";
    why = "wait:author_missing";
    since = facts.openedAt;
    lines.unshift({ kind: "holds", owner: "firm", code: "author_missing", tab: "cliente", card: "pessoas", since });
  } else if (linkHold) {
    at = docsOwed ? "documents" : "drafting";
    // The link the client needs is OneJur's to write on the firm's WhatsApp (caso-1 of the review), or the firm's to
    // send, with why OneJur cannot.
    const wait = linkHold;
    holder = wait.holder;
    why = wait.why;
    since = wait.line.since ?? facts.openedAt;
    if (wait.line.kind === "doing") lines.push(wait.line);
    else lines.unshift(wait.line);
  } else if (clientOwes && facts.link.openedAt === null) {
    at = docsOwed ? "documents" : "drafting";
    holder = "client";
    why = "wait:link_not_opened";
    since = facts.link.sentAt ?? facts.openedAt;
    lines.unshift({ kind: "holds", owner: "client", code: "link_not_opened", tab: "cliente", card: "link", since });
  } else if (accountOwed) {
    at = "drafting";
    holder = "client";
    why = "wait:client_account";
    since = later(facts.link.openedAt, facts.stageSince) ?? facts.openedAt;
    lines.unshift({ kind: "holds", owner: "client", code: "client_account", tab: "cliente", card: "relato", since });
  } else if (clientOwes) {
    at = "documents";
    holder = "client";
    const essential = needs.essentialOwed > 0;
    why = essential ? "wait:client_documents" : "wait:client_dispensable";
    since = later(facts.link.openedAt, needs.owedSince) ?? facts.openedAt;
    lines.unshift({
      kind: "holds",
      owner: "client",
      code: essential ? "client_documents" : "client_dispensable",
      tab: "documentos",
      card: "documentos",
      since,
    });
  } else if (needs.toDecide > 0 || needs.failed > 0) {
    at = "documents";
    holder = "firm";
    why = "wait:documents_to_decide";
    since = needs.decideSince ?? facts.stageSince;
  } else if (needs.checking > 0) {
    at = "documents";
    holder = "platform";
    why = "documents_checking";
    since = facts.stageSince;
  } else if (papers.incomplete > 0 || papers.failed > 0) {
    at = "signature";
    // A paper the client signs waits for the firm: a fact the record lacks, or an issue that failed.
    const incomplete = papers.incomplete > 0;
    holder = "firm";
    why = incomplete ? "wait:paper_incomplete" : "wait:paper_failed";
    since = papers.heldSince ?? facts.stageSince;
    lines.unshift({
      kind: "holds",
      owner: "firm",
      code: incomplete ? "paper_incomplete" : "paper_failed",
      tab: "documentos",
      card: "papeis",
      since,
    });
  } else if (papers.issuing > 0) {
    at = "signature";
    holder = "platform";
    why = "papers_issuing";
    since = facts.stageSince;
    lines.push({
      kind: "doing",
      owner: "platform",
      code: "papers_issuing",
      tab: "documentos",
      card: "papeis",
      since: null,
    });
  } else if ((papers.ended ?? 0) > 0 || (papers.stuck ?? 0) > 0) {
    at = "signature";
    // A request to sign ended (the client refused, its days passed, a person cancelled it) or got stuck (no answer
    // when sent, or the provider refused it): a person decides whether to send it again.
    const stuck = (papers.stuck ?? 0) > 0;
    holder = "firm";
    why = stuck ? "wait:signature_stuck" : "wait:signature_ended";
    since = papers.endedSince ?? facts.stageSince;
    lines.unshift({
      kind: "holds",
      owner: "firm",
      code: stuck ? "signature_stuck" : "signature_ended",
      tab: "documentos",
      card: "papeis",
      since,
    });
  } else if ((papers.toSend ?? 0) > 0 && (!papers.account || !papers.sendAuto)) {
    at = "signature";
    // An issued paper waits to be sent: with no signature account the firm connects one; where the firm asks a person
    // to send, a person sends it.
    holder = "firm";
    why = papers.account ? "wait:signature_to_send" : "wait:signature_account";
    since = facts.stageSince;
    lines.unshift({
      kind: "holds",
      owner: "firm",
      code: papers.account ? "signature_to_send" : "signature_account",
      tab: "documentos",
      card: "papeis",
      since,
    });
  } else if ((papers.toSend ?? 0) > 0 || (papers.sending ?? 0) > 0) {
    at = "signature";
    holder = "platform";
    why = "papers_sending";
    since = facts.stageSince;
    lines.push({
      kind: "doing",
      owner: "platform",
      code: "papers_sending",
      tab: "documentos",
      card: "papeis",
      since: null,
    });
  } else if ((papers.signing ?? 0) > 0) {
    at = "signature";
    // The client signs at the provider, by the address on their link.
    holder = "client";
    why = "wait:client_signature";
    since = papers.signingSince ?? facts.stageSince;
    lines.unshift({
      kind: "holds",
      owner: "client",
      code: "client_signature",
      tab: "documentos",
      card: "papeis",
      since,
    });
  } else if (papersSigned && (account.transcribing > 0 || account.order === "ordering" || account.order === "none")) {
    at = "drafting";
    // The account came: OneJur transcribes it and puts its facts in order.
    holder = "platform";
    why = "account_ordering";
    since = account.since ?? facts.stageSince;
    lines.push({ kind: "doing", owner: "platform", code: "account_ordering", tab: "cliente", card: "relato", since });
  } else if (papersSigned && account.order === "to_approve") {
    at = "drafting";
    holder = "firm";
    why = "wait:account_to_approve";
    since = account.since ?? facts.stageSince;
    lines.unshift({ kind: "holds", owner: "firm", code: "account_to_approve", tab: "cliente", card: "relato", since });
  } else if (papersSigned && (account.order === "failed" || account.order === "rejected")) {
    at = "drafting";
    holder = "firm";
    why = account.order === "failed" ? "wait:account_failed" : "wait:account_rejected";
    since = account.since ?? facts.stageSince;
    lines.unshift({
      kind: "holds",
      owner: "firm",
      code: account.order === "failed" ? "account_failed" : "account_rejected",
      tab: "cliente",
      card: "relato",
      since,
    });
  } else if (papersSigned && (account.questionsOpen ?? 0) > 0) {
    at = "drafting";
    // The order says what the account lacks: the client answers it on the link (or a person of the firm for them).
    holder = "client";
    why = "wait:client_answers";
    since = account.since ?? facts.stageSince;
    lines.unshift({ kind: "holds", owner: "client", code: "client_answers", tab: "cliente", card: "relato", since });
  } else if (papersSigned && account.unanswered === true) {
    at = "drafting";
    holder = "firm";
    why = "wait:account_unanswered";
    since = account.since ?? facts.stageSince;
    lines.unshift({ kind: "holds", owner: "firm", code: "account_unanswered", tab: "cliente", card: "relato", since });
  } else if (papersSigned && account.clientAnswer === "contested") {
    at = "drafting";
    // The client said the order is wrong past the rounds the firm allows: a person of the firm reads what they said.
    holder = "firm";
    why = "wait:order_contested";
    since = account.since ?? facts.stageSince;
    lines.unshift({ kind: "holds", owner: "firm", code: "order_contested", tab: "cliente", card: "relato", since });
  } else if (papersSigned && account.clientAnswer === null && facts.link.state === "open") {
    at = "drafting";
    // The order is ready: the client confirms it, or says what is wrong, on the link.
    holder = "client";
    why = "wait:client_confirms_order";
    since = account.since ?? facts.stageSince;
    lines.unshift({
      kind: "holds",
      owner: "client",
      code: "client_confirms_order",
      tab: "cliente",
      card: "relato",
      since,
    });
  } else if (papersSigned) {
    // Every paper is signed and the account is in order: the lawsuit, then its petition, are OneJur's (TB-016, IA-032).
    const lawsuit = facts.lawsuit ?? NO_LAWSUIT;
    at = lawsuit.piece === "issued" ? "filing" : "drafting";
    const pieceSince = lawsuit.pieceSince ?? facts.stageSince;
    const step: Step =
      lawsuit.toConfirm > 0
        ? { kind: "holds", code: "lawsuit_to_confirm", card: "processos", at: facts.stageSince }
        : lawsuit.planned > 0 && lawsuit.noOpponent > 0 && lawsuit.piece === "none"
          ? { kind: "holds", code: "lawsuit_opponent", card: "processos", at: facts.stageSince }
          : lawsuit.piece === "review"
            ? { kind: "holds", code: "piece_review", card: "pecas", at: pieceSince }
            : lawsuit.piece === "failed" || lawsuit.piece === "discarded"
              ? { kind: "holds", code: `piece_${lawsuit.piece}`, card: "pecas", at: pieceSince }
              : lawsuit.piece === "issue_missing"
                ? { kind: "holds", code: "piece_issue_missing", card: "pecas", at: pieceSince }
                : lawsuit.piece === "writing"
                  ? { kind: "doing", code: "piece_writing", card: "pecas", at: pieceSince }
                  : lawsuit.piece === "approved"
                    ? { kind: "doing", code: "piece_issuing", card: "pecas", at: pieceSince }
                    : lawsuit.piece === "issued"
                      ? filingStep(facts.filing ?? NO_FILING, facts.stageSince)
                      : lawsuit.planned > 0
                        ? { kind: "will", code: "piece_next", card: "pecas", at: facts.stageSince }
                        : { kind: "will", code: "lawsuit_next", card: "processos", at: facts.stageSince };
    if (step.kind === "holds") {
      holder = "firm";
      why = `wait:${step.code}`;
      since = step.at;
      lines.unshift({ kind: "holds", owner: "firm", code: step.code, tab: "acao", card: step.card, since: step.at });
    } else {
      // OneJur's own step, now or next: a "will" line is said apart on the screen and never holds the screen.
      holder = "platform";
      why = step.code;
      since = step.at;
      lines.push({
        kind: step.kind,
        owner: "platform",
        code: step.code,
        tab: "acao",
        card: step.card,
        since: step.kind === "doing" ? step.at : null,
      });
    }
  } else if (papers.issued > 0) {
    at = "signature";
    // The papers are issued: sending them to be signed is OneJur's next step.
    holder = "platform";
    why = "papers_issued";
    since = facts.stageSince;
    lines.push({
      kind: "will",
      owner: "platform",
      code: "signature_next",
      tab: "documentos",
      card: "papeis",
      since: null,
    });
  } else {
    // Every document is settled: the papers the client signs are next.
    at = "signature";
    // Everything the case asks is settled: what comes next is OneJur's (the papers the client signs).
    holder = "platform";
    why = "documents_done";
    since = facts.stageSince;
    lines.push({
      kind: "will",
      owner: "platform",
      code: "papers_next",
      tab: "documentos",
      card: "documentos",
      since: null,
    });
  }

  const stagnantAfter = plusDays(since, holder === "client" ? CLIENT_STALE_DAYS : FIRM_STALE_DAYS);
  if (Date.parse(stagnantAfter) <= nowMs) flags.push("stagnant");
  return {
    ...base,
    step: at,
    // Since when the step stands: the stage's day while the step is the stage's own, else since what holds it now.
    stepSince: at === base.step ? facts.stageSince : since,
    holder,
    why,
    stagnantAfter,
    nextChangeAt: nextOf(now, [
      stagnantAfter,
      facts.link.state === "open" ? (facts.link.expiresAt ?? null) : null,
      dispensableWaits ? needs.dispensableUntil : null,
    ]),
    lines,
    tabMarks: marksOf(lines),
  };
}

interface Step {
  kind: "doing" | "will" | "holds";
  code: string;
  card: string;
  at: string;
}

/**
 * Where the filing of an issued petition stands, read from its package and its newest filing (caso-5 of the review):
 * whoever acts has the turn, the lawyer for what only they do (approve the batch, type the court's code, confirm
 * OneJur's first filing at a system, check a filing whose answer was not read, file by hand), OneJur while it builds,
 * checks or files; "the filing comes next" only while nothing of it exists yet and OneJur asks the package alone.
 */
function filingStep(f: FilingFacts, stageSince: string): Step {
  const at = f.since ?? stageSince;
  const holds = (code: string): Step => ({ kind: "holds", code, card: "protocolo", at });
  if (f.unknown > 0) return holds("filing_unknown");
  if (f.confirm > 0) return holds("filing_confirm");
  if (f.code > 0) return holds("filing_code");
  if (f.stopped > 0) return holds("filing_stopped");
  if (f.refused > 0) return holds("filing_refused");
  if (f.failed > 0) return holds("package_failed");
  if (f.held > 0) return holds("package_held");
  if (f.toSign > 0) return holds("package_sign");
  if (f.ready > 0) return holds("filing_ready");
  if (f.running > 0) return { kind: "doing", code: "filing_running", card: "protocolo", at };
  if (f.building > 0 || f.checking > 0) return { kind: "doing", code: "package_building", card: "protocolo", at };
  if (f.toRequest > 0 && !f.alone) return holds("package_request");
  return { kind: "will", code: "filing_next", card: "protocolo", at: stageSince };
}

/**
 * The link the client needs to send what they owe, when it is not with them yet (caso-1 of the review): OneJur's to
 * write on the firm's WhatsApp to a claimant who never had one (now, or once the client writes), else the firm's to
 * send, with why OneJur cannot; a link made and not yet sent, or ended, is the firm's. Null when the client has the
 * link (sent or opened).
 */
function linkWait(facts: CaseFacts, clientOwes: boolean): { holder: Holder; why: string; line: CaseLine } | null {
  const link = facts.link;
  if (!clientOwes || (link.state === "open" && (link.sentAt !== null || link.openedAt !== null))) return null;
  const byOne = link.byOne ?? "no_whatsapp";
  if (link.state === "none" && (byOne === "sending" || byOne === "on_message")) {
    const line: CaseLine = {
      kind: byOne === "sending" ? "doing" : "holds",
      owner: "platform",
      code: byOne === "sending" ? "link_sending" : "link_on_message",
      tab: "cliente",
      card: "link",
      since: facts.openedAt,
    };
    return { holder: "platform", why: byOne === "sending" ? "link_sending" : "wait:link_on_message", line };
  }
  const since = link.state === "open" ? (link.madeAt ?? facts.openedAt) : (link.sentAt ?? facts.openedAt);
  const code =
    link.state === "ended"
      ? "link_ended"
      : link.state === "open" || byOne === "no_whatsapp"
        ? "link_to_send"
        : `link_to_send_${byOne}`;
  return {
    holder: "firm",
    why: link.state === "ended" ? "wait:link_ended" : "wait:link_to_send",
    line: { kind: "holds", owner: "firm", code, tab: "cliente", card: "link", since },
  };
}

/** The documents a person of the firm decides, and those OneJur checks now. */
function documentLines(needs: NeedsFacts): CaseLine[] {
  const lines: CaseLine[] = [];
  if (needs.toDecide > 0) {
    lines.push({
      kind: "holds",
      owner: "firm",
      code: "documents_to_decide",
      tab: "documentos",
      card: "documentos",
      since: needs.decideSince,
    });
  }
  if (needs.failed > 0) {
    lines.push({
      kind: "holds",
      owner: "firm",
      code: "document_check_failed",
      tab: "documentos",
      card: "documentos",
      since: null,
    });
  }
  if (needs.checking > 0) {
    lines.push({
      kind: "doing",
      owner: "platform",
      code: "documents_checking",
      tab: "documentos",
      card: "documentos",
      since: null,
    });
  }
  return lines;
}

/** What the lawsuits in court ask of the firm, and what OneJur does there now, a line each (caso-4 of the review). */
function courtLines(court: CourtFacts): CaseLine[] {
  const lines: CaseLine[] = [];
  const firm = (code: string, card: string, since: string | null, due: string | null = null) =>
    lines.push({ kind: "holds", owner: "firm", code, tab: "processo", card, since, due });
  if (court.unnotified > 0) firm("hearing_client_unnotified", "audiencias", null, court.nextHearing);
  if (court.ackOwed > 0) firm("publication_ack", "publicacoes", court.ackSince);
  if (court.toConfirm > 0) firm("deadline_to_confirm", "prazos", court.toConfirmSince);
  if (court.open > 0) firm("deadline_open", "prazos", null, court.nextDue);
  if (court.noAttendee > 0) firm("hearing_no_attendee", "audiencias", null, court.nextHearing);
  if (court.unreported > 0) firm("hearing_unreported", "audiencias", court.unreportedSince);
  if (court.counting > 0) {
    lines.push({
      kind: "doing",
      owner: "platform",
      code: "deadline_counting",
      tab: "processo",
      card: "prazos",
      since: null,
    });
  }
  return lines;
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
      byOne: (LINK_BY_ONE as readonly unknown[]).includes(link.by_one) ? (link.by_one as LinkByOne) : "no_whatsapp",
    },
    needs: needsOf(r.needs, iso, count),
    papers: papersOf(r.papers, iso, count),
    account: accountOf(r.account, iso, count),
    lawsuit: lawsuitOf(r.lawsuit, iso, count),
    filing: filingOf(r.filing, iso, count),
    court: courtOf(r.court, iso, count),
    closed: closed ? { byOne: closed.by_one === true, acknowledged: closed.acknowledged === true } : null,
  };
}

function filingOf(
  raw: unknown,
  iso: (value: unknown) => string | null,
  count: (value: unknown) => number,
): FilingFacts {
  if (!raw || typeof raw !== "object") return NO_FILING;
  const f = raw as Record<string, unknown>;
  return {
    toRequest: count(f.to_request),
    alone: f.alone === true,
    building: count(f.building),
    checking: count(f.checking),
    failed: count(f.failed),
    held: count(f.held),
    toSign: count(f.to_sign),
    ready: count(f.ready),
    running: count(f.running),
    code: count(f.code),
    confirm: count(f.confirm),
    stopped: count(f.stopped),
    unknown: count(f.unknown),
    refused: count(f.refused),
    since: iso(f.since),
  };
}

function courtOf(raw: unknown, iso: (value: unknown) => string | null, count: (value: unknown) => number): CourtFacts {
  if (!raw || typeof raw !== "object") return NO_COURT;
  const c = raw as Record<string, unknown>;
  const day = (value: unknown) => (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(value) ? value : null);
  return {
    ackOwed: count(c.ack_owed),
    ackSince: iso(c.ack_since),
    counting: count(c.counting),
    toConfirm: count(c.to_confirm),
    toConfirmSince: iso(c.to_confirm_since),
    open: count(c.open),
    nextDue: day(c.next_due),
    nextHearing: iso(c.next_hearing),
    unnotified: count(c.unnotified),
    noAttendee: count(c.no_attendee),
    unreported: count(c.unreported),
    unreportedSince: iso(c.unreported_since),
    heldAt: iso(c.held_at),
    decidedAt: iso(c.decided_at),
    paidAt: iso(c.paid_at),
  };
}

const PIECE_STATES: readonly LawsuitFacts["piece"][] = [
  "none",
  "writing",
  "review",
  "approved",
  "issue_missing",
  "issued",
  "failed",
  "discarded",
];

function lawsuitOf(
  raw: unknown,
  iso: (value: unknown) => string | null,
  count: (value: unknown) => number,
): LawsuitFacts {
  if (!raw || typeof raw !== "object") return NO_LAWSUIT;
  const r = raw as Record<string, unknown>;
  const piece = PIECE_STATES.find((state) => state === r.piece) ?? "none";
  return {
    planned: count(r.planned),
    toConfirm: count(r.to_confirm),
    noOpponent: count(r.no_opponent),
    piece,
    pieceSince: iso(r.piece_since),
  };
}

const ORDER_STATES: readonly AccountFacts["order"][] = [
  "none",
  "ordering",
  "to_approve",
  "ready",
  "failed",
  "rejected",
];

function accountOf(
  raw: unknown,
  iso: (value: unknown) => string | null,
  count: (value: unknown) => number,
): AccountFacts {
  if (!raw || typeof raw !== "object") return NO_ACCOUNT;
  const a = raw as Record<string, unknown>;
  const order = (ORDER_STATES as readonly unknown[]).includes(a.order) ? (a.order as AccountFacts["order"]) : "none";
  return {
    total: count(a.total),
    transcribing: count(a.transcribing),
    ready: count(a.ready),
    failed: count(a.failed),
    order,
    clientAnswer: a.client_answer === "confirmed" || a.client_answer === "contested" ? a.client_answer : null,
    since: iso(a.since),
    questionsOpen: count(a.questions_open),
    unanswered: a.unanswered === true,
  };
}

function papersOf(
  raw: unknown,
  iso: (value: unknown) => string | null,
  count: (value: unknown) => number,
): PapersFacts {
  if (!raw || typeof raw !== "object") return NO_PAPERS;
  const p = raw as Record<string, unknown>;
  return {
    total: count(p.total),
    issuing: count(p.issuing),
    incomplete: count(p.incomplete),
    failed: count(p.failed),
    issued: count(p.issued),
    heldSince: iso(p.held_since),
    toSend: count(p.to_send),
    sending: count(p.sending),
    signing: count(p.signing),
    signed: count(p.signed),
    ended: count(p.ended),
    stuck: count(p.stuck),
    signingSince: iso(p.signing_since),
    endedSince: iso(p.ended_since),
    account: p.account === true,
    sendAuto: p.send_auto === true,
  };
}

function needsOf(raw: unknown, iso: (value: unknown) => string | null, count: (value: unknown) => number): NeedsFacts {
  if (!raw || typeof raw !== "object") return NO_NEEDS;
  const n = raw as Record<string, unknown>;
  return {
    total: count(n.total),
    essentialOwed: count(n.essential_owed),
    dispensableOwed: count(n.dispensable_owed),
    checking: count(n.checking),
    toDecide: count(n.to_decide),
    failed: count(n.failed),
    owedSince: iso(n.owed_since),
    decideSince: iso(n.decide_since),
    dispensableUntil: iso(n.dispensable_until),
  };
}
