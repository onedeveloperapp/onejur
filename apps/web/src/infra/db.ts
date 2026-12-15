// The one module that talks to the database for the app (docs/PLANO.md 4.3; rule 9). Every request is one
// transaction: the role, the verified claims and the timeouts are set in one statement, pipelined with
// api.my_viewer() and the page's reads, so a page costs three round trips (begin, the pipeline, commit; measure 9).
// The app logs in with its own role (NOINHERIT, no BYPASSRLS, owner of nothing): without the role set here it reads
// nothing (measure 13). No other file opens a connection.
import { AsyncLocalStorage } from "node:async_hooks";
import postgres, { type PendingQuery, type Sql, type TransactionSql } from "postgres";
import { POOLED } from "./pooler.ts";

export interface Claims {
  sub: string;
  role: string;
  aal: "aal1" | "aal2";
  session_id: string;
  [claim: string]: unknown;
}

export interface Viewer {
  ok: boolean;
  code: "ok" | "no_firm" | "no_session" | "session_ended" | "factor_due" | "factor_missing";
  user_id: string | null;
  org_id: string | null;
  role: "owner" | "admin" | "member" | null;
  firm_function: "socio" | "advogado" | "controladoria" | "atendimento" | null;
  aal: string | null;
  factor_due: boolean | null;
  /** An operator of the platform, who belongs to no firm on purpose (code no_firm). */
  operator: boolean | null;
  waiting: number | null;
  /** How many of the waiting are past their time: the bell turns red (TR-012). */
  waiting_late: number | null;
  /**
   * A support visit (parity OP-017): the operator's session reading as this person, in a transaction Postgres keeps
   * read only. Derived by my_viewer from the database on each request, never from a cookie.
   */
  visit: string | null;
  visit_ends_at: Date | null;
  /**
   * The setup that opens in place of the home (parity ID-027, ID-029): the firm's, for who manages it while it was
   * never answered or their own WhatsApp is missing; the person's own, for anybody else while their WhatsApp is
   * missing or they never answered a setup that owes something.
   */
  setup: "firm" | "person" | null;
  /** The person owes the acceptance of a legal text in force (parity ID-A01): asked before anything else. */
  terms_due: boolean | null;
  /**
   * The level the person reads the firm's books at (FI-001): none, costs (only the cases' costs), view, operate (enters
   * and reconciles) or configure; none in a support visit.
   */
  books: "none" | "costs" | "view" | "operate" | "configure" | null;
  /** Whether the firm opened its books (F10). */
  books_open: boolean | null;
  /** Whether the person reads the firm's numbers (F11, TR-051): the menu offers "Números" only then. */
  numbers: boolean | null;
  /** Whether the person reads the control of the cases and the goals (F11, TR-054): "Controladoria" only then. */
  control: boolean | null;
}

/** A failure the screens say in words by its code; never a message that could carry data. */
export class DatabaseRefusal extends Error {
  readonly code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

let pool: Sql | null = null;

const trips = new AsyncLocalStorage<{ transactions: number }>();

/** Counts a transaction for the counter of trips (docs/PLANO.md 4.3); outside counted() it does nothing. */
function trip(): void {
  const count = trips.getStore();
  if (count) count.transactions += 1;
}

/**
 * The transactions a piece of work opens through this module: what the test of trips per loader holds to the budget
 * of budgets.json ("trips"). Every transaction is one pipelined trip and its commit, so the transactions are the trips.
 */
export async function counted<T>(work: () => Promise<T>): Promise<{ result: T; transactions: number }> {
  const count = { transactions: 0 };
  const result = await trips.run(count, work);
  return { result, transactions: count.transactions };
}

function connection(): Sql {
  if (pool) return pool;
  const url = process.env.APP_DATABASE_URL;
  if (!url) throw new DatabaseRefusal("database_not_configured");
  pool = postgres(url, {
    ...POOLED,
    max: Number(process.env.APP_DATABASE_POOL ?? 5),
    // Past the statement's own limit (8 s, setup()): a pooler that stopped answering, never a page left waiting.
    query_timeout: 20,
    ssl: process.env.DATABASE_SSL === "off" ? false : "require",
    idle_timeout: 5,
    max_lifetime: 30 * 60,
    connect_timeout: 10,
    onnotice: () => {},
  });
  return pool;
}

/** The statement that opens every transaction: the role, the claims and the timeouts at once. */
function setup(tx: TransactionSql, claims: Claims | null) {
  const role = claims ? "authenticated" : "anon";
  return tx`
    select set_config('request.jwt.claims', ${claims ? JSON.stringify(claims) : ""}, true),
           set_config('role', ${role}, true),
           set_config('statement_timeout', '8s', true),
           set_config('lock_timeout', '3s', true)`;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- PendingQuery's rows are invariant: no narrower type fits every read.
type Results<Q extends readonly PendingQuery<any>[]> = { [K in keyof Q]: Awaited<Q[K]> };

/**
 * A page's reads: one read-only transaction, the setup, my_viewer and the reads pipelined. A request with no claims
 * reads as anon (the pages by token); every read is under the policies of the firm.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- PendingQuery's rows are invariant: no narrower type fits every read.
export async function read<const Q extends readonly PendingQuery<any>[]>(
  claims: Claims | null,
  reads: (tx: TransactionSql) => Q,
): Promise<{ viewer: Viewer; results: Results<Q> }> {
  trip();
  const all = (await connection().begin("read only", (tx) => [
    setup(tx, claims),
    tx<Viewer[]>`select * from api.my_viewer()`,
    ...reads(tx),
  ])) as unknown as [unknown, Viewer[], ...Results<Q>];
  const [, viewerRows, ...results] = all;
  const viewer = viewerRows[0];
  if (!viewer) throw new DatabaseRefusal("viewer_missing");
  return { viewer, results: results as unknown as Results<Q> };
}

/**
 * A command: one transaction, the setup and my_viewer first, then the work, which refuses itself unless the viewer's
 * code is one the command allows (ok by default; founding or joining a firm allows no_firm). The marks that moved are
 * read before the commit, so the response says which parts to read again.
 */
export async function write<T>(
  claims: Claims,
  work: (tx: TransactionSql, viewer: Viewer) => Promise<T>,
  allow: readonly Viewer["code"][] = ["ok"],
): Promise<{ viewer: Viewer; result: T; marks: Record<string, number> }> {
  trip();
  return connection().begin(async (tx) => {
    const [, viewerRows] = await Promise.all([setup(tx, claims), tx<Viewer[]>`select * from api.my_viewer()`]);
    const viewer = viewerRows[0];
    // A visit writes nothing: Postgres would refuse the write itself; saying so first gives the screen its words.
    if (viewer?.visit) throw new DatabaseRefusal("in_visit");
    if (!viewer?.ok || !allow.includes(viewer.code)) throw new DatabaseRefusal(viewer?.code ?? "viewer_missing");
    const result = await work(tx, viewer);
    const [marks] = await tx<{ marks: { firm: Record<string, number> } }[]>`select live.my_marks() as marks`;
    return { viewer, result, marks: marks?.marks.firm ?? {} };
  });
}

/** The statement that turns a transaction into the operator's: the role operator and the mark the trail reads. */
function asOperatorRole(tx: TransactionSql) {
  return tx`select set_config('role', 'operator', true), set_config('app.operator', 'on', true)`;
}

/**
 * The operator's reads (docs/PLANO.md 4.2, "O operador"): one read-only transaction, my_viewer as the person, then the
 * role operator and the reads of admin, pipelined. Every function of admin asks private.operator_ok() itself, so a
 * person who is not an operator, or one at aal1, is refused by the database whatever this module does; the page
 * checks viewer.operator only to draw the right thing.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- PendingQuery's rows are invariant: no narrower type fits every read.
export async function operatorRead<const Q extends readonly PendingQuery<any>[]>(
  claims: Claims,
  reads: (tx: TransactionSql) => Q,
): Promise<{ viewer: Viewer; results: Results<Q> }> {
  trip();
  const all = (await connection().begin("read only", (tx) => [
    setup(tx, claims),
    tx<Viewer[]>`select * from api.my_viewer()`,
    asOperatorRole(tx),
    ...reads(tx),
  ])) as unknown as [unknown, Viewer[], unknown, ...Results<Q>];
  const [, viewerRows, , ...results] = all;
  const viewer = viewerRows[0];
  if (!viewer) throw new DatabaseRefusal("viewer_missing");
  return { viewer, results: results as unknown as Results<Q> };
}

/** An act of the operator: my_viewer must say operator before the role is taken; admin refuses anyone else again. */
export async function operatorWrite<T>(claims: Claims, work: (tx: TransactionSql) => Promise<T>): Promise<T> {
  trip();
  return connection().begin(async (tx) => {
    const [, viewerRows] = await Promise.all([setup(tx, claims), tx<Viewer[]>`select * from api.my_viewer()`]);
    const viewer = viewerRows[0];
    if (viewer?.visit) throw new DatabaseRefusal("in_visit");
    if (!viewer?.operator) throw new DatabaseRefusal(viewer?.ok ? "not_operator" : (viewer?.code ?? "viewer_missing"));
    await asOperatorRole(tx);
    return work(tx);
  }) as Promise<T>;
}

/**
 * The end of the operator's support visit (parity OP-017): the one transaction that does not start with my_viewer,
 * which would enter the visit and turn it read only. It is the operator's own verified session in the role operator,
 * and the function it calls (admin.end_visit) asks private.operator_ok() itself, so nobody else ends anything.
 */
export async function operatorBeyondVisit<T>(claims: Claims, work: (tx: TransactionSql) => Promise<T>): Promise<T> {
  trip();
  return connection().begin(async (tx) => {
    await setup(tx, claims);
    await asOperatorRole(tx);
    return work(tx);
  }) as Promise<T>;
}

/**
 * The server's own acts, with no person (a webhook received, a failure counted): one transaction in the role
 * app_server, which the app's login may take.
 */
export async function asServer<T>(work: (tx: TransactionSql) => Promise<T>): Promise<T> {
  trip();
  return connection().begin(async (tx) => {
    await tx`select set_config('role', 'app_server', true), set_config('statement_timeout', '5s', true)`;
    return work(tx);
  }) as Promise<T>;
}
