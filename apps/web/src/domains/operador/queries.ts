// The operator's reads (docs/PLANO.md 4.2, "O operador"): in the operator's transaction, through admin, which refuses
// anyone who is not an operator at aal2. The account of a firm and its counts, never its content (D43).
import { refusalCode } from "../../infra/action.ts";
import { operatorRead, type Claims, type Viewer } from "../../infra/db.ts";
import type { JobsConsole, RetentionClass } from "./views/jobs.ts";
import type { UsageDay } from "./views/usage.ts";

export interface FoundingInvitation {
  id: string;
  email: string;
  firm_name: string;
  state: "open" | "used" | "revoked" | "expired";
  created_at: Date;
  expires_at: Date;
  firm_id: string | null;
}

/** The invitations to found a firm, newest first, with who reads. */
export async function readFoundingInvitations(
  claims: Claims,
): Promise<{ viewer: Viewer; invitations: FoundingInvitation[] }> {
  const { viewer, results } = await operatorRead(
    claims,
    (tx) => [tx<FoundingInvitation[]>`select * from admin.founding_invitations()`] as const,
  );
  return { viewer, invitations: results[0] };
}

/** The tiles and filters of the list of firms (parity OP-005), past due opened by the overview's warning (OP-004). */
export const FIRM_FILTERS = [
  "all",
  "courtesy",
  "subscription",
  "past_due",
  "ending",
  "suspended",
  "idle",
  "test",
  "stand_ins",
] as const;
export type FirmFilter = (typeof FIRM_FILTERS)[number];

export interface FirmRow {
  id: string;
  name: string;
  created_at: string;
  owner_name: string | null;
  owner_email: string | null;
  people: number;
  lawyers: number;
  open_invitations: number;
  last_sign_in_at: string | null;
  plan_name: string | null;
  source: "founding" | "courtesy" | "subscription" | null;
  valid_until: string | null;
  modules: string[];
  idle: boolean;
  test: boolean;
  /** The operator keeps its simulators on (the user, 2026-12-16). */
  stand_ins: boolean;
  /** Its subscription's charge failed. */
  past_due: boolean;
  /** The firm scheduled the end of its subscription. */
  ending: boolean;
  /** The operator suspended its subscription (parity OP-032). */
  suspended: boolean;
  /** What its subscription charges in each cycle, or null with none paid. */
  value_cents: number | null;
  cycle: "monthly" | "yearly" | null;
  paid_through: string | null;
  cancel_at: string | null;
  /** What the firm paid OneJur in all; a rehearsal counts nothing. */
  received_cents: number;
}

export interface FirmsPage {
  totals: Record<FirmFilter, number>;
  matching: number;
  page: number;
  size: number;
  rows: FirmRow[];
}

export const ACCOUNT_FILTERS = ["all", "waiting", "never", "operators"] as const;
export type AccountFilter = (typeof ACCOUNT_FILTERS)[number];

export interface AccountRow {
  user_id: string;
  name: string | null;
  email: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  confirmed: boolean;
  banned_until: string | null;
  provider: string;
  factors: number;
  operator: boolean;
  invitations: number;
  /** The operator who reads. */
  me: boolean;
}

export interface AccountsPage {
  totals: Record<AccountFilter, number>;
  matching: number;
  page: number;
  size: number;
  rows: AccountRow[];
}

/** A page of the accounts with no firm (parity OP-006), with the tiles that count what each filter lists. */
export async function readAccounts(
  claims: Claims,
  query: { filter: AccountFilter; search: string; page: number },
): Promise<{ viewer: Viewer; accounts: AccountsPage }> {
  const { viewer, results } = await operatorRead(
    claims,
    (tx) =>
      [
        tx<{ accounts: AccountsPage }[]>`
          select admin.accounts(${query.filter}, ${query.search}, ${query.page}) as accounts`,
      ] as const,
  );
  return { viewer, accounts: results[0][0]!.accounts };
}

/** A page of the list of firms, with the tiles that count what each filter lists (parity OP-005). */
export async function readFirms(
  claims: Claims,
  query: { filter: FirmFilter; search: string; page: number },
): Promise<{ viewer: Viewer; firms: FirmsPage }> {
  const { viewer, results } = await operatorRead(
    claims,
    (tx) =>
      [
        tx<{ firms: FirmsPage }[]>`select admin.firms(${query.filter}, ${query.search}, ${query.page}) as firms`,
      ] as const,
  );
  return { viewer, firms: results[0][0]!.firms };
}

export interface FirmPerson {
  user_id: string;
  name: string | null;
  email: string | null;
  role: "owner" | "admin" | "member";
  function: "socio" | "advogado" | "controladoria" | "atendimento";
  joined_at: string;
  factors: number;
  registrations: { uf: string; number: string; kind: "principal" | "suplementar" }[];
  confirmed: boolean;
  last_sign_in_at: string | null;
  banned_until: string | null;
  time_zone: string;
  news_by_email: boolean;
  operator: boolean;
}

export interface FirmAccount {
  id: string;
  name: string;
  created_at: string;
  /** Since when the operator keeps the firm's simulators on (the user, 2026-12-16); null, it reaches the real vendors. */
  stand_ins_since: string | null;
  entitlement: {
    plan_key: string;
    plan_name: string;
    source: "founding" | "courtesy" | "subscription";
    limits: Record<string, unknown>;
    modules: string[];
    valid_until: string | null;
    grace_until: string | null;
    test_since: string | null;
  } | null;
  people: FirmPerson[];
  invitations: { email: string; role: "admin" | "member"; function: FirmPerson["function"]; expires_at: string }[];
  /** The firm lets the support in until then (parity OP-018), or null. */
  support: { until: string; granted_at: string } | null;
  /** The support's last request to the firm (parity OP-019): open (closed_at null) or how it closed. */
  support_request: {
    requested_at: string;
    closed_at: string | null;
    outcome: "granted" | "declined" | "replaced" | null;
  } | null;
  /** What the firm pays (parity ID-056): its subscription at the provider and the operator's courtesy. */
  billing: {
    subscription: {
      plan_key: string;
      status: "checkout" | "active" | "past_due";
      cycle: "monthly" | "yearly";
      method: "pix" | "credit_card";
      value_cents: number;
      paid_through: string | null;
      cancel_at: string | null;
      provider: "asaas" | "fake";
      created_at: string;
      /** Suspended by the operator since then, with why (parity OP-032), or null. */
      suspended_at: string | null;
      suspended_note: string | null;
      /** The coupon it runs with while its discount lasts (D6). */
      coupon_code: string | null;
    } | null;
    courtesy: { plan_key: string; until: string | null; note: string; given_at: string } | null;
  };
}

/** The account of one firm (parity OP-008), or null when there is no such firm. */
export async function readFirmAccount(
  claims: Claims,
  firm: string,
): Promise<{ viewer: Viewer | null; account: FirmAccount | null }> {
  try {
    const { viewer, results } = await operatorRead(
      claims,
      (tx) => [tx<{ account: FirmAccount }[]>`select admin.firm_account(${firm}) as account`] as const,
    );
    return { viewer, account: results[0][0]?.account ?? null };
  } catch (error) {
    if (refusalCode(error) === "firm_not_found") return { viewer: null, account: null };
    throw error;
  }
}

export interface FirmMoney {
  received_cents: number;
  returned_cents: number;
  invoices: {
    value_cents: number;
    due_date: string;
    status: "pending" | "paid" | "overdue" | "refunded" | "chargeback" | "canceled";
    method: "pix" | "credit_card" | null;
    paid_on: string | null;
    simulated: boolean;
  }[];
}

/** What a firm paid OneJur and its last charges (parity OP-008). */
export async function readFirmMoney(claims: Claims, firm: string): Promise<FirmMoney> {
  const { results } = await operatorRead(
    claims,
    (tx) => [tx<{ money: FirmMoney }[]>`select admin.firm_money(${firm}) as money`] as const,
  );
  return results[0][0]!.money;
}

export interface FirmAccess {
  entries: { name: string; count: number; last: string | null }[];
  terms: { name: string; version: number; accepted: number }[];
  people: number;
  visits: { at: string; ended_at: string | null; person: string | null; operator: string | null; reason: string }[];
}

/** Who of a firm signs in, what they accepted and the support's visits (parity OP-008). */
export async function readFirmAccess(claims: Claims, firm: string): Promise<FirmAccess> {
  const { results } = await operatorRead(
    claims,
    (tx) => [tx<{ access: FirmAccess }[]>`select admin.firm_access(${firm}) as access`] as const,
  );
  return results[0][0]!.access;
}

export interface FirmOperation {
  dead: number;
  notices_failed: number;
  connections: Partial<Record<"pending" | "connected" | "error" | "expired", number>>;
  areas: number;
  areas_max: number | null;
  ai_share: number | null;
}

/** How a firm's OneJur runs, in counts and states (parity OP-009; D43). */
export async function readFirmOperation(claims: Claims, firm: string): Promise<FirmOperation> {
  const { results } = await operatorRead(
    claims,
    (tx) => [tx<{ operation: FirmOperation }[]>`select admin.firm_operation(${firm}) as operation`] as const,
  );
  return results[0][0]!.operation;
}

export interface FirmModule {
  key: string;
  name: string;
  state: "available" | "coming_soon";
  has: boolean;
  since: Date | null;
}

/** The modules of OneJur as one firm has them (parity OP-010). */
export async function readFirmModules(
  claims: Claims,
  firm: string,
): Promise<{ viewer: Viewer; modules: FirmModule[] }> {
  const { viewer, results } = await operatorRead(
    claims,
    (tx) => [tx<FirmModule[]>`select * from admin.firm_modules(${firm})`] as const,
  );
  return { viewer, modules: results[0] };
}

export interface AuditEventRow {
  id: number;
  at: string;
  action: string;
  /** What the action means, from ref.audit_actions. */
  description: string;
  actor_type: "person" | "operator" | "support" | "system" | "ai" | "client";
  actor_name: string | null;
  actor_email: string | null;
  org_id: string | null;
  firm_name: string | null;
  entity_type: string | null;
  entity_id: string | null;
  /** A person's or a firm's name, when the entity is one and still exists. */
  entity_name: string | null;
  metadata: Record<string, unknown>;
}

export interface AuditEventsPage {
  page: number;
  size: number;
  more: boolean;
  /** The firm's name when the page reads one firm's trail. */
  firm: string | null;
  rows: AuditEventRow[];
}

/** A page of the trail of what was done (parity OP-021), all firms' or one firm's, with the search. */
export async function readAuditEvents(
  claims: Claims,
  query: { search: string; page: number; firm: string | null },
): Promise<{ viewer: Viewer; trail: AuditEventsPage }> {
  const { viewer, results } = await operatorRead(
    claims,
    (tx) =>
      [
        tx<{ trail: AuditEventsPage }[]>`
          select admin.audit_events(${query.search}, ${query.page}, ${query.firm}::uuid) as trail`,
      ] as const,
  );
  return { viewer, trail: results[0][0]!.trail };
}

export type AccessEventRow =
  | {
      kind: "signin";
      at: string;
      user_id: string;
      /** Null when the account was deleted: the entry outlives it until its month leaves. */
      name: string | null;
      email: string | null;
      ip: string | null;
      agent: string | null;
      factor_at: string | null;
    }
  | {
      kind: "visit";
      at: string;
      user_id: string;
      name: string | null;
      email: string | null;
      operator_name: string | null;
      firm_name: string | null;
      reason: string;
      ended_at: string | null;
      live: boolean;
    };

export interface AccessEventsPage {
  page: number;
  size: number;
  more: boolean;
  rows: AccessEventRow[];
}

/** A page of the trail of entries (parity OP-021, OP-022): every sign-in and every support visit, with the search. */
export async function readAccessEvents(
  claims: Claims,
  query: { search: string; page: number },
): Promise<{ viewer: Viewer; entries: AccessEventsPage }> {
  const { viewer, results } = await operatorRead(
    claims,
    (tx) =>
      [
        tx<{ entries: AccessEventsPage }[]>`
          select admin.access_events(${query.search}, ${query.page}) as entries`,
      ] as const,
  );
  return { viewer, entries: results[0][0]!.entries };
}

export interface BillingPlan {
  key: string;
  name: string;
  monthly_cents: number | null;
  yearly_cents: number | null;
  on_sale: boolean;
  limits: Record<string, number>;
  position: number;
  /** How many firms have the plan now, and how many live subscriptions it has. */
  firms: number;
  subscriptions: number;
  /** The plan a firm has when nothing else governs it. */
  floor: boolean;
}

/** A coupon as the operator writes it (D6; parity ID-056), with how many uses it has. */
export interface BillingCoupon {
  code: string;
  percent: number | null;
  amount_cents: number | null;
  /** The plans it names, or null for every plan. */
  plans: string[] | null;
  charges: number | null;
  max_uses: number | null;
  valid_until: string | null;
  active: boolean;
  note: string;
  created_at: string;
  uses: number;
}

/** Every plan, on sale or not, and every coupon, as the operator writes them (parity ID-047, ID-056; D6). */
export async function readBillingPlans(
  claims: Claims,
): Promise<{ viewer: Viewer; plans: BillingPlan[]; coupons: BillingCoupon[] }> {
  const { viewer, results } = await operatorRead(
    claims,
    (tx) =>
      [
        tx<{ plans: BillingPlan[] }[]>`select admin.billing_plans() as plans`,
        tx<{ coupons: BillingCoupon[] }[]>`select admin.billing_coupons() as coupons`,
      ] as const,
  );
  return { viewer, plans: results[0][0]?.plans ?? [], coupons: results[1][0]?.coupons ?? [] };
}

/**
 * The platform's numbers for the overview (parity OP-004), counted at each read: money in cents from the provider
 * alone (a subscription in memory counts apart, in simulated), the counts as the lists they open count them.
 */
export interface PlatformNumbers {
  monthly_cents: number;
  received_cents: number;
  simulated: number;
  active: number;
  past_due: number;
  /** The subscriptions the operator suspended (parity OP-032). */
  suspended: number;
  firms: number;
  firms_new: number;
  firms_entered: number;
  people: number;
  people_new: number;
  without_firm: number;
  invitations: number;
  /** The requests to delete an account that wait for an answer, and the nearest day. */
  data_requests: number;
  data_due: string | null;
}

/** The days the console's card of the platform's use shows. */
export const USAGE_DAYS = 30;

/** The numbers, and what happened in the platform in the last days (parity OP-035), in one trip. */
/** The platform's health at the top of the console (F9; parity OP-052): the beats, the queue, the alerts of a day. */
export interface PlatformHealth {
  silent_minutes: number;
  /** Each process that beat in the last week, with the minutes since its last beat, counted by the database. */
  processes: { process: string; at: string; minutes: number; late: boolean }[];
  due: number;
  waiting: number;
  dead: number;
  alerts: { kind: string; count: number }[];
  djen_late: number;
}

export async function readPlatformNumbers(
  claims: Claims,
): Promise<{ viewer: Viewer; numbers: PlatformNumbers; usage: UsageDay[]; health: PlatformHealth | null }> {
  const { viewer, results } = await operatorRead(
    claims,
    (tx) =>
      [
        tx<{ numbers: PlatformNumbers }[]>`select admin.platform_numbers() as numbers`,
        tx<UsageDay[]>`select ago, kind, description, actor, is_test, count from admin.usage_daily(${USAGE_DAYS})`,
        tx<{ health: PlatformHealth }[]>`select admin.platform_health() as health`,
      ] as const,
  );
  const numbers = results[0][0]?.numbers;
  if (!numbers) throw new Error("numbers_missing");
  return { viewer, numbers, usage: results[1], health: results[2][0]?.health ?? null };
}

/** What deleting an account takes with it, and why it is refused when it is (parity OP-016). */
export interface AccountDeletion {
  user_id: string;
  email: string;
  name: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  refusal: "act_self" | "act_operator" | "owner_with_others" | null;
  firm: { id: string; name: string; role: "owner" | "admin" | "member"; members: number; goes: boolean } | null;
  subscription: {
    id: string;
    status: "checkout" | "active" | "past_due";
    provider: string;
    provider_subscription_id: string | null;
    plan_name: string;
  } | null;
  files: number;
  invitations: number;
}

/** The preview of deleting an account; null when the account does not exist (or was just deleted). */
export async function readAccountDeletion(
  claims: Claims,
  user: string,
): Promise<{ viewer: Viewer; deletion: AccountDeletion | null }> {
  const { viewer, results } = await operatorRead(
    claims,
    (tx) => [tx<{ deletion: AccountDeletion | null }[]>`select admin.account_deletion(${user}) as deletion`] as const,
  );
  return { viewer, deletion: results[0][0]?.deletion ?? null };
}

export type AnnouncementLevel = "info" | "warning" | "critical";

/** A notice to the firms as the console lists it (parity OP-027). */
export interface AnnouncementRow {
  id: string;
  title: string;
  body: string | null;
  level: AnnouncementLevel;
  link: string | null;
  starts_at: Date;
  ends_at: Date | null;
  state: "waiting" | "live" | "ended" | "withdrawn";
  /** How many people set it aside. */
  dismissed: number;
  created_at: Date;
}

/** The notices to the firms, newest first. */
export async function readAnnouncements(
  claims: Claims,
): Promise<{ viewer: Viewer; announcements: readonly AnnouncementRow[] }> {
  const { viewer, results } = await operatorRead(
    claims,
    (tx) => [tx<AnnouncementRow[]>`select * from admin.announcements()`] as const,
  );
  return { viewer, announcements: results[0] };
}

/** One key of the platform's configuration (parity OP-025), with who changed it last, when somebody did. */
export interface SettingRow {
  key: string;
  value: unknown;
  updated_by_name: string | null;
  updated_at: Date | null;
}

/** OneJur's own WhatsApp as the console reads it (the user, 2026-12-15). */
export interface PlatformWhatsapp {
  number: {
    id: string;
    display_phone: string;
    state: "active" | "disconnected";
    web_state: "ready" | "offline";
    web_offline_since: string | null;
    web_checked_at: string | null;
    connected_at: string;
    disconnected_at: string | null;
    disconnect_reason: string | null;
  } | null;
  link: {
    id: string;
    state: "asked" | "starting" | "qr" | "linked" | "expired" | "failed" | "cancelled";
    again: boolean;
    qr: string | null;
    qr_at: string | null;
    failure: string | null;
    created_at: string;
    ended_at: string | null;
  } | null;
  /** What went to the teams' WhatsApp in seven days, by how it ended. */
  sends: Record<string, number>;
  /** The lines of the bell that go to the teams' WhatsApp too (team_whatsapp_keys). */
  keys: string[];
}

export async function readPlatformWhatsapp(
  claims: Claims,
): Promise<{ viewer: Viewer; whatsapp: PlatformWhatsapp | null }> {
  const { viewer, results } = await operatorRead(
    claims,
    (tx) => [tx<{ read: PlatformWhatsapp }[]>`select admin.platform_whatsapp() as read`] as const,
  );
  return { viewer, whatsapp: results[0][0]?.read ?? null };
}

export async function readSettings(claims: Claims): Promise<{ viewer: Viewer; settings: readonly SettingRow[] }> {
  const { viewer, results } = await operatorRead(
    claims,
    (tx) => [tx<SettingRow[]>`select * from admin.settings()`] as const,
  );
  return { viewer, settings: results[0] };
}

/** A version of a legal text as the console lists it (parity OP-024); a kind with none yet has one row with no id. */
export interface ConsentTermRow {
  key: string;
  name: string;
  /** Whether a person accepts it to use OneJur. */
  asked: boolean;
  id: string | null;
  version: number | null;
  title: string | null;
  body: string | null;
  published_at: Date | null;
  published_by_name: string | null;
  retired_at: Date | null;
  /** How many people accepted this version. */
  accepted: number;
}

export async function readConsentTerms(claims: Claims): Promise<{ viewer: Viewer; terms: readonly ConsentTermRow[] }> {
  const { viewer, results } = await operatorRead(
    claims,
    (tx) => [tx<ConsentTermRow[]>`select * from admin.consent_terms()`] as const,
  );
  return { viewer, terms: results[0] };
}

/** The queue and what OneJur keeps, for the console of jobs (parity OP-053, OP-042), in one trip. */
export async function readJobs(
  claims: Claims,
): Promise<{ viewer: Viewer; jobs: JobsConsole; retention: readonly RetentionClass[] }> {
  const { viewer, results } = await operatorRead(
    claims,
    (tx) =>
      [
        tx<{ jobs: JobsConsole }[]>`select admin.jobs_console() as jobs`,
        tx<RetentionClass[]>`select * from admin.retention()`,
      ] as const,
  );
  const jobs = results[0][0]?.jobs;
  if (!jobs) throw new Error("jobs_missing");
  return { viewer, jobs, retention: results[1] };
}

/** A person's request to delete their account (parity OP-A18); who asked is null once the account is gone. */
export interface DataRequestRow {
  id: string;
  user_id: string | null;
  name: string | null;
  email: string | null;
  firm_id: string | null;
  firm_name: string | null;
  /** The firm goes with the person: they are its only one. */
  goes: boolean;
  note: string | null;
  state: "open" | "declined" | "done";
  asked_at: Date;
  due_at: Date;
  closed_at: Date | null;
  answer: string | null;
}

/** An open request past its day, or with three days or fewer to it. */
export type DataRequestUrgency = "late" | "near" | null;

const NEAR_MS = 3 * 86_400_000;

export async function readDataRequests(
  claims: Claims,
): Promise<{ viewer: Viewer; requests: readonly (DataRequestRow & { urgency: DataRequestUrgency })[] }> {
  const { viewer, results } = await operatorRead(
    claims,
    (tx) => [tx<DataRequestRow[]>`select * from admin.data_requests()`] as const,
  );
  const now = Date.now();
  const urgency = (one: DataRequestRow): DataRequestUrgency => {
    const left = one.due_at.getTime() - now;
    if (one.state !== "open" || left >= NEAR_MS) return null;
    return left < 0 ? "late" : "near";
  };
  return { viewer, requests: results[0].map((one) => ({ ...one, urgency: urgency(one) })) };
}
