// The operator's reads (docs/PLANO.md 4.2, "O operador"): in the operator's transaction, through admin, which refuses
// anyone who is not an operator at aal2. The account of a firm and its counts, never its content (D43).
import { refusalCode } from "../../infra/action.ts";
import { operatorRead, type Claims, type Viewer } from "../../infra/db.ts";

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

/** The tiles and filters of the list of firms (parity OP-005); billing's join with billing. */
export const FIRM_FILTERS = ["all", "courtesy", "subscription", "idle", "test"] as const;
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
